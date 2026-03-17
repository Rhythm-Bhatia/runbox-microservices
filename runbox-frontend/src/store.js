import { create } from 'zustand';
import axios from 'axios';

const API_BASE = 'http://localhost:8080';

const useStore = create((set, get) => ({
    // --- Job Execution State ---
    jobStatus: 'IDLE', // 'IDLE' | 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED'
    terminalOutput: [],
    
    // --- Auth State ---
    token: localStorage.getItem('runbox_token') || null,
    refreshToken: localStorage.getItem('runbox_refreshToken') || null,
    user: (() => {
        try {
            const saved = localStorage.getItem('runbox_user');
            return saved ? JSON.parse(saved) : null;
        } catch { return null; }
    })(),

    // --- Auth Actions ---
    login: (token, refreshToken, user) => {
        localStorage.setItem('runbox_token', token);
        localStorage.setItem('runbox_refreshToken', refreshToken);
        localStorage.setItem('runbox_user', JSON.stringify(user));
        set({ token, refreshToken, user });
    },

    logout: () => {
        localStorage.removeItem('runbox_token');
        localStorage.removeItem('runbox_refreshToken');
        localStorage.removeItem('runbox_user');
        // Also clean up legacy keys
        localStorage.removeItem('token');
        localStorage.removeItem('runbox_token');
        set({ token: null, refreshToken: null, user: null });
    },

    /**
     * Silently refresh the access token using the stored refresh token.
     * Returns true if refresh succeeded, false otherwise.
     */
    refreshSession: async () => {
        const { refreshToken } = get();
        if (!refreshToken) return false;

        try {
            const res = await axios.post(`${API_BASE}/auth/refresh`, { refreshToken });
            const newToken = res.data.token;
            localStorage.setItem('runbox_token', newToken);
            set({ token: newToken });
            return true;
        } catch (err) {
            console.warn('Session refresh failed:', err.message);
            // Refresh token is invalid/expired — force full logout
            get().logout();
            return false;
        }
    },

    // --- Job Actions ---
    setJobStatus: (status) => set({ jobStatus: status }),

    addLog: (message) =>
        set((state) => ({
            terminalOutput: [...state.terminalOutput, message],
        })),

    clearLogs: () => set({ terminalOutput: [], jobStatus: 'IDLE' }),
}));

export default useStore;
