import React from 'react';
import { BotStatus } from '../types';
import { Play, Square, Activity } from 'lucide-react';

interface Props {
  status: BotStatus;
  onToggle: () => void;
  latency: number;
}

const BotControls: React.FC<Props> = ({ status, onToggle, latency }) => {
  const isRunning = status === BotStatus.RUNNING;

  return (
    <div className="bg-slate-900 p-6 rounded-lg border border-slate-800 shadow-lg flex flex-col items-center justify-center gap-4">
      <div className={`text-sm font-mono font-bold px-3 py-1 rounded-full border ${
          isRunning ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400' : 'bg-slate-800 border-slate-600 text-slate-500'
      }`}>
        STATUS: {status}
      </div>

      <button
        onClick={onToggle}
        className={`w-24 h-24 rounded-full flex items-center justify-center border-4 transition-all duration-300 transform hover:scale-105 ${
            isRunning 
            ? 'border-red-500 bg-red-500/10 text-red-500 hover:bg-red-500/20 shadow-[0_0_30px_rgba(239,68,68,0.3)]' 
            : 'border-emerald-500 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 shadow-[0_0_30px_rgba(16,185,129,0.3)]'
        }`}
      >
        {isRunning ? <Square size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
      </button>

      <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
        <Activity size={14} />
        <span>Execution Latency: <span className="text-slate-300">{latency}ms</span></span>
      </div>
    </div>
  );
};

export default BotControls;