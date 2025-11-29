import { Signal, SignalType } from '../types';

export const parseSignal = (text: string): Signal | null => {
  try {
    // 0. Pre-process: Uppercase, remove emojis/special chars (keep necessary delimiters), normalize spaces
    const cleanText = text.toUpperCase()
      .replace(/[^\w\s\d.,:\-\/%]/g, ' ') 
      .replace(/\s+/g, ' ')
      .trim();

    // 1. Detect Pair
    // Matches: BTC/USDT, BTCUSDT, 1000PEPE/USDT, #BTC, $ETH
    // Logic: Look for standard crypto ticker format, prioritizing USDT pairs.
    const pairRegex = /(?:#|\$)?([A-Z0-9]{2,10})\/?(USDT|USD|PERP)/;
    const pairMatch = cleanText.match(pairRegex);
    
    if (!pairMatch) return null;
    
    let rawSymbol = pairMatch[1];
    
    // Normalize pair to standard MEXC format (usually suffix USDT)
    // If quote is USD or PERP, assume USDT for futures
    const pair = `${rawSymbol}USDT`;

    // 2. Detect Direction
    let type: SignalType | null = null;
    // Boundary match to avoid matching inside words (e.g. "ALONG")
    const longKeywords = /\b(LONG|BUY|CALL|ENTRY LONG)\b/;
    const shortKeywords = /\b(SHORT|SELL|PUT|ENTRY SHORT)\b/;

    if (longKeywords.test(cleanText)) type = SignalType.LONG;
    else if (shortKeywords.test(cleanText)) type = SignalType.SHORT;
    
    if (!type) return null;

    // 3. Detect Entry Price
    let entryPrice = 0;
    
    // Strategy A: Explicit Keyword
    // Matches: "Entry: 65000", "Buy Limit: 65000", "Entry Zone: 65000 - 65500" (takes first)
    const entryRegex = /(?:ENTRY|EP|OPEN|PRICE|ZONE|BUY|SELL|ON|AT)\s*(?:LIMIT|MARKET)?\s*(?:[:@-]|\s)\s*(\d+\.?\d*)/;
    const entryMatch = cleanText.match(entryRegex);
    
    if (entryMatch) {
      entryPrice = parseFloat(entryMatch[1]);
    } else {
        // Strategy B: Contextual Fallback
        // Look for the number immediately following the pair or direction if it looks like a price
        // Example: "LONG BTCUSDT 65000"
        const fallbackRegex = new RegExp(`${rawSymbol}.*?(\\d+\\.?\\d*)`);
        const fallbackMatch = cleanText.match(fallbackRegex);
        if (fallbackMatch) {
            entryPrice = parseFloat(fallbackMatch[1]);
        }
    }

    // 4. Detect Stop Loss
    let stopLoss = 0;
    // Matches: "SL: 64000", "Stop Loss 64000", "Stop: 64000"
    const slRegex = /(?:STOP\s*LOSS|SL|STOP|LOSS)\s*(?:[:@-]|\s)\s*(\d+\.?\d*)/;
    const slMatch = cleanText.match(slRegex);
    if (slMatch) stopLoss = parseFloat(slMatch[1]);

    // 5. Detect Take Profits (Flexible Support for Multiple TPs)
    let takeProfits: number[] = [];
    
    // Regex to capture sections like "TP1: 60000", "TP 60000", "Target: 60000, 61000", "Take Profit: 60000"
    // Captures the label (TP/Target) and the following sequence of numbers/delimiters
    const tpRegex = /(?:TP|TARGET|GOAL|PROFIT|EXIT)(?:\s|\d)*(?:[:@-]|\s)\s*([0-9.,\s]+)/gi;
    
    let match;
    const candidates: number[] = [];
    
    // Scan the entire text for TP sections
    while ((match = tpRegex.exec(cleanText)) !== null) {
        // match[1] is the number part e.g. "65000" or "65000, 66000"
        const numberSegment = match[1];
        // Extract individual floating point numbers
        const foundNumbers = numberSegment.match(/\d+\.?\d*/g);
        if (foundNumbers) {
            foundNumbers.forEach(n => candidates.push(parseFloat(n)));
        }
    }
    
    // If regex failed but we have a simple structure, fallback check could go here.
    // However, the above regex is quite permissive.
    
    takeProfits = candidates;

    // Filter, Unique, and Sort
    const uniqueTps = [...new Set(takeProfits)].filter(n => !isNaN(n)).sort((a,b) => a - b);
    
    // For Shorts, TPs should be descending. For Longs, ascending.
    // The auto-trade logic usually handles the closest TP first, 
    // but we'll sort based on signal type if needed. 
    // Default sort is ascending.
    
    // Validation: Minimal requirements are Pair, Direction, and Entry
    if (entryPrice === 0) return null;

    return {
      id: Date.now().toString(),
      pair,
      type,
      entryPrice,
      stopLoss,
      takeProfit: uniqueTps,
      timestamp: Date.now(),
      rawText: text
    };

  } catch (e) {
    console.error("Signal Parse Error", e);
    return null;
  }
};