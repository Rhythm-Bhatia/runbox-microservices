import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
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
    Code2,
    Download,
    LineChart as LineChartIcon,
    X as XIcon,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import JSZip from 'jszip';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer
} from 'recharts';

const CHART_COLORS = ['#34D399', '#60A5FA', '#C084FC', '#FBBF24', '#F87171'];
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
    const navigate = useNavigate();
    const { token, login } = useStore();
    const [jobs, setJobs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [expandedJobId, setExpandedJobId] = useState(null);
    const [downloading, setDownloading] = useState(null); // Track which job is downloading

    // --- Phase 9 Alpha Dashboard States ---
    const [selectedJobs, setSelectedJobs] = useState([]);
    const [comparing, setComparing] = useState(false);
    const [chartData, setChartData] = useState([]);
    const [showAlphaModal, setShowAlphaModal] = useState(false);
    const [chartLines, setChartLines] = useState([]); // Keeps track of the Job IDs being charted

    // Selection toggle for checkboxes
    const toggleSelection = (e, jobId) => {
        e.stopPropagation();
        setSelectedJobs(prev => {
            if (prev.includes(jobId)) return prev.filter(id => id !== jobId);
            if (prev.length >= 3) {
                alert("You can compare up to 3 strategies at once.");
                return prev;
            }
            return [...prev, jobId];
        });
    };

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

    /* ── Download Artifacts handler ── */
    const handleDownload = async (e, jobId) => {
        e.stopPropagation(); // Don't toggle expand
        setDownloading(jobId);
        
        try {
            const currentToken = useStore.getState().token;
            const response = await axios.get(`${API_BASE}/jobs/${jobId}/download`, {
                headers: { Authorization: `Bearer ${currentToken}` },
                responseType: 'blob'
            });
            
            // Create a download link from the blob
            const blob = new Blob([response.data], { type: 'application/zip' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `job_${jobId}_artifacts.zip`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error("Download failed:", err);
            alert("Download failed. Artifacts may not be available for this job.");
        } finally {
            setDownloading(null);
        }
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

    /* ── Compare Selected Strategies (Phase 9) ── */
    const handleCompare = async () => {
        if (selectedJobs.length === 0) return;
        setComparing(true);
        try {
            const currentToken = useStore.getState().token;
            const allCurves = [];
            
            for (const jobId of selectedJobs) {
                // Fetch zip artifact
                const response = await axios.get(`${API_BASE}/jobs/${jobId}/artifact`, {
                    headers: { Authorization: `Bearer ${currentToken}` },
                    responseType: 'arraybuffer'
                });
                
                // Unzip and extract equity_curve.json
                const zip = await JSZip.loadAsync(response.data);
                const file = zip.file('equity_curve.json');
                if (file) {
                    const content = await file.async('string');
                    const parsed = JSON.parse(content);
                    allCurves.push({ jobId, data: parsed });
                }
            }
            
            if (allCurves.length === 0) {
                alert("None of the selected jobs contained an equity curve.");
                setComparing(false);
                return;
            }

            // Merge data for Recharts (aligning points by date)
            const mergedMap = new Map();
            const lines = [];
            
            allCurves.forEach((curve, index) => {
                const jobInfo = jobs.find(j => j.id === curve.jobId);
                const displayNumber = jobInfo ? (jobInfo.userJobNumber || curve.jobId) : curve.jobId;
                const label = `Job #${displayNumber}`;
                
                lines.push({ dataKey: label, color: CHART_COLORS[index % CHART_COLORS.length] });
                
                curve.data.forEach(point => {
                    const dateStr = point.date.split('T')[0];
                    if (!mergedMap.has(dateStr)) {
                        mergedMap.set(dateStr, { date: dateStr });
                    }
                    mergedMap.get(dateStr)[label] = point.value;
                });
            });
            
            // Sort chronologically
            const sortedData = Array.from(mergedMap.values()).sort((a, b) => new Date(a.date) - new Date(b.date));
            
            setChartData(sortedData);
            setChartLines(lines);
            setShowAlphaModal(true);
        } catch (err) {
            console.error("Comparison failed:", err);
            alert("Failed to load equity curves. Ensure selected jobs have valid artifacts.");
        } finally {
            setComparing(false);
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
                                    {/* Left: ID & Status Phase 9 Checkbox */}
                                    <div className="flex items-center gap-5 w-1/3">
                                        <div className="flex items-center gap-2">
                                            {job.artifactUrl && job.status === 'COMPLETED' ? (
                                                <input 
                                                    type="checkbox" 
                                                    className="w-4 h-4 mx-1 rounded border-gray-700 bg-gray-900/50 accent-emerald-500 cursor-pointer"
                                                    checked={selectedJobs.includes(job.id)}
                                                    onChange={(e) => toggleSelection(e, job.id)}
                                                    onClick={(e) => e.stopPropagation()}
                                                    title="Select for Alpha Comparison"
                                                />
                                            ) : (
                                                <div className="w-6" /> // spacer
                                            )}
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

                                    {/* Middle: Config + Download */}
                                    <div className="flex items-center gap-4 w-1/3 justify-center text-xs font-semibold text-gray-500">
                                        <div className="flex items-center gap-1.5 bg-gray-900/50 px-2 py-1 rounded-md border border-gray-800">
                                            <Code2 size={12} className="text-yellow-500/80" />
                                            {job.language || 'python'}
                                        </div>
                                        <div className="flex items-center gap-1.5 bg-gray-900/50 px-2 py-1 rounded-md border border-gray-800">
                                            <Cpu size={12} className="text-gray-400" />
                                            {ramGB} GB RAM
                                        </div>
                                        {/* Download Button */}
                                        {job.artifactUrl && (
                                            <button
                                                onClick={(e) => handleDownload(e, job.id)}
                                                disabled={downloading === job.id}
                                                className="flex items-center gap-1.5 px-3 py-1 rounded-md border text-emerald-400 bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20 hover:border-emerald-400/50 transition-all duration-200 cursor-pointer disabled:opacity-50"
                                                title="Download output artifacts"
                                            >
                                                {downloading === job.id ? (
                                                    <Loader2 size={12} className="animate-spin" />
                                                ) : (
                                                    <Download size={12} />
                                                )}
                                                {downloading === job.id ? 'Downloading...' : 'Results'}
                                            </button>
                                        )}
                                        {/* Analytics Button */}
                                        {job.status === 'COMPLETED' && (
                                            <button
                                                onClick={(e) => { e.stopPropagation(); navigate(`/backtest/${job.id}`); }}
                                                className="flex items-center gap-1.5 px-3 py-1 rounded-md border text-purple-400 bg-purple-500/10 border-purple-500/30 hover:bg-purple-500/20 hover:border-purple-400/50 transition-all duration-200 cursor-pointer"
                                                title="View Backtest Analytics"
                                            >
                                                <LineChartIcon size={12} />
                                                Analytics
                                            </button>
                                        )}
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

            {/* Alpha Dashboard Floating Button */}
            {selectedJobs.length > 0 && (
                <div className="fixed bottom-8 flex justify-center w-[calc(100%-240px)] left-[240px] z-40 pointer-events-none">
                    <div className="pointer-events-auto bg-[#1a1f2b] p-1.5 rounded-2xl border border-gray-700/50 shadow-2xl flex items-center gap-3 animate-in slide-in-from-bottom-5">
                        <span className="text-gray-400 text-sm font-semibold px-3">
                            {selectedJobs.length} selected
                        </span>
                        <button
                            onClick={handleCompare}
                            disabled={comparing}
                            className="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition-all shadow-lg shadow-purple-600/20"
                        >
                            {comparing ? <Loader2 size={16} className="animate-spin" /> : <LineChartIcon size={16} />}
                            {comparing ? 'Parsing ZIP Artifacts...' : 'Compare Strategies'}
                        </button>
                    </div>
                </div>
            )}

            {/* Alpha Modal Overlay */}
            {showAlphaModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm transition-all duration-300 animate-in fade-in">
                    <div className="bg-[#0a0d14] border border-gray-800 rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        {/* Modal Header */}
                        <div className="px-6 py-5 border-b border-gray-800/60 flex items-center justify-between bg-[#0d1117]">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 bg-purple-500/10 rounded-xl border border-purple-500/20">
                                    <LineChartIcon className="text-purple-400" size={24} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-white tracking-wide">The Alpha Dashboard</h2>
                                    <p className="text-xs text-gray-400 font-medium">Cross-Strategy Equity Curve Comparison</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowAlphaModal(false)}
                                className="p-2 text-gray-500 hover:text-white hover:bg-white/10 rounded-full transition-colors cursor-pointer"
                            >
                                <XIcon size={20} />
                            </button>
                        </div>
                        
                        {/* Chart Area */}
                        <div className="p-8 h-[500px] w-full bg-[#05080f]">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart
                                    data={chartData}
                                    margin={{ top: 10, right: 30, left: 20, bottom: 0 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                                    <XAxis 
                                        dataKey="date" 
                                        stroke="#4b5563" 
                                        tick={{ fill: '#6b7280', fontSize: 11 }}
                                        tickMargin={10}
                                        minTickGap={30}
                                    />
                                    <YAxis 
                                        stroke="#4b5563" 
                                        tick={{ fill: '#6b7280', fontSize: 11 }}
                                        tickFormatter={(val) => '$' + val.toLocaleString()}
                                        domain={['auto', 'auto']}
                                    />
                                    <RechartsTooltip 
                                        contentStyle={{ backgroundColor: '#111827', borderColor: '#374151', borderRadius: '12px', color: '#e5e7eb', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)' }}
                                        itemStyle={{ fontSize: 13, fontWeight: 500 }}
                                        labelStyle={{ color: '#9ca3af', marginBottom: '8px', fontWeight: 600 }}
                                    />
                                    <Legend 
                                        wrapperStyle={{ paddingTop: '20px' }}
                                        iconType="line"
                                    />
                                    {chartLines.map((line) => (
                                        <Line
                                            key={line.dataKey}
                                            type="monotone"
                                            dataKey={line.dataKey}
                                            stroke={line.color}
                                            strokeWidth={3}
                                            dot={false}
                                            activeDot={{ r: 6, strokeWidth: 0 }}
                                        />
                                    ))}
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
