import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import Studio from './pages/Studio';
import HistoryPage from './pages/History';
import Vault from './pages/Vault';
import Datasets from './pages/Datasets';
import BacktestResults from './pages/BacktestResults';
import useStore from './store';

function App() {
    const { token, refreshToken, refreshSession } = useStore();

    // On mount: if we have a refreshToken but no/expired access token, refresh silently
    useEffect(() => {
        if (refreshToken && !token) {
            refreshSession();
        }
    }, []);

    // Set up periodic refresh every 55 minutes (access token lasts 1 hour)
    useEffect(() => {
        if (!refreshToken) return;

        const REFRESH_INTERVAL = 55 * 60 * 1000; // 55 minutes
        const interval = setInterval(() => {
            refreshSession();
        }, REFRESH_INTERVAL);

        return () => clearInterval(interval);
    }, [refreshToken, refreshSession]);

    return (
        <Router>
            <Routes>
                <Route element={<Layout />}>
                    <Route path="/" element={<Studio />} />
                    <Route path="/history" element={<HistoryPage />} />
                    <Route path="/vault" element={<Vault />} />
                    <Route path="/datasets" element={<Datasets />} />
                    <Route path="/backtest/:id" element={<BacktestResults />} />
                </Route>
            </Routes>
        </Router>
    );
}

export default App;