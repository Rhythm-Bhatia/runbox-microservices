import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useDropzone } from 'react-dropzone';
import useStore from '../store';
import { GoogleLogin } from '@react-oauth/google';
import {
    Database,
    UploadCloud,
    Trash2,
    Calendar,
    FileSpreadsheet,
    Loader2,
    AlertCircle,
    CheckCircle2,
    X,
    HardDrive,
    Zap,
    File as FileIcon
} from 'lucide-react';
import { format, parseISO } from 'date-fns';

const API_BASE = 'http://localhost:8080';
const FREE_TIER_LIMIT = 524_288_000; // 500 MB

function formatBytes(bytes) {
    if (bytes == null || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/* ── Quota Modal ── */
function QuotaModal({ onClose }) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in">
            <div className="relative w-full max-w-md mx-4 bg-[#0d1117] border border-red-500/30 rounded-2xl shadow-2xl shadow-red-500/10 p-8 animate-scale-in">
                {/* Close */}
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/10 transition-colors"
                >
                    <X size={18} />
                </button>

                {/* Icon */}
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-red-500/20 to-orange-500/20 border border-red-500/30 flex items-center justify-center mx-auto mb-5">
                    <HardDrive size={28} className="text-red-400" />
                </div>

                <h2 className="text-xl font-bold text-white text-center mb-2">
                    Storage Limit Reached
                </h2>
                <p className="text-sm text-gray-400 text-center mb-6 leading-relaxed">
                    You've hit the <span className="text-white font-semibold">500 MB</span> free tier storage cap.
                    Upgrade to <span className="text-purple-400 font-semibold">Pro</span> to unlock unlimited storage.
                </p>

                <div className="flex gap-3">
                    <button
                        onClick={onClose}
                        className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-gray-400 bg-gray-800/60 border border-gray-700/50 hover:bg-gray-800 transition-colors"
                    >
                        Cancel
                    </button>
                    <button className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 transition-all shadow-lg shadow-purple-500/20 flex items-center justify-center gap-2">
                        <Zap size={14} />
                        Upgrade to Pro
                    </button>
                </div>
            </div>
        </div>
    );
}

