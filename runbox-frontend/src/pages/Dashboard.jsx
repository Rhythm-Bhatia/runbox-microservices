import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const Dashboard = () => {
    const navigate = useNavigate();

    useEffect(() => {
        const token = localStorage.getItem('token');
        if (!token) {
            navigate('/'); // Kick user out if no token
        }
    }, [navigate]);

    return (
        <div className="p-10 text-center text-white">
            <h1 className="text-4xl text-green-400 font-bold">Welcome to RunBox!</h1>
            <p className="mt-4">You are securely logged in.</p>
            <button
                onClick={() => {
                    localStorage.removeItem('token');
                    navigate('/');
                }}
                className="mt-6 bg-red-600 px-4 py-2 rounded font-bold hover:bg-red-700"
            >
                Logout
            </button>
        </div>
    );
};

export default Dashboard;