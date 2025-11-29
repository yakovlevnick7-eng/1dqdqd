import React, { useState, useEffect, useRef } from 'react';
import { BotStatus, TradeConfig, LogEntry, Order, SignalType, WsStatus, TgStatus } from './types';
import SettingsForm from './components/SettingsForm';
import Terminal from './components/Terminal';
import BotControls from './components/BotControls';
import { parseSignal } from './services/signalParser';
import SignalConfirmationModal from './components/SignalConfirmationModal';
import { MexcSocketClient } from './services/mexcWebSocket';
import { TelegramService } from './services/telegramService';
import { TradePipeline } from './services/tradePipeline';
import { Activity, Radio, Cpu, Wallet, RefreshCw, Network, MessageCircle } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

// --- MOCK DATA GENERATOR FOR CHART (Initial State) ---
const generateData = () => Array.from({ length: 20 }, (_, i) => ({
  time: i,
  value: 65000 + Math.random() * 200 - 100
}));

// --- UI COMPONENTS ---
const StatusDot = ({ status, type }: { status: string, type: 'TG' | 'WS' }) => {
    let colorClass = 'bg-slate-600';
    let pulse = false;

    if (status === 'CONNECTED') {
        colorClass = 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]';
    } else if (status === 'CONNECTING') {
        colorClass = 'bg-yellow-500 shadow-[0_0_8px_rgba(234,179,8,0.6)]';
        pulse = true;
    } else if (status === 'RECONNECTING') {
        colorClass = 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]';
        pulse = true;
    } else if (status === 'ERROR') {
        colorClass = 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]';
    }

    return (
        <div className="flex items-center gap-2 bg-slate-900/50 px-3 py-1.5 rounded-full border border-slate-800">
             <div className={`w-2 h-2 rounded-full ${colorClass} ${pulse ? 'animate-pulse' : ''}`}></div>
             <span className={`text-xs font-bold ${status === 'CONNECTED' ? 'text-slate-200' : 'text-slate-400'}`}>
                {type} {status === 'RECONNECTING' ? '(Retry)' : ''}
             </span>
        </div>
    );
};

