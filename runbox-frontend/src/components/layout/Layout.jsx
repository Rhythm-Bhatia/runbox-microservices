import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Code2, History, KeyRound, Terminal, ShieldCheck, Database } from 'lucide-react';
import { GoogleLogin } from '@react-oauth/google';
import axios from 'axios';
import useStore from '../../store';

const API_BASE = 'http://localhost:8080';

const sidebarLinks = [
    { to: '/', icon: Code2, label: 'Studio' },
    { to: '/history', icon: History, label: 'Command Center' },
    { to: '/vault', icon: KeyRound, label: 'Vault' },
    { to: '/datasets', icon: Database, label: 'Datasets' },
];

export default function Layout() {
    const location = useLocation();
    const { token, user, login, logout } = useStore();

    const handleGoogleSuccess = async (credentialResponse) => {
        try {
            const res = await axios.post(`${API_BASE}/auth/google`, {
                token: credentialResponse.credential
            });
            const { token, refreshToken, name, email, picture } = res.data;
            login(token, refreshToken, { name, email, picture });
        } catch (error) {
            console.error("Login Failed:", error);
            alert("Login failed! Ensure backend is running and tokens match.");
        }
    };

    return (
        <div className="h-screen flex bg-[#0d1117] text-gray-300 overflow-hidden">
            {/* ── Left Sidebar ── */}
            <aside className="w-16 flex flex-col items-center py-6 gap-2 border-r border-gray-800/60 bg-[#010409]">
                {/* Logo */}
                <div className="mb-6 flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <Terminal size={20} className="text-emerald-400" />
                </div>

                {/* Nav Icons */}
                {sidebarLinks.map(({ to, icon: Icon, label }) => {
                    const isActive = location.pathname === to;
                    return (
                        <NavLink
                            key={to}
                            to={to}
                            title={label}
                            className={`
                                group relative flex items-center justify-center w-11 h-11 rounded-xl transition-all duration-200
                                ${isActive
                                    ? 'bg-gray-800 text-white shadow-lg shadow-black/30'
                                    : 'text-gray-600 hover:text-gray-300 hover:bg-gray-800/50'
                                }
                            `}
                        >
                            <Icon size={20} />
                            {/* Tooltip */}
                            <span className="absolute left-full ml-3 px-2.5 py-1 text-xs font-medium bg-gray-800 text-gray-200 rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 whitespace-nowrap z-50 border border-gray-700/50 shadow-xl">
                                {label}
                            </span>
                        </NavLink>
                    );
                })}
            </aside>

            {/* ── Main Area ── */}
            <div className="flex-1 flex flex-col min-w-0">
                {/* Top Navbar */}
                <nav className="h-12 flex items-center justify-between px-5 border-b border-gray-800/60 bg-[#0d1117] flex-shrink-0">
                    <span className="text-sm font-bold tracking-wide text-gray-400">
                        <span className="text-emerald-400">Run</span>Box
                    </span>
                    {token && user ? (
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2.5">
                                {user.picture && (
                                    <img 
                                        src={user.picture} 
                                        alt={user.name} 
                                        className="w-7 h-7 rounded-full border border-gray-700"
                                    />
                                )}
                                <span className="text-xs text-gray-300 font-medium hidden sm:block">
                                    {user.name || user.email}
                                </span>
                            </div>
                            <button 
                                onClick={logout} 
                                className="text-xs font-semibold text-gray-500 border border-gray-700/50 px-4 py-1.5 rounded-lg hover:text-red-400 hover:border-red-400/50 hover:bg-red-400/10 transition-all focus:outline-none"
                            >
                                Sign Out
                            </button>
                        </div>
                    ) : (
                        <div className="scale-90 origin-right flex items-center h-full pt-1.5">
                            <GoogleLogin
                                onSuccess={handleGoogleSuccess}
                                onError={() => alert('Login Failed')}
                                theme="filled_black"
                                shape="pill"
                                text="signin_with"
                            />
                        </div>
                    )}
                </nav>

                {/* Page Content */}
                <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
