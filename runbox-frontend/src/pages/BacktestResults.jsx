import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { createChart } from 'lightweight-charts';
import axios from 'axios';
import JSZip from 'jszip';
import useStore from '../store';
import {
    ArrowLeft,
    TrendingUp,
    TrendingDown,
    BarChart3,
    Target,
    Trophy,
    Skull,
    DollarSign,
    Loader2,
    AlertCircle,
} from 'lucide-react';

const API_BASE = 'http://localhost:8080';

/* ── Metric Card ── */
const MetricCard = ({ icon: Icon, label, value, subtext, color, bgGlow }) => (
    <div
        className="relative overflow-hidden rounded-2xl border border-gray-800/60 bg-[#0a0d14] p-5 group hover:border-gray-700/80 transition-all duration-300"
        style={{ boxShadow: bgGlow ? `0 0 40px -12px ${bgGlow}` : undefined }}
    >
        <div className="flex items-start justify-between mb-3">
            <div className={`p-2.5 rounded-xl border ${color.replace('text-', 'border-').replace('400', '500/20')} bg-gradient-to-br from-transparent ${color.replace('text-', 'to-').replace('400', '500/5')}`}>
                <Icon size={18} className={color} />
            </div>
        </div>
        <p className="text-[11px] uppercase tracking-widest font-bold text-gray-500 mb-1">{label}</p>
        <p className={`text-2xl font-black tracking-tight ${color}`}>{value}</p>
        {subtext && <p className="text-[11px] text-gray-500 font-medium mt-1">{subtext}</p>}
        {/* Subtle gradient line at bottom */}
        <div className={`absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent ${color.replace('text-', 'via-').replace('400', '500/40')} to-transparent`} />
    </div>
);

