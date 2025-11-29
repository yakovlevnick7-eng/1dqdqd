
export enum SignalType {
  LONG = 'LONG',
  SHORT = 'SHORT'
}

export enum BotStatus {
  IDLE = 'IDLE',
  RUNNING = 'RUNNING',
  ERROR = 'ERROR',
  PAUSED = 'PAUSED'
}

export type WsStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'ERROR';
export type TgStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'ERROR';

export interface TradeConfig {
  // MEXC
  apiKey: string;
  apiSecret: string;
  
  // Telegram Auth
  telegramApiId: string;
  telegramApiHash: string;
  telegramSession: string; // StringSession
  telegramChatId: string; // Comma separated IDs
  
  // Risk
  leverage: number;
  marginMode: 'ISOLATED' | 'CROSS';
  amountUsdt: number;
  whitelist: string[];
}

export interface Signal {
  id: string;
  pair: string;
  type: SignalType;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number[];
  timestamp: number;
  rawText: string;
}

export interface Order {
  id: string;
  symbol: string;
  side: SignalType;
  status: 'NEW' | 'FILLED' | 'CANCELED' | 'PARTIALLY_FILLED';
  price: number;
  quantity: number;
  pnl?: number;
}

export interface LogEntry {
  id: string;
  timestamp: number;
  level: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS';
  message: string;
}

export interface WsTicker {
  symbol: string;
  lastPrice: number;
  timestamp: number;
}
