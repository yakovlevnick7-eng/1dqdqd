import { TradeConfig, Signal, Order, SignalType } from '../types';

const BASE_URL = 'https://contract.mexc.com'; 

// Helper to generate signature
export async function generateSignature(secret: string, queryString: string) {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const msgData = encoder.encode(queryString);

  const key = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign('HMAC', key, msgData);
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Helper to place Trigger Orders (SL/TP)
async function placeTriggerOrder(
    config: TradeConfig,
    symbol: string,
    triggerPrice: number,
    side: '1' | '3', // 1 for Buy, 3 for Sell
    vol: string,
    type: 'SL' | 'TP'
) {
    if (!config.apiKey || config.apiKey.startsWith('demo')) {
        console.log(`[SIMULATION] Placing ${type} Trigger for ${symbol} @ ${triggerPrice}`);
        return;
    }

    const timestamp = Date.now();
    // MEXC Plan Order Parameters
    // type: 1 (Limit), 5 (Market). Using 5 for reliable SL execution.
    // triggerType: 1 (Latest Price), 2 (Fair Price/Mark Price), 3 (Index Price). Using 2 for safety.
    // executeCycle: 1 (24h), 2 (7 days).
    // trend: 1 (Up), 2 (Down). 
    // For SL on Long (Sell), price goes DOWN -> Trend 2.
    // For TP on Long (Sell), price goes UP -> Trend 1.
    
    const trend = type === 'SL' 
        ? (side === '3' ? '2' : '1') // SL for Long (Sell) triggers when price goes down (2). SL for Short (Buy) triggers when price goes up (1)
        : (side === '3' ? '1' : '2'); // TP for Long (Sell) triggers when price goes up (1). TP for Short (Buy) triggers when price goes down (2)

    const params: Record<string, string> = {
        symbol: symbol,
        price: triggerPrice.toString(),
        side: side,
        vol: vol,
        type: '5', // Market Order execution
        triggerType: '2', // Mark Price
        executeCycle: '2', // 7 Days
        trend: trend,
        openType: config.marginMode === 'ISOLATED' ? '1' : '2',
    };

    const queryString = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('&');
    const signature = await generateSignature(config.apiSecret, queryString + `&timestamp=${timestamp}`);

    try {
         await fetch(`${BASE_URL}/api/v1/private/planorder/place?${queryString}&timestamp=${timestamp}&signature=${signature}`, {
            method: 'POST',
            headers: {
                'ApiKey': config.apiKey,
                'Request-Time': timestamp.toString(),
                'Content-Type': 'application/json'
            }
        });
    } catch (e) {
        console.error(`Failed to place ${type}`, e);
        // Don't throw here to avoid failing the main trade feedback, just log error
    }
}

export const executeTrade = async (signal: Signal, config: TradeConfig): Promise<Order> => {
  // SIMULATION MODE CHECK
  if (!config.apiKey || config.apiKey.startsWith('demo')) {
    console.log(`[SIMULATION] Executing ${signal.type} on ${signal.pair} with Margin: ${config.marginMode}`);
    await new Promise(r => setTimeout(r, 150)); // Simulated network latency
    
    // Log SL/TP Simulation
    if (signal.stopLoss) {
         console.log(`[SIMULATION] Attached Stop Loss @ ${signal.stopLoss}`);
    }
    if (signal.takeProfit.length > 0) {
         console.log(`[SIMULATION] Attached Take Profits @ ${signal.takeProfit.join(', ')}`);
    }

    return {
      id: Math.floor(Math.random() * 1000000).toString(),
      symbol: signal.pair,
      side: signal.type,
      status: 'NEW',
      price: signal.entryPrice,
      quantity: config.amountUsdt / signal.entryPrice
    };
  }

  // REAL EXECUTION LOGIC
  const timestamp = Date.now();
  const quantity = (config.amountUsdt / signal.entryPrice);
  
  // 1. ENTRY ORDER
  const params: Record<string, string> = {
    symbol: signal.pair,
    price: signal.entryPrice.toString(),
    vol: quantity.toFixed(0), 
    side: signal.type === SignalType.LONG ? '1' : '3', // 1: Open Long, 3: Open Short
    type: '1', // Limit
    leverage: config.leverage.toString(),
    openType: config.marginMode === 'ISOLATED' ? '1' : '2',
  };

  const queryString = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('&');
  const signature = await generateSignature(config.apiSecret, queryString + `&timestamp=${timestamp}`);

  let orderId = '';

  try {
    const response = await fetch(`${BASE_URL}/api/v1/private/order/submit?${queryString}&timestamp=${timestamp}&signature=${signature}`, {
        method: 'POST',
        headers: {
            'ApiKey': config.apiKey,
            'Request-Time': timestamp.toString(),
            'Content-Type': 'application/json'
        }
    });
    
    const data = await response.json();
    if (!data.success) throw new Error(data.message);
    orderId = data.data.orderId;
    
  } catch (error) {
    throw new Error(`Execution Failed: ${(error as Error).message}`);
  }

  // 2. STOP LOSS (Entire Position)
  if (signal.stopLoss > 0) {
      // SL Side is opposite of Entry. Long Entry (1) -> SL Sell (3)
      const slSide = signal.type === SignalType.LONG ? '3' : '1';
      await placeTriggerOrder(config, signal.pair, signal.stopLoss, slSide, quantity.toFixed(0), 'SL');
  }

  // 3. TAKE PROFITS
  if (signal.takeProfit.length > 0) {
      // Split volume across TPs
      const tpVol = quantity / signal.takeProfit.length;
      const tpSide = signal.type === SignalType.LONG ? '3' : '1';
      
      // Execute sequentially (no Promise.all to avoid rate limits if any, though parallel is faster)
      for (const tpPrice of signal.takeProfit) {
          await placeTriggerOrder(config, signal.pair, tpPrice, tpSide, tpVol.toFixed(0), 'TP');
      }
  }

  return {
      id: orderId,
      symbol: signal.pair,
      side: signal.type,
      status: 'NEW',
      price: signal.entryPrice,
      quantity: quantity
  };
};