export default function BacktestResults() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { token } = useStore();
    const chartContainerRef = useRef(null);
    const chartRef = useRef(null);

    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Fetch result.json from the artifact zip
    useEffect(() => {
        const fetchResults = async () => {
            if (!token) {
                setError('Please sign in to view analytics.');
                setLoading(false);
                return;
            }

            try {
                const currentToken = useStore.getState().token;
                const response = await axios.get(`${API_BASE}/jobs/${id}/download`, {
                    headers: { Authorization: `Bearer ${currentToken}` },
                    responseType: 'arraybuffer',
                });

                const zip = await JSZip.loadAsync(response.data);
                const resultFile = zip.file('result.json');

                if (!resultFile) {
                    setError('No analytics data found. This job may not be a Backtrader strategy, or the analytics engine could not extract results.');
                    setLoading(false);
                    return;
                }

                const content = await resultFile.async('string');
                const parsed = JSON.parse(content);
                setData(parsed);
            } catch (err) {
                console.error('Failed to load backtest results:', err);
                if (err.response?.status === 404) {
                    setError('Job not found or artifacts unavailable.');
                } else if (err.response?.status === 403) {
                    setError('Access denied. You do not own this job.');
                } else {
                    setError('Failed to load analytics. Please try again.');
                }
            } finally {
                setLoading(false);
            }
        };

        fetchResults();
    }, [id, token]);

    // Render TradingView chart
    useEffect(() => {
        if (!data || !chartContainerRef.current) return;

        // Destroy previous chart if exists
        if (chartRef.current) {
            chartRef.current.remove();
            chartRef.current = null;
        }

        const chart = createChart(chartContainerRef.current, {
            layout: {
                background: { type: 'solid', color: '#05080f' },
                textColor: '#6b7280',
                fontFamily: "'Inter', -apple-system, sans-serif",
            },
            grid: {
                vertLines: { color: '#111827' },
                horzLines: { color: '#111827' },
            },
            crosshair: {
                mode: 0,
                vertLine: { color: '#374151', width: 1, style: 2, labelBackgroundColor: '#1f2937' },
                horzLine: { color: '#374151', width: 1, style: 2, labelBackgroundColor: '#1f2937' },
            },
            rightPriceScale: {
                borderColor: '#1f2937',
                scaleMargins: { top: 0.1, bottom: 0.1 },
            },
            timeScale: {
                borderColor: '#1f2937',
                timeVisible: true,
                secondsVisible: false,
            },
            width: chartContainerRef.current.clientWidth,
            height: 500,
        });

        chartRef.current = chart;

        // Correctly initialize Candlestick series
        const candleSeries = chart.addCandlestickSeries({
            upColor: '#22c55e',
            downColor: '#ef4444',
            borderDownColor: '#ef4444',
            borderUpColor: '#22c55e',
            wickDownColor: '#ef4444',
            wickUpColor: '#22c55e',
        });

        // Sort OHLC data chronologically to prevent TradingView crashes
        const sortedOhlc = [...data.ohlc].sort((a, b) => {
            const timeA = typeof a.time === 'string' ? new Date(a.time).getTime() : a.time;
            const timeB = typeof b.time === 'string' ? new Date(b.time).getTime() : b.time;
            return timeA - timeB;
        });
        candleSeries.setData(sortedOhlc);

        // Trade markers
        if (data.trades && data.trades.length > 0) {
            const sortedTrades = [...data.trades].sort((a, b) => {
                const timeA = typeof a.time === 'string' ? new Date(a.time).getTime() : a.time;
                const timeB = typeof b.time === 'string' ? new Date(b.time).getTime() : b.time;
                return timeA - timeB;
            });

            const markers = sortedTrades.map(trade => ({
                time: trade.time,
                position: trade.direction.toUpperCase() === 'BUY' ? 'belowBar' : 'aboveBar',
                color: trade.direction.toUpperCase() === 'BUY' ? '#22c55e' : '#ef4444',
                shape: trade.direction.toUpperCase() === 'BUY' ? 'arrowUp' : 'arrowDown',
                text: `${trade.direction} @ $${trade.price.toFixed(2)}`,
                size: 1,
            }));

            candleSeries.setMarkers(markers);
        }

        // Fit content
        chart.timeScale().fitContent();

        // Responsive resize
        const handleResize = () => {
            if (chartContainerRef.current && chartRef.current) {
                chartRef.current.applyOptions({
                    width: chartContainerRef.current.clientWidth,
                });
            }
        };

        window.addEventListener('resize', handleResize);
        return () => {
            window.removeEventListener('resize', handleResize);
            if (chartRef.current) {
                chartRef.current.remove();
                chartRef.current = null;
            }
        };
    }, [data]);

    // Metrics formatting
    const metrics = data?.metrics || {};
    const pnl = (metrics.final_value || 0) - (metrics.starting_value || 0);
    const pnlPct = metrics.starting_value ? ((pnl / metrics.starting_value) * 100).toFixed(2) : '0.00';

    return (
        <div className="flex-1 flex flex-col p-8 overflow-y-auto">
            {/* Header with Back Button */}
            <div className="mb-6 border-b border-gray-800/60 pb-5">
                <button
                    onClick={() => navigate('/history')}
                    className="flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-4 group cursor-pointer"
                >
                    <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
                    Back to Command Center
                </button>
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-white flex items-center gap-3">
                            <div className="p-2.5 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
                                <BarChart3 className="text-emerald-400" size={22} />
                            </div>
                            Backtest Analytics
                        </h1>
                        <p className="text-sm text-gray-500 mt-1 ml-[52px]">
                            Job #{id} — Institutional-Grade Performance Report
                        </p>
                    </div>
                </div>
            </div>

            {/* Loading */}
            {loading && (
                <div className="flex-1 flex flex-col items-center justify-center text-gray-500 -mt-10">
                    <Loader2 size={32} className="animate-spin text-emerald-500/50 mb-4" />
                    <p className="text-sm font-medium tracking-wide">Loading analytics data...</p>
                </div>
            )}

            {/* Error */}
            {error && !loading && (
                <div className="flex-1 flex flex-col items-center justify-center -mt-10">
                    <div className="p-6 rounded-2xl bg-red-500/5 border border-red-500/20 max-w-md text-center">
                        <AlertCircle size={32} className="text-red-400 mx-auto mb-3" />
                        <p className="text-sm text-red-300 font-medium">{error}</p>
                        <button
                            onClick={() => navigate('/history')}
                            className="mt-4 text-xs text-gray-400 hover:text-white transition-colors cursor-pointer"
                        >
                            ← Return to Command Center
                        </button>
                    </div>
                </div>
            )}

            {/* Main Content */}
            {data && !loading && (
                <div className="space-y-6 pb-10">
                    {/* Metrics Cards Row */}
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                        <MetricCard
                            icon={BarChart3}
                            label="Sharpe Ratio"
                            value={metrics.sharpe_ratio !== null && metrics.sharpe_ratio !== undefined ? metrics.sharpe_ratio.toFixed(2) : 'N/A'}
                            subtext="Risk-adjusted return"
                            color={metrics.sharpe_ratio > 1 ? 'text-emerald-400' : metrics.sharpe_ratio > 0 ? 'text-yellow-400' : 'text-red-400'}
                            bgGlow={metrics.sharpe_ratio > 1 ? '#22c55e20' : undefined}
                        />
                        <MetricCard
                            icon={TrendingDown}
                            label="Max Drawdown"
                            value={`${metrics.max_drawdown_pct?.toFixed(2) || '0.00'}%`}
                            subtext="Peak-to-trough decline"
                            color={metrics.max_drawdown_pct < 10 ? 'text-emerald-400' : metrics.max_drawdown_pct < 25 ? 'text-yellow-400' : 'text-red-400'}
                        />
                        <MetricCard
                            icon={Target}
                            label="Win Rate"
                            value={`${metrics.win_rate_pct?.toFixed(1) || '0.0'}%`}
                            subtext={`${metrics.won_trades || 0}W / ${metrics.lost_trades || 0}L`}
                            color={metrics.win_rate_pct >= 50 ? 'text-emerald-400' : 'text-red-400'}
                        />
                        <MetricCard
                            icon={Trophy}
                            label="Total Trades"
                            value={metrics.total_trades || 0}
                            subtext="Closed positions"
                            color="text-blue-400"
                        />
                        <MetricCard
                            icon={pnl >= 0 ? TrendingUp : Skull}
                            label="P&L"
                            value={`${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`}
                            subtext={`${pnl >= 0 ? '+' : ''}${pnlPct}% return`}
                            color={pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}
                            bgGlow={pnl >= 0 ? '#22c55e15' : '#ef444415'}
                        />
                        <MetricCard
                            icon={DollarSign}
                            label="Final Value"
                            value={`$${(metrics.final_value || 0).toLocaleString()}`}
                            subtext={`Started: $${(metrics.starting_value || 0).toLocaleString()}`}
                            color="text-purple-400"
                        />
                    </div>

                    {/* TradingView Chart */}
                    <div className="rounded-2xl border border-gray-800/60 bg-[#0a0d14] overflow-hidden">
                        {/* Chart Header */}
                        <div className="px-6 py-4 border-b border-gray-800/60 flex items-center justify-between bg-[#0d1117]">
                            <div className="flex items-center gap-3">
                                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="text-sm font-bold text-white tracking-wide">Price Action & Trade Signals</span>
                            </div>
                            <div className="flex items-center gap-4 text-[11px] font-semibold text-gray-500">
                                <span className="flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Buy Signals
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-red-500 inline-block" /> Sell Signals
                                </span>
                                <span>{data.ohlc?.length || 0} candles</span>
                                <span>{data.trades?.length || 0} trades</span>
                            </div>
                        </div>

                        {/* Chart Container */}
                        <div ref={chartContainerRef} className="w-full" style={{ minHeight: 500 }} />
                    </div>
                </div>
            )}
        </div>
    );
}