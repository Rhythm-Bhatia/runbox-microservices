import React, { useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import axios from 'axios';
import useStore from '../store';
import { LogIn, Loader2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const API_BASE = 'http://localhost:8080';

export const AuthModal = ({ isOpen, onClose }) => {
    const { login } = useStore();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);

    const handleGoogleSuccess = async (credentialResponse) => {
        setIsLoading(true);
        setError(null);
        try {
            // Send the Google ID token (credential) to our backend
            const response = await axios.post(`${API_BASE}/auth/google`, {
                token: credentialResponse.credential
            });

            const { token, refreshToken, name, email, picture } = response.data;

            // Store everything in unified Zustand store
            login(token, refreshToken, { name, email, picture });
            onClose();
        } catch (err) {
            console.error("Login failed:", err);
            setError(err.response?.data?.error || "Failed to authenticate.");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <motion.div 
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 10 }}
                        className="bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl w-full max-w-md overflow-hidden relative"
                    >
                        <button 
                            onClick={onClose}
                            className="absolute top-4 right-4 text-zinc-500 hover:text-white transition-colors"
                        >
                            <X size={20} />
                        </button>
                        
                        <div className="p-8 text-center">
                            <div className="w-16 h-16 bg-blue-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
                                <LogIn className="text-blue-400" size={32} />
                            </div>
                            
                            <h2 className="text-2xl font-bold text-white mb-2">Sign in Required</h2>
                            <p className="text-zinc-400 mb-8">
                                To run code securely on our cloud infrastructure, you need to sign in.
                            </p>

                            {error && (
                                <div className="p-3 mb-6 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
                                    {error}
                                </div>
                            )}

                            {isLoading ? (
                                <div className="flex items-center justify-center py-3">
                                    <Loader2 className="animate-spin text-zinc-400" size={24} />
                                    <span className="ml-3 text-zinc-400 text-sm">Authenticating...</span>
                                </div>
                            ) : (
                                <div className="flex justify-center">
                                    <GoogleLogin
                                        onSuccess={handleGoogleSuccess}
                                        onError={() => setError('Google Sign-In failed or was cancelled.')}
                                        theme="filled_black"
                                        shape="pill"
                                        size="large"
                                        text="continue_with"
                                    />
                                </div>
                            )}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};
