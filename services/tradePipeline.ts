import { TradeConfig, LogEntry, Order } from '../types';
import { parseSignal } from './signalParser';
import { executeTrade } from './mexcService';

type LogCallback = (level: LogEntry['level'], message: string) => void;
type OrderCallback = (order: Order) => void;

/**
 * Asynchronous High-Performance Trade Pipeline
 * Goal: Signal -> Order Request < 100ms
 */
export class TradePipeline {
  private config: TradeConfig;
  private logger: LogCallback;
  private onOrder?: OrderCallback;

  constructor(config: TradeConfig, logger: LogCallback, onOrder?: OrderCallback) {
    this.config = config;
    this.logger = logger;
    this.onOrder = onOrder;
  }

  public updateConfig(config: TradeConfig) {
    this.config = config;
  }

  /**
   * Main entry point for raw messages.
   * Completely non-blocking.
   */
  public async processMessage(text: string, sourceChatId: string): Promise<void> {
    const startTime = performance.now();

    // 1. Validate Source (Implicit via listener setup)

    // 2. PARSE (CPU Bound, usually < 1ms)
    const signal = parseSignal(text);
    if (!signal) {
      return;
    }

    // 3. FILTER (Memory Bound, < 0.1ms)
    const isWhitelisted = this.config.whitelist.some(pair => 
        pair === signal.pair || pair.replace('_', '') === signal.pair
    );

    if (!isWhitelisted) {
      this.logger('WARN', `Signal Ignored: ${signal.pair} not in whitelist.`);
      return;
    }

    this.logger('INFO', `⚡ Signal Detected: ${signal.type} ${signal.pair} @ ${signal.entryPrice}`);

    // 4. EXECUTE (IO Bound)
    // We do NOT await the result for the sake of the event loop blocking the listener, 
    // but we track the promise.
    this.execute(signal, startTime);
  }

  private async execute(signal: any, startTime: number) {
    try {
      // Immediate execution request
      const order = await executeTrade(signal, this.config);
      
      const endTime = performance.now();
      const latency = (endTime - startTime).toFixed(2);
      
      this.logger('SUCCESS', `🚀 Order Executed: ${order.symbol} | Latency: ${latency}ms | ID: ${order.id}`);
      
      // Notify UI immediately
      if (this.onOrder) {
          this.onOrder(order);
      }
      
    } catch (error) {
      this.logger('ERROR', `Execution Failed: ${(error as Error).message}`);
    }
  }
}