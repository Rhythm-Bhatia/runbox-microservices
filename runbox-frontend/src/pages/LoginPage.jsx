import React from 'react';
import { GoogleLogin } from '@react-oauth/google';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const LoginPage = () => {
    const navigate = useNavigate();

    const handleSuccess = async (credentialResponse) => {
        try {
            console.log("Google response:", credentialResponse);
            // 1. Send Google Token to Backend
            const res = await axios.post('http://localhost:8080/auth/google', {
                token: credentialResponse.credential
            });

            // 2. Save the RunBox Token
            localStorage.setItem('token', res.data.token);

            // 3. Go to Dashboard
            navigate('/dashboard');

        } catch (error) {
            console.error("Login Failed:", error);
            alert("Login failed! Check console.");
        }
    };

    return (
        <div className="flex h-screen items-center justify-center bg-gray-900 text-white">
            <div className="text-center bg-gray-800 p-10 rounded-lg shadow-lg">
                <h1 className="text-3xl font-bold text-blue-500 mb-4">RunBox Login</h1>
                <p className="mb-6 text-gray-400">Sign in to start coding.</p>
                <div className="flex justify-center">
                    <GoogleLogin
                        onSuccess={handleSuccess}
                        onError={() => console.log('Login Failed')}
                        theme="filled_black"
                        shape="pill"
                    />
                </div>
            </div>
        </div>
    );
};

export default LoginPage;