const App: React.FC = () => {
  // --- STATE ---
  const [status, setStatus] = useState<BotStatus>(BotStatus.IDLE);
  const [wsStatus, setWsStatus] = useState<WsStatus>('DISCONNECTED');
  const [tgStatus, setTgStatus] = useState<TgStatus>('DISCONNECTED');
  
  const [config, setConfig] = useState<TradeConfig>({
    apiKey: '',
    apiSecret: '',
    telegramApiId: '',
    telegramApiHash: '',
    telegramSession: '',
    telegramChatId: '',
    leverage: 10,
    marginMode: 'CROSS', // Default to CROSS for safety in mixing positions
    amountUsdt: 100,
    whitelist: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']
  });
  
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [activeOrders, setActiveOrders] = useState<Order[]>([]);
  const [chartData, setChartData] = useState(generateData());
  const [simulatedSignalInput, setSimulatedSignalInput] = useState('');
  const [currentPrice, setCurrentPrice] = useState<number>(0);

  // Manual Confirmation State
  const [pendingSignal, setPendingSignal] = useState<any>(null);
  const [showConfirmation, setShowConfirmation] = useState(false);

  // --- LOGGING HELPER ---
  const addLog = (level: LogEntry['level'], message: string) => {
    setLogs(prev => [...prev, {
      id: Date.now().toString() + Math.random(),
      timestamp: Date.now(),
      level,
      message
    }].slice(-100)); // Keep last 100 logs
  };

  // --- ORDER STATE HELPER ---
  const updateOrder = (order: Order) => {
      setActiveOrders(prev => {
          const existing = prev.find(o => o.id === order.id);
          // If existing, update it
          if (existing) {
              // Don't overwrite if status went from Filled to New (unlikely but safe)
              return prev.map(o => o.id === order.id ? { ...o, ...order } : o);
          }
          // If new, add to top
          return [order, ...prev];
      });
  };

  // --- REFS (Services) ---
  const wsClient = useRef<MexcSocketClient | null>(null);
  const tgClient = useRef<TelegramService | null>(null);
  const pipeline = useRef<TradePipeline | null>(null);

  // --- INITIALIZATION ---
  useEffect(() => {
    // 1. Initialize Trade Pipeline
    // Pass updateOrder as callback to update UI immediately on creation
    pipeline.current = new TradePipeline(config, addLog, updateOrder);

    // 2. Initialize WS Client
    wsClient.current = new MexcSocketClient(
        (s) => setWsStatus(s),
        (level, msg) => addLog(level, `[WS] ${msg}`),
        (ticker) => {
             if (ticker.symbol === 'BTCUSDT') {
                 setCurrentPrice(ticker.lastPrice);
                 setChartData(prev => {
                     const newData = [...prev.slice(1), { time: Date.now(), value: ticker.lastPrice }];
                     return newData;
                 });
             }
        },
        (order) => {
            // WS Order Update
            addLog('SUCCESS', `[WS] Order Update: ${order.symbol} ${order.status}`);
            updateOrder(order);
        }
    );

    // 3. Initialize Telegram Client
    tgClient.current = new TelegramService(
        addLog,
        (s) => setTgStatus(s),
        (text, chatId) => {
            // Check if Source Chat ID is allowed
            if (config.telegramChatId.includes(chatId) || config.telegramChatId === '') {
                // Pass to High-Speed Pipeline
                pipeline.current?.processMessage(text, chatId);
            }
        }
    );

    return () => {
        wsClient.current?.disconnect();
        tgClient.current?.disconnect();
    };
  }, []);

  // --- CONFIG SYNC ---
  useEffect(() => {
    if (pipeline.current) {
        pipeline.current.updateConfig(config);
    }
  }, [config]);

  // --- BOT ENGINE & CONNECTION MGT ---
  useEffect(() => {
    if (status === BotStatus.RUNNING) {
      addLog('INFO', 'Bot Engine Started.');
      
      // Connect MEXC WS
      wsClient.current?.connect(config.apiKey, config.apiSecret, config.whitelist);
      
      // Connect Telegram (if not already)
      if (tgStatus === 'DISCONNECTED' && config.telegramSession) {
          tgClient.current?.connect(config.telegramApiId, config.telegramApiHash, config.telegramSession);
      } else if (!config.telegramSession) {
          addLog('WARN', 'Telegram Session missing. Signals will not be received from TG.');
      }
      
    } else if (status === BotStatus.IDLE) {
       // Optional: Disconnect logic if desired
    }
  }, [status, config.apiKey, config.apiSecret, config.whitelist]);


  // --- HANDLERS ---
  const toggleBot = () => {
    if (status === BotStatus.RUNNING) {
      setStatus(BotStatus.IDLE);
      addLog('WARN', 'Bot Stopped by User.');
      wsClient.current?.disconnect();
      tgClient.current?.disconnect();
    } else {
      if (!config.whitelist.length) {
        addLog('ERROR', 'Configuration error: Whitelist empty.');
        return;
      }
      setStatus(BotStatus.RUNNING);
    }
  };

  const handleManualSignal = async () => {
    if (!simulatedSignalInput.trim()) return;
    
    // Parse first for confirmation
    const signal = parseSignal(simulatedSignalInput);
    if (signal) {
        setPendingSignal(signal);
        setShowConfirmation(true);
    } else {
        addLog('ERROR', 'Could not parse signal text.');
    }
  };

  const confirmManualTrade = () => {
      if (status !== BotStatus.RUNNING) {
          addLog('WARN', 'Start the bot first to execute trades.');
          setShowConfirmation(false);
          return;
      }
      if (pendingSignal) {
          pipeline.current?.processMessage(pendingSignal.rawText, 'MANUAL_CONFIRMED');
      }
      setShowConfirmation(false);
      setPendingSignal(null);
      setSimulatedSignalInput('');
  };

  const cancelManualTrade = () => {
      setShowConfirmation(false);
      setPendingSignal(null);
  };

  // --- UI RENDER ---
  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex flex-col font-sans selection:bg-emerald-500/30">
      
      {/* HEADER */}
      <header className="h-16 border-b border-slate-800 bg-slate-900/50 backdrop-blur px-6 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Cpu className="text-slate-900" size={20} />
          </div>
          <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
            MEXC ALGO-TRADER <span className="text-emerald-500 text-xs px-1.5 py-0.5 border border-emerald-500/30 rounded bg-emerald-500/10 ml-2">PRO</span>
          </h1>
        </div>
        <div className="flex items-center gap-6">
            <StatusDot status={tgStatus} type="TG" />
            <StatusDot status={wsStatus} type="WS" />
            
            <div className="h-8 w-[1px] bg-slate-800"></div>
            
            <div className="flex items-center gap-2 text-sm font-mono text-emerald-400">
                <Wallet size={16} />
                <span>$4,250.50</span>
            </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-hidden">
        
        {/* LEFT COLUMN: Controls & Settings */}
        <div className="lg:col-span-4 space-y-6 flex flex-col overflow-y-auto pr-2 custom-scrollbar">
          <BotControls status={status} onToggle={toggleBot} latency={45} />
          <SettingsForm config={config} setConfig={setConfig} />
          
          {/* Manual Signal Test Box */}
          <div className="bg-slate-900 p-4 rounded-lg border border-slate-800">
            <h3 className="text-xs font-bold text-slate-400 mb-2 uppercase tracking-wider">Signal Debugger</h3>
            <textarea
                value={simulatedSignalInput}
                onChange={(e) => setSimulatedSignalInput(e.target.value)}
                placeholder="Paste Telegram signal here to test parsing..."
                className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-xs font-mono text-slate-300 mb-2 h-20 focus:border-indigo-500 outline-none resize-none"
            />
            <button 
                onClick={handleManualSignal}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-xs font-bold transition flex items-center justify-center gap-2"
            >
                <RefreshCw size={12} /> Analyze & Trade
            </button>
          </div>
        </div>

        {/* CENTER/RIGHT: Dashboard & Terminal */}
        <div className="lg:col-span-8 flex flex-col gap-6 h-full overflow-hidden">
            
            {/* Top Row: Chart & Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 h-64 shrink-0">
                {/* Chart */}
                <div className="md:col-span-2 bg-slate-900 rounded-lg border border-slate-800 p-4 shadow-xl">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-sm font-bold text-slate-400 flex items-center gap-2">
                            <Activity size={16} /> BTC/USDT Live
                        </h3>
                        <span className="text-emerald-400 text-lg font-mono font-bold animate-pulse">
                            {currentPrice > 0 ? currentPrice.toFixed(2) : 'Connecting...'}
                        </span>
                    </div>
                    <div className="h-40 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={chartData}>
                                <Line type="monotone" dataKey="value" stroke="#10b981" strokeWidth={2} dot={false} isAnimationActive={false} />
                                <XAxis hide />
                                <YAxis domain={['auto', 'auto']} hide />
                                <Tooltip 
                                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', color: '#e2e8f0' }}
                                    itemStyle={{ color: '#10b981' }}
                                />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Quick Stats */}
                <div className="bg-slate-900 rounded-lg border border-slate-800 p-4 flex flex-col justify-between">
                   <div>
                       <div className="text-slate-500 text-xs font-bold uppercase mb-1">Total PnL</div>
                       <div className="text-2xl font-mono font-bold text-emerald-400">+$124.50</div>
                   </div>
                   <div>
                       <div className="text-slate-500 text-xs font-bold uppercase mb-1">Win Rate</div>
                       <div className="text-2xl font-mono font-bold text-blue-400">68%</div>
                   </div>
                   <div>
                       <div className="text-slate-500 text-xs font-bold uppercase mb-1">Active Trades</div>
                       <div className="text-2xl font-mono font-bold text-white">{activeOrders.filter(o => o.status === 'NEW' || o.status === 'PARTIALLY_FILLED').length}</div>
                   </div>
                </div>
            </div>

            {/* Middle: Active Orders Table */}
            <div className="flex-1 bg-slate-900 rounded-lg border border-slate-800 overflow-hidden flex flex-col">
                <div className="p-3 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
                    <h3 className="text-sm font-bold text-slate-400">Active Positions</h3>
                    <span className="text-xs text-slate-500 italic">Live Updates via WebSocket</span>
                </div>
                <div className="overflow-auto flex-1">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-950 text-slate-500 text-xs uppercase font-mono sticky top-0">
                            <tr>
                                <th className="p-3">ID</th>
                                <th className="p-3">Pair</th>
                                <th className="p-3">Side</th>
                                <th className="p-3">Entry</th>
                                <th className="p-3">Size</th>
                                <th className="p-3">Status</th>
                            </tr>
                        </thead>
                        <tbody className="text-sm font-mono divide-y divide-slate-800">
                            {activeOrders.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="p-8 text-center text-slate-600 italic">No active positions</td>
                                </tr>
                            ) : (
                                activeOrders.map(order => (
                                    <tr key={order.id} className="hover:bg-slate-800/50 transition">
                                        <td className="p-3 text-slate-500">{order.id.slice(0, 6)}</td>
                                        <td className="p-3 font-bold text-white">{order.symbol}</td>
                                        <td className={`p-3 font-bold ${order.side === SignalType.LONG ? 'text-emerald-400' : 'text-red-400'}`}>
                                            {order.side}
                                        </td>
                                        <td className="p-3 text-slate-300">{order.price}</td>
                                        <td className="p-3 text-slate-300">{order.quantity}</td>
                                        <td className="p-3">
                                            <span className={`px-2 py-0.5 rounded text-xs border ${
                                                order.status === 'FILLED' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
                                                order.status === 'CANCELED' ? 'bg-red-500/10 text-red-400 border-red-500/30' :
                                                'bg-blue-500/10 text-blue-400 border-blue-500/30'
                                            }`}>
                                                {order.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Bottom: Terminal */}
            <div className="h-48 shrink-0">
                <Terminal logs={logs} />
            </div>

        </div>
      </main>

      {/* Confirmation Modal */}
      {showConfirmation && pendingSignal && (
          <SignalConfirmationModal 
              signal={pendingSignal} 
              onConfirm={confirmManualTrade} 
              onCancel={cancelManualTrade} 
          />
      )}
    </div>
  );
};

export default App;