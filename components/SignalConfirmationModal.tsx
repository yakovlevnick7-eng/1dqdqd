import React from 'react';
import { Signal, SignalType } from '../types';
import { AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

interface Props {
  signal: Signal;
  onConfirm: () => void;
  onCancel: () => void;
}

const SignalConfirmationModal: React.FC<Props> = ({ signal, onConfirm, onCancel }) => {
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-lg shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="bg-slate-800 p-4 flex items-center gap-3 border-b border-slate-700">
          <div className="bg-yellow-500/10 p-2 rounded-full">
            <AlertTriangle className="text-yellow-500" size={24} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">Confirm Manual Signal</h3>
            <p className="text-slate-400 text-xs">Please review the parsed signal details before execution.</p>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          
          <div className="flex items-center justify-between p-3 bg-slate-950 rounded border border-slate-800">
            <span className="text-slate-400 text-sm">Pair</span>
            <span className="text-xl font-bold font-mono text-white">{signal.pair}</span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="p-3 bg-slate-950 rounded border border-slate-800">
              <span className="block text-slate-500 text-xs mb-1">Direction</span>
              <span className={`font-bold ${signal.type === SignalType.LONG ? 'text-emerald-400' : 'text-red-400'}`}>
                {signal.type}
              </span>
            </div>
            <div className="p-3 bg-slate-950 rounded border border-slate-800">
              <span className="block text-slate-500 text-xs mb-1">Entry</span>
              <span className="font-mono text-white">{signal.entryPrice}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-sm">
                <span className="text-red-400">Stop Loss</span>
                <span className="font-mono">{signal.stopLoss || 'NONE'}</span>
            </div>
             <div className="flex justify-between text-sm">
                <span className="text-emerald-400">Take Profit</span>
                <span className="font-mono">{signal.takeProfit.length > 0 ? signal.takeProfit.join(', ') : 'NONE'}</span>
            </div>
          </div>

          <div className="text-xs text-slate-500 font-mono break-all bg-slate-950/50 p-2 rounded">
            RAW: {signal.rawText}
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-800/50 border-t border-slate-700 flex gap-3">
          <button 
            onClick={onCancel}
            className="flex-1 py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded font-medium transition flex items-center justify-center gap-2"
          >
            <XCircle size={18} /> Cancel
          </button>
          <button 
            onClick={onConfirm}
            className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-2"
          >
            <CheckCircle size={18} /> Confirm Trade
          </button>
        </div>

      </div>
    </div>
  );
};

export default SignalConfirmationModal;