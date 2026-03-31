import React, { useState, useEffect } from 'react';
import axios from 'axios';
import useStore from '../store';
import { KeyRound, ShieldCheck, Trash2, Plus, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const API_BASE = 'http://localhost:8080';

export default function Vault() {
    const { token } = useStore();
    const [secrets, setSecrets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    
    const [newSecret, setNewSecret] = useState({ keyName: '', value: '' });
    const [isSubmitting, setIsSubmitting] = useState(false);

    const fetchSecrets = async () => {
        if (!token) return;
        try {
            const res = await axios.get(`${API_BASE}/secrets`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setSecrets(res.data);
            setError(null);
        } catch (err) {
            console.error("Failed to fetch secrets:", err);
            setError("Failed to load secrets. Make sure the backend is running.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSecrets();
    }, [token]);

    const handleAddSecret = async (e) => {
        e.preventDefault();
        if (!newSecret.keyName || !newSecret.value) return;
        
        setIsSubmitting(true);
        setError(null);
        setSuccess(null);

        try {
            await axios.post(`${API_BASE}/secrets`, newSecret, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setSuccess(`Secret "${newSecret.keyName}" saved successfully.`);
            setNewSecret({ keyName: '', value: '' });
            fetchSecrets();
            
            // Clear success message after 3 seconds
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            setError(err.response?.data?.error || "Failed to save secret.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteSecret = async (id, keyName) => {
        if (!window.confirm(`Are you sure you want to delete the secret "${keyName}"?`)) return;

        try {
            await axios.delete(`${API_BASE}/secrets/${id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setSuccess(`Secret "${keyName}" deleted.`);
            fetchSecrets();
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            setError("Failed to delete secret.");
        }
    };

    return (
        <div className="flex-1 flex flex-col p-8 overflow-y-auto bg-[#09090b]">
            {/* Header */}
            <div className="mb-8 border-b border-zinc-800/60 pb-6">
                <h1 className="text-2xl font-bold text-white mb-2 flex items-center gap-3">
                    <KeyRound className="text-emerald-400" size={26} />
                    The Vault
                </h1>
                <p className="text-sm text-zinc-500 max-w-2xl">
                    Securely store your sensitive API keys, credentials, and broker tokens here. 
                    They are AES-256 encrypted and only injected as environment variables when you run a job.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Left: Add Secret Form */}
                <div className="lg:col-span-1">
                    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 sticky top-0">
                        <h3 className="text-sm font-bold text-zinc-100 mb-6 flex items-center gap-2">
                            <Plus size={16} />
                            Add New Secret
                        </h3>

                        <form onSubmit={handleAddSecret} className="space-y-5">
                            <div>
                                <label className="block text-[11px] font-bold text-zinc-500 uppercase tracking-widest mb-2">Key Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g., ZERODHA_API_KEY"
                                    value={newSecret.keyName}
                                    onChange={(e) => setNewSecret({ ...newSecret, keyName: e.target.value.toUpperCase() })}
                                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500/50 transition-all font-mono"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-[11px] font-bold text-zinc-500 uppercase tracking-widest mb-2">Secret Value</label>
                                <input
                                    type="password"
                                    placeholder="Enter sensitive value"
                                    value={newSecret.value}
                                    onChange={(e) => setNewSecret({ ...newSecret, value: e.target.value })}
                                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500/50 transition-all font-mono"
                                    required
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={isSubmitting || !newSecret.keyName || !newSecret.value}
                                className="w-full flex items-center justify-center gap-2 bg-zinc-100 hover:bg-white text-black py-2.5 rounded-xl text-sm font-bold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed mt-2 shadow-lg shadow-white/5"
                            >
                                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                                Save Secret
                            </button>
                        </form>

                        {error && (
                            <div className="mt-6 p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-2 text-red-400 text-xs">
                                <AlertCircle size={14} className="mt-0.5" />
                                <span>{error}</span>
                            </div>
                        )}

                        {success && (
                            <div className="mt-6 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-start gap-2 text-emerald-400 text-xs">
                                <CheckCircle2 size={14} className="mt-0.5" />
                                <span>{success}</span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Right: Secrets List */}
                <div className="lg:col-span-2">
                    {loading ? (
                        <div className="h-64 flex flex-col items-center justify-center text-zinc-600">
                            <Loader2 className="animate-spin mb-3" size={32} />
                            <p className="text-sm font-medium">Encrypting handshake...</p>
                        </div>
                    ) : secrets.length === 0 ? (
                        <div className="h-64 flex flex-col items-center justify-center bg-zinc-900/20 border border-dashed border-zinc-800 rounded-3xl text-zinc-600">
                            <KeyRound size={48} className="mb-4 opacity-20" />
                            <p className="text-sm font-bold text-zinc-500 mb-1">No Secrets Stored</p>
                            <p className="text-xs text-zinc-600">Your secure database is currently empty.</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <h3 className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest mb-4 flex items-center justify-between px-2">
                                Stored Secrets
                                <span className="bg-zinc-800 px-2 py-0.5 rounded text-[10px] text-zinc-400">{secrets.length} total</span>
                            </h3>
                            
                            <AnimatePresence>
                                {secrets.map((secret) => (
                                    <motion.div
                                        key={secret.id}
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, scale: 0.95 }}
                                        className="group bg-zinc-900/40 border border-zinc-800 hover:border-zinc-700/80 rounded-2xl p-4 flex items-center justify-between transition-all"
                                    >
                                        <div className="flex items-center gap-4">
                                            <div className="w-10 h-10 bg-zinc-800/80 rounded-xl flex items-center justify-center text-zinc-400 group-hover:bg-emerald-500/10 group-hover:text-emerald-400 transition-colors">
                                                <ShieldCheck size={18} />
                                            </div>
                                            <div>
                                                <h4 className="text-sm font-black text-zinc-100 font-mono tracking-tight">{secret.keyName}</h4>
                                                <p className="text-xs font-mono text-zinc-500 mt-0.5 font-medium">{secret.maskedValue}</p>
                                            </div>
                                        </div>
                                        
                                        <button
                                            onClick={() => handleDeleteSecret(secret.id, secret.keyName)}
                                            className="p-2 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                                            title="Delete Secret"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </motion.div>
                                ))}
                            </AnimatePresence>
                        </div>
                    )}

                    <div className="mt-12 flex items-center gap-4 p-5 bg-zinc-900/30 border border-zinc-800/50 rounded-2xl">
                        <div className="bg-emerald-500/10 p-2.5 rounded-xl">
                            <ShieldCheck size={20} className="text-emerald-500" />
                        </div>
                        <div className="text-xs space-y-1">
                            <p className="font-bold text-zinc-300">Military-Grade Encryption</p>
                            <p className="text-zinc-500 leading-relaxed">
                                All keys are AES-256 encrypted using a server-side hardware security module (simulated). 
                                We never store decrypted values, and masking is applied at the service layer.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
