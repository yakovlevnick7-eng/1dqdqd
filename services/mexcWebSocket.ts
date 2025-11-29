import { generateSignature } from './mexcService';
import { WsStatus, WsTicker, Order, LogEntry } from '../types';

const WS_URL = 'wss://contract.mexc.com/edge';

type StatusCallback = (data: WsStatus) => void;
type LogCallback = (level: LogEntry['level'], msg: string) => void;
type TickerCallback = (data: WsTicker) => void;
type OrderCallback = (data: Order) => void;

export class MexcSocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private isIntentionalClose: boolean = false;
  
  private apiKey: string = '';
  private apiSecret: string = '';
  private whitelist: string[] = [];
  
  private statusCallback: StatusCallback | null = null;
  private logCallback: LogCallback | null = null;
  private tickerCallback: TickerCallback | null = null;
  private orderCallback: OrderCallback | null = null;

  constructor(
    onStatus: StatusCallback,
    onLog: LogCallback,
    onTicker: TickerCallback,
    onOrder: OrderCallback
  ) {
    this.statusCallback = onStatus;
    this.logCallback = onLog;
    this.tickerCallback = onTicker;
    this.orderCallback = onOrder;
  }

  public connect(apiKey: string, apiSecret: string, whitelist: string[]) {
    this.apiKey = apiKey;
    this.apiSecret = apiSecret;
    this.whitelist = whitelist;
    this.isIntentionalClose = false;

    if (this.ws) {
      this.ws.close();
    }

    this.initConnection();
  }

  public disconnect() {
    this.isIntentionalClose = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.pingInterval) clearInterval(this.pingInterval);
    
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.updateStatus('DISCONNECTED');
  }

  private initConnection() {
    this.updateStatus('CONNECTING');
    try {
      this.ws = new WebSocket(WS_URL);

      this.ws.onopen = () => {
        this.updateStatus('CONNECTED');
        this.log('WebSocket Connection Established');
        this.startHeartbeat();
        this.subscribePublicChannels();
        if (this.apiKey && this.apiSecret) {
          this.login();
        }
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleMessage(msg);
        } catch (e) {
          console.error('WS Parse Error', e);
          this.log('WS JSON Parse Error', 'ERROR');
        }
      };

      this.ws.onclose = () => {
        this.cleanup();
        if (!this.isIntentionalClose) {
            this.log('WebSocket Disconnected unexpectedly. Reconnecting...', 'WARN');
            this.scheduleReconnect();
        } else {
            this.log('WebSocket Disconnected');
            this.updateStatus('DISCONNECTED');
        }
      };

      this.ws.onerror = (err) => {
        this.log('WebSocket Error occurred', 'ERROR');
        this.updateStatus('ERROR');
      };

    } catch (e) {
      this.updateStatus('ERROR');
      this.scheduleReconnect();
    }
  }

  private async login() {
    if (!this.apiKey || !this.apiSecret) return;
    
    this.log('Authenticating WebSocket...');
    const timestamp = Date.now();
    const signature = await generateSignature(this.apiSecret, this.apiKey + timestamp.toString());

    const loginMsg = {
      method: "login",
      param: {
        apiKey: this.apiKey,
        reqTime: timestamp,
        signature: signature
      }
    };
    
    this.send(loginMsg);
  }

  private subscribePublicChannels() {
    if (this.whitelist.length === 0) return;
    
    const formattedPairs = this.whitelist.map(p => {
        if (p.includes('_')) return p;
        return p.replace('USDT', '_USDT');
    });

    formattedPairs.forEach(symbol => {
        this.send({
            method: "sub.ticker",
            param: { symbol }
        });
    });
    this.log(`Subscribed to tickers: ${formattedPairs.join(', ')}`);
  }

  private subscribePrivateChannels() {
      this.send({
          method: "sub.personal.order",
          param: {}
      });
      this.log('Subscribed to private order updates');
  }

  private handleMessage(msg: any) {
    if (msg.error) {
        const errorDetail = typeof msg.error === 'object' ? JSON.stringify(msg.error) : msg.error;
        this.log(`WebSocket Protocol Error: ${errorDetail}`, 'ERROR');
        return;
    }

    if (msg.channel === 'push.ping') {
        this.send({ method: "pong", params: [msg.data] });
        return;
    }

    if (msg.channel === 'push.ticker') {
        if (this.tickerCallback && msg.data) {
            this.tickerCallback({
                symbol: msg.data.symbol.replace('_', ''),
                lastPrice: parseFloat(msg.data.lastPrice),
                timestamp: msg.ts
            });
        }
    }

    if (msg.channel === 'push.personal.order') {
        if (this.orderCallback && msg.data) {
            const o = msg.data;
            this.orderCallback({
                id: o.orderId,
                symbol: o.symbol.replace('_', ''),
                side: o.side === 1 ? 'LONG' : 'SHORT' as any,
                status: this.mapMexcStatus(o.state),
                price: parseFloat(o.price),
                quantity: parseFloat(o.vol)
            });
            this.log(`Order Update: ${o.symbol} ${o.state}`, 'SUCCESS');
        }
    }

    if (msg.channel === 'rs.login') {
        if (msg.data === 'success') {
            this.log('WebSocket Authentication Successful', 'SUCCESS');
            this.subscribePrivateChannels();
        } else {
            const err = msg.error ? msg.error.message : 'Unknown';
            this.log(`WebSocket Auth Failed: ${err}`, 'ERROR');
        }
    }
  }

  private mapMexcStatus(status: number): Order['status'] {
      switch(status) {
          case 2: return 'FILLED';
          case 3: return 'PARTIALLY_FILLED';
          case 4: return 'CANCELED';
          default: return 'NEW';
      }
  }

  private send(data: any) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  private startHeartbeat() {
    if (this.pingInterval) clearInterval(this.pingInterval);
    this.pingInterval = setInterval(() => {
        this.send({ method: "ping" });
    }, 30000);
  }

  private cleanup() {
    if (this.pingInterval) clearInterval(this.pingInterval);
    this.ws = null;
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.updateStatus('RECONNECTING');
    this.reconnectTimer = setTimeout(() => {
        this.log('Reconnecting WebSocket...', 'WARN');
        this.initConnection();
    }, 5000);
  }

  private updateStatus(s: WsStatus) {
      if (this.statusCallback) this.statusCallback(s);
  }

  private log(msg: string, level: LogEntry['level'] = 'INFO') {
      if (this.logCallback) this.logCallback(level, msg);
  }
}