import { createContext, useContext, useEffect, useState } from 'react';
import * as api from '../api.jsx';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [signupEnabled, setSignupEnabled] = useState(false);

    useEffect(() => {
        const controller = new AbortController();

        api.getMe(controller.signal)
            .then((data) => {
                setUser(data.user);
                setSignupEnabled(data.signup_enabled);
                setLoading(false);
            })
            .catch((err) => {
                if (err.name === 'AbortError') return;
                setLoading(false);
                setUser(null);
            });
        return () => controller.abort();
    }, []);

    const login = async (creds) => {
        const user = await api.login(creds);
        setUser(user);
    };

    const signup = async (creds) => {
        const user = await api.signup(creds);
        setUser(user);
    };

    const logout = async () => {
        try {
            await api.logout();
        } catch (err) {
            if (err.status !== 403) throw err;   // 403: session already expired, so we're logged out anyway
        }
        setUser(null);
    };

    const value = {
        user,
        isAuthenticated: user !== null,
        loading,
        signupEnabled,
        login,
        signup,
        logout
    };

    return <AuthContext value={value}>{children}</AuthContext>;
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};