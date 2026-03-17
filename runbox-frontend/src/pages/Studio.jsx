import React, { useState, useRef, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import axios from 'axios';
import useStore from '../store';
import { GoogleLogin } from '@react-oauth/google';
import {
    Play,
    ChevronUp,
    ChevronDown,
    Cpu,
    CheckCircle2,
    CircleDot,
    AlertCircle,
    Loader2,
    Terminal,
} from 'lucide-react';

const API_BASE = 'http://localhost:8080';
const POLL_INTERVAL_MS = 3000;

/* ── Status Badge ── */
const StatusBadge = ({ status }) => {
    const configs = {
        IDLE:      null,
        QUEUED:    { icon: CircleDot,    text: 'QUEUED',    color: 'text-yellow-500 bg-yellow-500/10 border-yellow-500/20' },
        RUNNING:   { icon: Loader2,      text: 'RUNNING',   color: 'text-blue-400 bg-blue-400/10 border-blue-400/20', spin: true },
        COMPLETED: { icon: CheckCircle2, text: 'COMPLETED', color: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20' },
        FAILED:    { icon: AlertCircle,  text: 'FAILED',    color: 'text-red-400 bg-red-400/10 border-red-400/20' },
    };
    const cfg = configs[status];
    if (!cfg) return null;
    const Icon = cfg.icon;
    return (
        <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${cfg.color}`}>
            <Icon size={10} className={cfg.spin ? 'animate-spin' : ''} />
            {cfg.text}
        </span>
    );
};

/* ── Default Python Script ── */
const DEFAULT_SCRIPT = `import pandas as pd
from datetime import datetime

# ── RunBox Backtesting Template ──
# Your Zerodha / broker API keys are auto-injected
# from The Vault as environment variables.

def backtest():
    print("Fetching NIFTY 50 historical data...")
    # df = pd.read_csv("nifty_2024.csv")

    # Strategy: Simple Moving Average Crossover
    short_window = 20
    long_window = 50

    print(f"Running SMA({short_window}/{long_window}) strategy...")
    print("Generating tear sheet...")
    print("Backtest complete. Results saved to /output/tearsheet.pdf")

if __name__ == "__main__":
    backtest()
`;

export default function Studio() {
    const { jobStatus, terminalOutput, setJobStatus, addLog, clearLogs, token, login } = useStore();
    const [ram, setRam] = useState('2GB');
    const [code, setCode] = useState(DEFAULT_SCRIPT);
    const [isTerminalOpen, setIsTerminalOpen] = useState(false);
    const pollingRef = useRef(null);

    /* ── Stop Polling ── */
    const stopPolling = useCallback(() => {
        if (pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
        }
    }, []);

    /* ── Start Polling a Job ── */
    const startPolling = useCallback((jobId) => {
        stopPolling(); // Clear any existing poll

        let lastStatus = 'QUEUED';

        pollingRef.current = setInterval(async () => {
            try {
                const currentToken = useStore.getState().token;
                const res = await axios.get(`${API_BASE}/jobs/${jobId}`, {
                    headers: { Authorization: `Bearer ${currentToken}` }
                });
                const job = res.data;

                // Only log transitions
                if (job.status !== lastStatus) {
                    if (job.status === 'RUNNING') {
                        addLog('> Worker node assigned. Spinning up Docker sandbox...');
                        addLog('> Injecting Vault secrets as environment variables...');
                        addLog('> Executing script in sandbox...');
                    }

                    if (job.status === 'COMPLETED') {
                        if (job.output) {
                            addLog('');
                            addLog('── Output ──────────────────────────');
                            job.output.split('\n').forEach(line => addLog(line));
                            addLog('───────────────────────────────────');
                        }
                        addLog('');
                        addLog('✓ Job finished successfully.');
                        addLog('  View Command Center for tear sheets and CSV downloads.');
                        addLog('');
                        addLog('  ℹ Your code ran securely in the cloud.');
                    }

                    if (job.status === 'FAILED') {
                        addLog('');
                        addLog('✗ Job execution failed.');
                        if (job.output) {
                            job.output.split('\n').forEach(line => addLog(`  ${line}`));
                        }
                    }

                    setJobStatus(job.status);
                    lastStatus = job.status;
                }

                // Stop polling on terminal states
                if (['COMPLETED', 'FAILED'].includes(job.status)) {
                    stopPolling();
                }
            } catch (err) {
                addLog(`> [Poll Error] ${err.message}`);
            }
        }, POLL_INTERVAL_MS);
    }, [setJobStatus, addLog, stopPolling]);

    /* ── Submit Job to Backend ── */
    const handleRun = async () => {
        clearLogs();
        setIsTerminalOpen(true);
        setJobStatus('QUEUED');
        addLog('> Submitting job to cloud...');

        // Parse RAM string (e.g. "2GB" → 2048)
        const ramMB = parseInt(ram) * 1024;
        addLog(`> Config: Python 3.9 · RAM ${ram} · Timeout 1h`);

        try {
            const response = await axios.post(`${API_BASE}/jobs`, {
                script: code,
                language: 'python',
                ramRequired: ramMB,
                status: 'QUEUED',
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });

            const job = response.data;
            const displayNumber = job.userJobNumber || job.id;
            addLog(`> Job accepted! ID: #${displayNumber}`);
            addLog('> Waiting for worker node assignment...');

            // Start polling for status updates
            startPolling(job.id);

        } catch (err) {
            console.error('Submit failed:', err);
            setJobStatus('FAILED');
            addLog(`> [Error] ${err.response?.data?.message || err.message}`);
            addLog('> Check that the API Gateway and Job Service are running.');
        }
    };

    /* ── Google Login handler for inline sign-in ── */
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
        <div className="flex-1 flex flex-col min-h-0">
            {/* ── Config Bar ── */}
            <div className="h-12 flex items-center justify-between px-5 border-b border-gray-800/60 bg-[#0d1117] flex-shrink-0">
                <div className="flex items-center gap-3">
                    {/* Language Badge */}
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-800/50 border border-gray-700/40 text-xs font-medium text-gray-400">
                        <div className="w-2.5 h-2.5 rounded-full bg-yellow-400/80" />
                        Python 3.9
                    </div>

                    {/* RAM Selector */}
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-800/50 border border-gray-700/40">
                        <Cpu size={13} className="text-gray-500" />
                        <select
                            value={ram}
                            onChange={(e) => setRam(e.target.value)}
                            className="bg-transparent text-xs font-medium text-gray-400 outline-none cursor-pointer"
                        >
                            <option value="1GB">1 GB RAM</option>
                            <option value="2GB">2 GB RAM</option>
                            <option value="4GB">4 GB RAM</option>
                        </select>
                    </div>
                </div>

                {/* Run Button Area */}
                <div className="flex items-center gap-3">
                    {!token ? (
                        <div className="scale-90 origin-right">
                            <GoogleLogin
                                onSuccess={handleGoogleSuccess}
                                onError={() => alert('Login Failed')}
                                theme="filled_black"
                                shape="pill"
                                text="signin_with"
                            />
                        </div>
                    ) : (
                        <button
                            onClick={handleRun}
                            disabled={jobStatus === 'RUNNING' || jobStatus === 'QUEUED'}
                            className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-black px-5 py-1.5 rounded-lg text-xs font-bold transition-all active:scale-[0.97] shadow-lg shadow-emerald-500/20"
                        >
                            {jobStatus === 'RUNNING' || jobStatus === 'QUEUED' ? (
                                <Loader2 size={14} className="animate-spin" />
                            ) : (
                                <Play size={14} fill="currentColor" />
                            )}
                            {jobStatus === 'RUNNING' ? 'Executing...' : 'Run Backtest'}
                        </button>
                    )}
                </div>
            </div>

            {/* ── Monaco Editor ── */}
            <div className="flex-1 min-h-0 relative">
                <div className="absolute inset-0">
                    <Editor
                        height="100%"
                        language="python"
                        theme="vs-dark"
                        value={code}
                        onChange={(v) => setCode(v || '')}
                        options={{
                            minimap: { enabled: false },
                            fontSize: 13,
                            fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
                            lineHeight: 1.7,
                            padding: { top: 20, bottom: 20 },
                            smoothScrolling: true,
                            cursorBlinking: 'smooth',
                            cursorSmoothCaretAnimation: 'on',
                            scrollBeyondLastLine: false,
                            automaticLayout: true,
                            renderLineHighlight: 'gutter',
                            glyphMargin: false,
                            folding: true,
                            lineNumbers: 'on',
                            bracketPairColorization: { enabled: true },
                        }}
                    />
                </div>
            </div>

            {/* ── Terminal Drawer ── */}
            <div
                className="border-t border-gray-800/60 bg-[#010409] flex flex-col transition-all duration-300 ease-in-out flex-shrink-0"
                style={{ height: isTerminalOpen ? '260px' : '36px' }}
            >
                {/* Drawer Handle */}
                <button
                    onClick={() => setIsTerminalOpen(!isTerminalOpen)}
                    className="h-9 flex items-center justify-between px-5 cursor-pointer hover:bg-gray-800/30 transition-colors flex-shrink-0"
                >
                    <div className="flex items-center gap-3">
                        <Terminal size={13} className="text-gray-600" />
                        <span className="text-[11px] font-bold uppercase tracking-widest text-gray-600">
                            Terminal
                        </span>
                        <StatusBadge status={jobStatus} />
                    </div>
                    {isTerminalOpen ? (
                        <ChevronDown size={14} className="text-gray-600" />
                    ) : (
                        <ChevronUp size={14} className="text-gray-600" />
                    )}
                </button>

                {/* Terminal Content */}
                {isTerminalOpen && (
                    <div className="flex-1 px-5 py-3 font-mono text-[12px] overflow-y-auto leading-relaxed">
                        {terminalOutput.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-gray-700">
                                <Terminal size={28} className="mb-2 opacity-30" />
                                <p className="text-xs">Click "Run Backtest" to start execution</p>
                            </div>
                        ) : (
                            <div className="space-y-0.5">
                                {terminalOutput.map((line, i) => (
                                    <div
                                        key={i}
                                        className={`
                                            ${line.startsWith('✓') ? 'text-emerald-400 font-semibold' : ''}
                                            ${line.startsWith('✗') ? 'text-red-400 font-semibold' : ''}
                                            ${line.startsWith('  ℹ') || line.startsWith('    ') ? 'text-gray-500 italic' : ''}
                                            ${line.startsWith('>') ? 'text-gray-400' : ''}
                                            ${line.startsWith('──') ? 'text-gray-600' : ''}
                                            ${!line ? 'h-3' : ''}
                                        `}
                                    >
                                        {line}
                                    </div>
                                ))}

                                {/* Safe-to-close banner */}
                                {jobStatus === 'RUNNING' && (
                                    <div className="mt-4 p-3 bg-blue-500/5 border border-blue-500/15 rounded-lg text-blue-400/80 text-[11px] leading-relaxed">
                                        🔒 Your code is running securely in the cloud. You can safely close this window. We'll notify you when it's done.
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
