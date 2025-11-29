
import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";
import { NewMessage } from "telegram/events";
import { LogEntry, TgStatus } from "../types";

// NOTE: In a real browser environment, 'telegram' requires specific polyfills or Buffer.
// Ensure your build environment supports Node.js globals or use a browser-compatible build.

type LogCallback = (level: LogEntry['level'], message: string) => void;
type StatusCallback = (status: TgStatus) => void;
type MessageCallback = (text: string, chatId: string) => void;

export class TelegramService {
  private client: TelegramClient | null = null;
  private log: LogCallback;
  private setStatus: StatusCallback;
  private onMessage: MessageCallback;

  constructor(log: LogCallback, setStatus: StatusCallback, onMessage: MessageCallback) {
    this.log = log;
    this.setStatus = setStatus;
    this.onMessage = onMessage;
  }

  public async connect(apiId: string, apiHash: string, sessionString: string) {
    if (!apiId || !apiHash || !sessionString) {
      this.log('ERROR', 'Telegram Credentials Missing');
      return;
    }

    this.setStatus('CONNECTING');
    this.log('INFO', 'Initializing Telegram Client...');

    try {
      const session = new StringSession(sessionString);
      this.client = new TelegramClient(session, parseInt(apiId), apiHash, {
        connectionRetries: 5,
        useWSS: true, // Force WSS for browser environments
      });

      // Start the client (Session string skips login flow)
      await this.client.connect();

      this.setStatus('CONNECTED');
      this.log('SUCCESS', 'Telegram Connected Successfully');

      // Hook up event listeners
      this.startListening();

    } catch (error) {
      console.error(error);
      this.setStatus('ERROR');
      this.log('ERROR', `Telegram Connection Failed: ${(error as Error).message}`);
    }
  }

  public async disconnect() {
    if (this.client) {
      await this.client.disconnect();
      this.client = null;
      this.setStatus('DISCONNECTED');
      this.log('INFO', 'Telegram Disconnected');
    }
  }

  private startListening() {
    if (!this.client) return;

    this.client.addEventHandler((event: any) => {
      const message = event.message;
      if (message && message.text) {
        // Pass to pipeline. ChatID filtering happens here or in pipeline.
        // We pass the raw ID for verification.
        const chatId = message.chatId?.toString();
        this.onMessage(message.text, chatId);
      }
    }, new NewMessage({}));
    
    this.log('INFO', 'Listening for signals...');
  }
}
