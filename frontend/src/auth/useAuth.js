import { createContext, useContext } from 'react';

// Lives apart from AuthProvider.jsx so that file exports only a component and keeps fast refresh.
export const AuthContext = createContext(null);

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
