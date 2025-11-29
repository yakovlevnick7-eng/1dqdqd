
import React from 'react';
import { TradeConfig } from '../types';
import { Settings, Save, ShieldAlert, MessageCircle } from 'lucide-react';

interface Props {
  config: TradeConfig;
  setConfig: (c: TradeConfig) => void;
}

const SettingsForm: React.FC<Props> = ({ config, setConfig }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setConfig({
      ...config,
      [name]: name === 'leverage' || name === 'amountUsdt' ? Number(value) : 
              name === 'whitelist' ? value.split(',').map(s => s.trim()) : value
    });
  };

  return (
    <div className="bg-slate-900 rounded-lg border border-slate-800 p-6 shadow-xl">
      <div className="flex items-center gap-2 mb-6 text-emerald-400">
        <Settings size={24} />
        <h2 className="text-xl font-bold">Bot Configuration</h2>
      </div>

      <div className="space-y-6">
        {/* MEXC Credentials */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-400 text-sm mb-1">MEXC API Key</label>
            <input
              type="password"
              name="apiKey"
              value={config.apiKey}
              onChange={handleChange}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-200 focus:border-emerald-500 outline-none transition"
            />
          </div>
          <div>
            <label className="block text-slate-400 text-sm mb-1">MEXC Secret Key</label>
            <input
              type="password"
              name="apiSecret"
              value={config.apiSecret}
              onChange={handleChange}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-200 focus:border-emerald-500 outline-none transition"
            />
          </div>
        </div>

        {/* Telegram Config */}
        <div className="p-4 bg-slate-950/50 rounded-lg border border-slate-800">
            <div className="flex items-center gap-2 mb-4 text-blue-400">
                <MessageCircle size={18} />
                <h3 className="font-semibold">Telegram Connection</h3>
            </div>
            <div className="space-y-3">
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-slate-400 text-xs mb-1">App API ID</label>
                        <input
                            type="text"
                            name="telegramApiId"
                            value={config.telegramApiId}
                            onChange={handleChange}
                            className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-slate-200 focus:border-blue-500 outline-none text-xs"
                        />
                    </div>
                    <div>
                        <label className="block text-slate-400 text-xs mb-1">App API Hash</label>
                        <input
                            type="password"
                            name="telegramApiHash"
                            value={config.telegramApiHash}
                            onChange={handleChange}
                            className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-slate-200 focus:border-blue-500 outline-none text-xs"
                        />
                    </div>
                </div>
                <div>
                    <label className="block text-slate-400 text-xs mb-1">Session String (Auth)</label>
                    <input
                        type="password"
                        name="telegramSession"
                        value={config.telegramSession}
                        onChange={handleChange}
                        placeholder="1BJWap1sBu..."
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-slate-200 focus:border-blue-500 outline-none text-xs"
                    />
                </div>
                <div>
                    <label className="block text-slate-400 text-xs mb-1">Target Chat IDs (Comma separated)</label>
                    <input
                        type="text"
                        name="telegramChatId"
                        value={config.telegramChatId}
                        onChange={handleChange}
                        placeholder="-100123456789, -100987654321"
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-slate-200 focus:border-blue-500 outline-none text-xs"
                    />
                </div>
            </div>
        </div>

        {/* Risk Management */}
        <div className="p-4 bg-slate-950/50 rounded-lg border border-slate-800">
            <div className="flex items-center gap-2 mb-4 text-orange-400">
                <ShieldAlert size={18} />
                <h3 className="font-semibold">Risk Management</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                    <label className="block text-slate-400 text-xs mb-1">Leverage (x)</label>
                    <input
                    type="number"
                    name="leverage"
                    min="1"
                    max="125"
                    value={config.leverage}
                    onChange={handleChange}
                    className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-slate-200 focus:border-emerald-500 outline-none"
                    />
                </div>
                <div>
                    <label className="block text-slate-400 text-xs mb-1">Amount (USDT)</label>
                    <input
                    type="number"
                    name="amountUsdt"
                    value={config.amountUsdt}
                    onChange={handleChange}
                    className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-slate-200 focus:border-emerald-500 outline-none"
                    />
                </div>
                <div>
                    <label className="block text-slate-400 text-xs mb-1">Margin Mode</label>
                    <select
                    name="marginMode"
                    value={config.marginMode}
                    onChange={handleChange}
                    className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-slate-200 focus:border-emerald-500 outline-none"
                    >
                        <option value="ISOLATED">ISOLATED</option>
                        <option value="CROSS">CROSS</option>
                    </select>
                </div>
            </div>
        </div>

        {/* Whitelist */}
        <div>
          <label className="block text-slate-400 text-sm mb-1">Pair Whitelist (CSV)</label>
          <textarea
            name="whitelist"
            value={config.whitelist.join(', ')}
            onChange={handleChange}
            className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-200 h-20 focus:border-emerald-500 outline-none transition font-mono text-sm"
          />
        </div>
      </div>
    </div>
  );
};

export default SettingsForm;
