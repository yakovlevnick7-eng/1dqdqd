import React, { useEffect, useRef } from 'react';
import { LogEntry } from '../types';
import { Terminal as TerminalIcon } from 'lucide-react';

interface Props {
  logs: LogEntry[];
}

const Terminal: React.FC<Props> = ({ logs }) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  return (
    <div className="bg-slate-950 rounded-lg border border-slate-800 flex flex-col h-full overflow-hidden shadow-2xl">
      <div className="bg-slate-900 p-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2 text-slate-400">
            <TerminalIcon size={16} />
            <span className="text-xs font-mono font-bold tracking-wider">SYSTEM_LOGS</span>
        </div>
        <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-red-500/20 border border-red-500/50"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/20 border border-yellow-500/50"></div>
            <div className="w-2.5 h-2.5 rounded-full bg-green-500/20 border border-green-500/50"></div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4 font-mono text-xs space-y-1.5">
        {logs.length === 0 && <div className="text-slate-600 italic">System ready. Waiting for events...</div>}
        {logs.map((log) => (
          <div key={log.id} className="flex gap-2 animate-in fade-in slide-in-from-left-2 duration-300">
            <span className="text-slate-500 shrink-0">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
            <span className={`shrink-0 font-bold ${
              log.level === 'INFO' ? 'text-blue-400' :
              log.level === 'SUCCESS' ? 'text-emerald-400' :
              log.level === 'WARN' ? 'text-yellow-400' :
              'text-red-500'
            }`}>
              {log.level}:
            </span>
            <span className="text-slate-300 break-all">{log.message}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};

export default Terminal;