import React, { useState, useEffect } from 'react';
import axios from 'axios';
import useStore from '../store';
import { GoogleLogin } from '@react-oauth/google';
import {
    History,
    Terminal,
    ChevronDown,
    ChevronRight,
    Loader2,
    CheckCircle2,
    AlertCircle,
    CircleDot,
    Cpu,
    Calendar,
    Code2
} from 'lucide-react';
import { format, parseISO } from 'date-fns';

const API_BASE = 'http://localhost:8080';

/* ── Status Badge ── */
const StatusBadge = ({ status }) => {
    const configs = {
        QUEUED:    { icon: CircleDot,    text: 'QUEUED',    color: 'text-yellow-500 bg-yellow-500/10 border-yellow-500/20' },
        RUNNING:   { icon: Loader2,      text: 'RUNNING',   color: 'text-blue-400 bg-blue-400/10 border-blue-400/20', spin: true },
        COMPLETED: { icon: CheckCircle2, text: 'COMPLETED', color: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20' },
        FAILED:    { icon: AlertCircle,  text: 'FAILED',    color: 'text-red-400 bg-red-400/10 border-red-400/20' },
    };
    
    // For running (PROGRESS) strings
    let cfgKey = status;
    if (status?.startsWith('RUNNING')) cfgKey = 'RUNNING';
    
    const cfg = configs[cfgKey] || configs['QUEUED'];
    const Icon = cfg.icon;
    
    return (
        <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${cfg.color}`}>
            <Icon size={10} className={cfg.spin ? 'animate-spin' : ''} />
            {status}
        </span>
    );
};

export default function HistoryPage() {
    const { token, login } = useStore();
    const [jobs, setJobs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [expandedJobId, setExpandedJobId] = useState(null);

    // Fetch jobs on mount
    useEffect(() => {
        const fetchJobs = async () => {
            if (!token) {
                setLoading(false);
                return;
            }

            try {
                const response = await axios.get(`${API_BASE}/jobs`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                setJobs(response.data);
                setError(null);
            } catch (err) {
                console.error("Failed to fetch history:", err);
                if (err.response?.status === 401) {
                    // Try refreshing the token
                    const refreshed = await useStore.getState().refreshSession();
                    if (refreshed) {
                        // Retry with new token
                        try {
                            const newToken = useStore.getState().token;
                            const retryRes = await axios.get(`${API_BASE}/jobs`, {
                                headers: { Authorization: `Bearer ${newToken}` }
                            });
                            setJobs(retryRes.data);
                            setError(null);
                            return;
                        } catch {
                            setError("Session expired. Please sign in again.");
                        }
                    } else {
                        setError("Session expired. Please sign in again.");
                    }
                } else {
                    setError("Could not load backtest history. Ensure the API Gateway is running.");
                }
            } finally {
                setLoading(false);
            }
        };

        fetchJobs();
    }, [token]);

    const toggleExpand = (id) => {
        setExpandedJobId(prev => prev === id ? null : id);
    };

    /* ── Google Login handler ── */
    const handleGoogleSuccess = async (credentialResponse) => {
        try {
            const res = await axios.post(`${API_BASE}/auth/google`, {
                token: credentialResponse.credential
            });
            const { token, refreshToken, name, email, picture } = res.data;
            login(token, refreshToken, { name, email, picture });
        } catch {
            alert("Login failed");
        }
    };

    return (
        <div className="flex-1 flex flex-col p-8 overflow-y-auto">
            {/* Header */}
            <div className="mb-8 border-b border-gray-800/60 pb-6">
                <h1 className="text-2xl font-bold text-white mb-2 flex items-center gap-3">
                    <History className="text-emerald-400" size={26} />
                    Command Center
                </h1>
                <p className="text-sm text-gray-500">Monitor and view logs for all your cloud backtests.</p>
            </div>

            {/* Error State */}
            {error && (
                <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-start gap-3 text-red-400">
                    <AlertCircle size={18} className="mt-0.5 flex-shrink-0" />
                    <p className="text-sm font-medium">{error}</p>
                </div>
            )}

            {/* Loading State */}
            {loading && !error && (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-500 -mt-10">
                    <Loader2 size={32} className="animate-spin text-emerald-500/50 mb-4" />
                    <p className="text-sm font-medium tracking-wide">Loading execution history...</p>
                </div>
            )}

            {/* Empty / Unauthenticated State */}
            {!loading && !error && jobs.length === 0 && (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-600 -mt-20">
                    <div className="w-20 h-20 rounded-2xl bg-gray-800/40 border border-gray-800 flex items-center justify-center mb-5">
                        <History size={32} className="text-gray-700" />
                    </div>
                    {token ? (
                        <>
                            <p className="text-sm font-medium text-gray-500 mb-1">No backtests yet</p>
                            <p className="text-xs text-gray-600">Run a strategy in the Studio to see results here.</p>
                        </>
                    ) : (
                        <div className="flex flex-col items-center">
                            <p className="text-sm font-medium text-gray-500 mb-1">Sign in required</p>
                            <p className="text-xs text-gray-600 mb-6 font-medium">Please sign in to view your backtest history.</p>
                            <div className="scale-110 shadow-2xl shadow-emerald-500/10 rounded-full overflow-hidden">
                                <GoogleLogin
                                    onSuccess={handleGoogleSuccess}
                                    onError={() => alert('Login Failed')}
                                    theme="filled_black"
                                    shape="pill"
                                />
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Data Table / Job Cards */}
            {!loading && !error && jobs.length > 0 && (
                <div className="space-y-4 pb-10">
                    {jobs.map(job => {
                        const isExpanded = expandedJobId === job.id;
                        
                        // Calculate RAM in GB
                        const ramGB = job.ramRequired ? (job.ramRequired / 1024).toFixed(0) : 1;
                        
                        // Format Dates
                        let submittedText = "Unknown Date";
                        try {
                            if (job.submittedAt) {
                                submittedText = format(parseISO(job.submittedAt), "MMM d, yyyy • h:mm a");
                            }
                        } catch (e) {
                            submittedText = "Invalid Date";
                        }

                        return (
                            <div 
                                key={job.id} 
                                className="bg-[#0a0d14] border border-gray-800/60 rounded-xl overflow-hidden hover:border-gray-700/80 transition-colors"
                            >
                                {/* Card Header (Clickable row) */}
                                <div 
                                    onClick={() => toggleExpand(job.id)}
                                    className="px-5 py-4 flex items-center justify-between cursor-pointer hover:bg-white/[0.02]"
                                >
                                    {/* Left: ID & Status */}
                                    <div className="flex items-center gap-5 w-1/3">
                                        <div className="flex items-center gap-2">
                                            {isExpanded ? (
                                                <ChevronDown size={16} className="text-gray-500" />
                                            ) : (
                                                <ChevronRight size={16} className="text-gray-600 group-hover:text-gray-400" />
                                            )}
                                            <span className="text-sm font-black text-gray-300 tracking-wider">
                                                #{job.userJobNumber || job.id}
                                            </span>
                                        </div>
                                        <StatusBadge status={job.status} />
                                    </div>

                                    {/* Middle: Config */}
                                    <div className="flex items-center gap-6 w-1/3 justify-center text-xs font-semibold text-gray-500">
                                        <div className="flex items-center gap-1.5 bg-gray-900/50 px-2 py-1 rounded-md border border-gray-800">
                                            <Code2 size={12} className="text-yellow-500/80" />
                                            {job.language || 'python'}
                                        </div>
                                        <div className="flex items-center gap-1.5 bg-gray-900/50 px-2 py-1 rounded-md border border-gray-800">
                                            <Cpu size={12} className="text-gray-400" />
                                            {ramGB} GB RAM
                                        </div>
                                    </div>

                                    {/* Right: Date */}
                                    <div className="flex items-center gap-2 w-1/3 justify-end text-xs font-semibold text-gray-500">
                                        <Calendar size={13} className="text-gray-600" />
                                        {submittedText}
                                    </div>
                                </div>

                                {/* Expanded Terminal Logs Area */}
                                {isExpanded && (
                                    <div className="border-t border-gray-800/60 bg-[#010409]">
                                        {/* Drawer Header */}
                                        <div className="px-5 py-2.5 border-b border-gray-900 flex items-center gap-2 bg-[#05080f]">
                                            <Terminal size={12} className="text-gray-500" />
                                            <span className="text-[10px] uppercase font-bold tracking-widest text-gray-500">Execution Output</span>
                                        </div>
                                        
                                        {/* Terminal Block */}
                                        <div className="p-5 overflow-x-auto">
                                            <pre className="font-mono text-[12px] text-gray-300 leading-relaxed whitespace-pre pl-2 border-l-2 border-gray-800/80">
                                                {job.output || (
                                                    <span className="text-gray-600 italic">No output logs available.</span>
                                                )}
                                            </pre>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
