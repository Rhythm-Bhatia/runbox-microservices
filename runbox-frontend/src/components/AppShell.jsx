import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import useStore from '../store';
import { AuthModal } from './AuthModal';
import { Terminal, History, LogIn, User, LogOut, ChevronRight } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs) {
    return twMerge(clsx(inputs));
}

export const AppShell = () => {
    const { user, logout, token } = useStore();
    const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

    const handleProtectedNavigation = (e, path) => {
        if (!user && path === '/history') {
            e.preventDefault();
            setIsAuthModalOpen(true);
        }
    };

    return (
        <div className="min-h-screen bg-[#09090b] text-zinc-300 flex flex-col font-sans selection:bg-zinc-100 selection:text-black">
            {/* Navigation Bar - Classic & Soothing */}
            <nav className="h-16 border-b border-zinc-900/50 bg-[#09090b]/80 backdrop-blur-xl sticky top-0 z-40 flex items-center justify-between px-8">
                <div className="flex items-center gap-10">
                    {/* Minimalist Logo */}
                    <div className="flex items-center gap-2.5 group cursor-pointer transition-opacity hover:opacity-80">
                        <div className="w-7 h-7 bg-zinc-100 rounded-lg flex items-center justify-center shadow-lg shadow-white/5">
                            <Terminal size={15} className="text-black" />
                        </div>
                        <span className="font-bold text-[17px] tracking-tight text-zinc-100">RunBox</span>
                    </div>

                    {/* Navigation Items */}
                    <div className="flex items-center gap-1">
                        <NavLink 
                            to="/" 
                            className={({ isActive }) => cn(
                                "px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-all",
                                isActive ? "bg-zinc-800/80 text-zinc-100" : "text-zinc-500 hover:text-zinc-300"
                            )}
                        >
                            Studio
                        </NavLink>
                        <NavLink 
                            to="/history" 
                            onClick={(e) => handleProtectedNavigation(e, '/history')}
                            className={({ isActive }) => cn(
                                "px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-all",
                                isActive ? "bg-zinc-800/80 text-zinc-100" : "text-zinc-500 hover:text-zinc-300"
                            )}
                        >
                            History
                        </NavLink>
                    </div>
                </div>

                <div className="flex items-center gap-6">
                    {user ? (
                        <div className="flex items-center gap-4 group relative">
                            <div className="text-right hidden sm:block">
                                <p className="text-[13px] font-bold text-zinc-100 leading-none mb-1">{user.name}</p>
                                <p className="text-[11px] font-medium text-zinc-500 leading-none">{user.email}</p>
                            </div>
                            <img 
                                src={user.picture} 
                                alt={user.name} 
                                className="w-8 h-8 rounded-full border border-zinc-800 group-hover:border-zinc-500 transition-all cursor-pointer ring-4 ring-transparent group-hover:ring-zinc-900"
                            />
                            
                            {/* Simple Dropdown */}
                            <div className="absolute right-0 top-full pt-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300">
                                <div className="bg-[#0c0c0e] border border-zinc-800/50 rounded-2xl shadow-2xl p-2 min-w-[180px] backdrop-blur-2xl">
                                    <button 
                                        onClick={logout}
                                        className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-semibold text-zinc-400 hover:text-red-400 hover:bg-red-500/5 rounded-xl transition-all"
                                    >
                                        <LogOut size={14} />
                                        Sign out
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <button 
                            onClick={() => setIsAuthModalOpen(true)}
                            className="text-[13px] font-bold text-zinc-100 bg-zinc-900/50 hover:bg-zinc-800 border border-zinc-800/50 px-5 py-2 rounded-xl transition-all active:scale-95 shadow-lg shadow-black/20"
                        >
                            Sign in
                        </button>
                    )}
                </div>
            </nav>

            {/* Content Area */}
            <main className="flex-1 flex flex-col relative overflow-hidden">
                <Outlet context={{ setIsAuthModalOpen }} />
            </main>

            <AuthModal 
                isOpen={isAuthModalOpen} 
                onClose={() => setIsAuthModalOpen(false)} 
            />
        </div>
    );
};