export default function Datasets() {
    const { token, login } = useStore();
    const [datasets, setDatasets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [showQuotaModal, setShowQuotaModal] = useState(false);
    const [uploadFileName, setUploadFileName] = useState('');

    // Fetch datasets
    const fetchDatasets = useCallback(async () => {
        if (!token) {
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            const response = await axios.get(`${API_BASE}/datasets`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setDatasets(response.data);
            setError(null);
        } catch (err) {
            console.error("Failed to fetch datasets:", err);
            setError("Could not load datasets. Please try again.");
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        fetchDatasets();
    }, [fetchDatasets]);

    /* ── Upload Handler ── */
    const handleFile = async (file) => {
        if (!file) return;
        
        const formData = new FormData();
        formData.append("file", file);

        setUploading(true);
        setUploadProgress(0);
        setUploadFileName(file.name);
        setError(null);

        try {
            await axios.post(`${API_BASE}/datasets/upload`, formData, {
                headers: { 
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'multipart/form-data'
                },
                onUploadProgress: (progressEvent) => {
                    const percent = Math.round(
                        (progressEvent.loaded * 100) / (progressEvent.total || 1)
                    );
                    setUploadProgress(percent);
                }
            });
            setUploadProgress(100);
            // Small delay to show 100% before clearing
            setTimeout(() => {
                fetchDatasets();
                setUploading(false);
                setUploadProgress(0);
                setUploadFileName('');
            }, 600);
        } catch (err) {
            console.error("Upload failed:", err);
            if (err.response?.status === 413) {
                setShowQuotaModal(true);
            } else {
                setError(err.response?.data?.error || "Failed to upload dataset.");
            }
            setUploading(false);
            setUploadProgress(0);
            setUploadFileName('');
        }
    };

    /* ── React Dropzone ── */
    const onDrop = useCallback((acceptedFiles) => {
        if (acceptedFiles && acceptedFiles.length > 0) {
            handleFile(acceptedFiles[0]);
        }
    }, [token]);

    const {
        getRootProps,
        getInputProps,
        isDragActive,
        isDragAccept,
        isDragReject,
        open
    } = useDropzone({
        onDrop,
        noClick: true,
        noKeyboard: true,
        multiple: false,
        accept: {
            'text/csv': ['.csv'],
            'application/json': ['.json'],
            'text/plain': ['.txt'],
            'application/octet-stream': ['.parquet']
        }
    });

    /* ── Delete Handler ── */
    const handleDelete = async (id) => {
        if (!window.confirm("Are you sure you want to delete this dataset?")) return;
        
        try {
            await axios.delete(`${API_BASE}/datasets/${id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setDatasets(prev => prev.filter(d => d.id !== id));
        } catch (err) {
            console.error("Delete failed:", err);
            alert("Failed to delete dataset.");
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

    /* ── Computed: storage usage ── */
    const totalUsed = datasets.reduce((sum, d) => sum + (d.fileSize || 0), 0);
    const usagePercent = Math.min(100, (totalUsed / FREE_TIER_LIMIT) * 100);

    return (
        <div className="flex-1 flex flex-col p-8 overflow-y-auto">
            {/* Quota Modal */}
            {showQuotaModal && <QuotaModal onClose={() => setShowQuotaModal(false)} />}

            {/* Header */}
            <div className="mb-8 border-b border-gray-800/60 pb-6 flex justify-between items-end">
                <div>
                    <h1 className="text-2xl font-bold text-white mb-2 flex items-center gap-3">
                        <Database className="text-purple-400" size={26} />
                        Custom Data Pipeline
                    </h1>
                    <p className="text-sm text-gray-500">
                        Upload your proprietary CSV/JSON datasets. They will be securely mounted to <code className="bg-gray-800 text-purple-300 px-1.5 py-0.5 rounded text-xs ml-1">/app/data</code> during backtests.
                    </p>
                </div>
                {token && !loading && (
                    <div className="flex items-center gap-4">
                        <div className="text-xs font-semibold text-gray-500 bg-gray-900/50 px-3 py-1.5 rounded-md border border-gray-800">
                            {datasets.length} Dataset(s) Active
                        </div>
                    </div>
                )}
            </div>

            {/* Error State */}
            {error && (
                <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-start gap-3 text-red-400">
                    <AlertCircle size={18} className="mt-0.5 flex-shrink-0" />
                    <p className="text-sm font-medium">{error}</p>
                </div>
            )}

            {/* Unauthenticated State */}
            {!token ? (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-600 -mt-20">
                    <div className="w-20 h-20 rounded-2xl bg-gray-800/40 border border-gray-800 flex items-center justify-center mb-5">
                        <Database size={32} className="text-gray-700" />
                    </div>
                    <div className="flex flex-col items-center">
                        <p className="text-sm font-medium text-gray-500 mb-1">Sign in required</p>
                        <p className="text-xs text-gray-600 mb-6 font-medium">Please sign in to manage your datasets.</p>
                        <div className="scale-110 shadow-2xl shadow-purple-500/10 rounded-full overflow-hidden">
                            <GoogleLogin
                                onSuccess={handleGoogleSuccess}
                                onError={() => alert('Login Failed')}
                                theme="filled_black"
                                shape="pill"
                            />
                        </div>
                    </div>
                </div>
            ) : (
                <div className="max-w-4xl opacity-0 animate-fade-in-up" style={{ animationFillMode: 'forwards' }}>

                    {/* Storage Usage Bar */}
                    <div className="mb-5 p-4 rounded-xl bg-[#0a0d14] border border-gray-800/60">
                        <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2 text-xs font-semibold text-gray-400">
                                <HardDrive size={13} className="text-gray-500" />
                                Storage Used
                            </div>
                            <span className="text-xs font-mono text-gray-500">
                                {formatBytes(totalUsed)} / {formatBytes(FREE_TIER_LIMIT)}
                            </span>
                        </div>
                        <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all duration-700 ease-out ${
                                    usagePercent > 90 ? 'bg-gradient-to-r from-red-500 to-orange-500' :
                                    usagePercent > 70 ? 'bg-gradient-to-r from-yellow-500 to-orange-500' :
                                    'bg-gradient-to-r from-purple-500 to-indigo-500'
                                }`}
                                style={{ width: `${usagePercent}%` }}
                            />
                        </div>
                    </div>
                    
                    {/* Dropzone */}
                    <div className="mb-8">
                        <div
                            {...getRootProps()}
                            className={`relative flex flex-col items-center justify-center w-full border-2 border-dashed rounded-xl cursor-pointer transition-all duration-300
                                ${isDragAccept ? 'border-emerald-400 bg-emerald-500/5 scale-[1.01] shadow-lg shadow-emerald-500/10' : ''}
                                ${isDragReject ? 'border-red-400 bg-red-500/5' : ''}
                                ${isDragActive && !isDragAccept && !isDragReject ? 'border-purple-400 bg-purple-500/5 scale-[1.01]' : ''}
                                ${!isDragActive ? 'border-gray-700 bg-[#0a0d14] hover:bg-white/[0.02] hover:border-gray-500' : ''}
                                ${uploading ? 'pointer-events-none' : ''}
                            `}
                        >
                            <input {...getInputProps()} />

                            {uploading ? (
                                /* ── Upload Progress State ── */
                                <div className="w-full px-8 py-8">
                                    <div className="flex items-center gap-3 mb-4">
                                        <Loader2 size={20} className="text-purple-400 animate-spin flex-shrink-0" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-semibold text-white truncate">{uploadFileName}</p>
                                            <p className="text-xs text-gray-500 mt-0.5">Uploading securely...</p>
                                        </div>
                                        <span className="text-sm font-bold text-purple-400 tabular-nums">{uploadProgress}%</span>
                                    </div>
                                    {/* Progress Bar */}
                                    <div className="w-full h-2.5 bg-gray-800 rounded-full overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-gradient-to-r from-purple-500 via-indigo-500 to-purple-500 transition-all duration-300 ease-out upload-progress-bar"
                                            style={{ width: `${uploadProgress}%` }}
                                        />
                                    </div>
                                </div>
                            ) : isDragReject ? (
                                /* ── Drag Reject State ── */
                                <div className="flex flex-col items-center justify-center py-10">
                                    <AlertCircle size={36} className="mb-3 text-red-400" />
                                    <p className="mb-1 text-sm text-red-400 font-semibold">
                                        Unsupported file type
                                    </p>
                                    <p className="text-xs text-red-400/60 font-mono">Only CSV, JSON, PARQUET, TXT</p>
                                </div>
                            ) : isDragAccept ? (
                                /* ── Drag Accept State ── */
                                <div className="flex flex-col items-center justify-center py-10">
                                    <CheckCircle2 size={36} className="mb-3 text-emerald-400 animate-bounce" />
                                    <p className="mb-1 text-sm text-emerald-400 font-semibold">
                                        Drop to upload!
                                    </p>
                                </div>
                            ) : (
                                /* ── Default Idle State ── */
                                <div className="flex flex-col items-center justify-center py-10">
                                    <UploadCloud size={36} className="mb-3 text-gray-500" />
                                    <p className="mb-1 text-sm text-gray-400">
                                        <span className="font-semibold text-white">Drag & drop</span> your dataset here
                                    </p>
                                    <p className="text-xs text-gray-600 mt-1 font-mono mb-4">CSV, JSON, PARQUET, TXT</p>
                                    <button
                                        type="button"
                                        onClick={open}
                                        className="px-5 py-2 rounded-lg text-xs font-bold text-purple-300 bg-purple-500/10 border border-purple-500/30 hover:bg-purple-500/20 hover:border-purple-400/50 transition-all"
                                    >
                                        <FileIcon size={12} className="inline mr-1.5 -mt-0.5" />
                                        Browse Files
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Loading State */}
                    {loading && (
                        <div className="flex justify-center my-10">
                            <Loader2 size={24} className="animate-spin text-purple-500/50" />
                        </div>
                    )}

                    {/* Datasets Table */}
                    {!loading && datasets.length > 0 && (
                        <div className="bg-[#0a0d14] border border-gray-800/60 rounded-xl overflow-hidden shadow-2xl">
                            <div className="px-5 py-3 border-b border-gray-800/80 bg-[#05080f] flex items-center">
                                <span className="text-xs font-bold uppercase tracking-widest text-gray-500">Your Data Inventory</span>
                            </div>
                            
                            <div className="divide-y divide-gray-800/40">
                                {datasets.map(dataset => (
                                    <div key={dataset.id} className="px-5 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors group">
                                        
                                        {/* File Info */}
                                        <div className="flex items-center gap-4">
                                            <div className="w-10 h-10 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center flex-shrink-0">
                                                <FileSpreadsheet size={18} className="text-purple-400" />
                                            </div>
                                            <div>
                                                <h3 className="text-sm font-semibold text-gray-200 tracking-wide">
                                                    {dataset.fileName}
                                                </h3>
                                                <div className="flex items-center gap-3 mt-1 text-[11px] font-medium text-gray-500">
                                                    <span className="flex items-center gap-1">
                                                        <Calendar size={10} className="text-gray-600" />
                                                        {format(parseISO(dataset.uploadedAt), "MMM d, yyyy • h:mm a")}
                                                    </span>
                                                    {dataset.fileSize != null && (
                                                        <span className="text-gray-600">•</span>
                                                    )}
                                                    {dataset.fileSize != null && (
                                                        <span className="flex items-center gap-1">
                                                            <HardDrive size={10} className="text-gray-600" />
                                                            {formatBytes(dataset.fileSize)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Actions */}
                                        <div className="flex items-center gap-4">
                                            <div className="hidden group-hover:flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded border border-emerald-500/20 text-emerald-400 bg-emerald-500/10">
                                                <CheckCircle2 size={10} /> Active
                                            </div>
                                            <button 
                                                onClick={() => handleDelete(dataset.id)}
                                                className="p-2 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-400/10 transition-colors"
                                                title="Delete Dataset"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Empty State after login */}
                    {!loading && datasets.length === 0 && (
                        <div className="text-center py-10 border border-gray-800/40 rounded-xl bg-gray-900/20">
                            <p className="text-sm text-gray-500">No datasets uploaded yet. Drop a file above to begin.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
