import React from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';

export default function Vault() {
    return (
        <div className="flex-1 flex flex-col p-8 overflow-y-auto">
            <div className="mb-8">
                <h1 className="text-2xl font-bold text-white mb-1">The Vault</h1>
                <p className="text-sm text-gray-500">Securely store your broker API keys. They are encrypted and injected at runtime.</p>
            </div>

            {/* Empty State */}
            <div className="flex-1 flex flex-col items-center justify-center text-gray-600 -mt-16">
                <div className="w-20 h-20 rounded-2xl bg-gray-800/40 border border-gray-800 flex items-center justify-center mb-5">
                    <KeyRound size={32} className="text-gray-700" />
                </div>
                <p className="text-sm font-medium text-gray-500 mb-1">No secrets stored</p>
                <p className="text-xs text-gray-600">Add your broker API keys here to use them in your scripts.</p>
                <div className="mt-6 flex items-center gap-2 text-[11px] text-gray-600">
                    <ShieldCheck size={14} className="text-emerald-600" />
                    <span>AES-256 encrypted · Injected as env variables · Never stored in code</span>
                </div>
            </div>
        </div>
    );
}
