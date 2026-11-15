import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider'
import { Button } from '../ui/ui';

export default function Designs() {
    const { user, logout } = useAuth();
    const [logoutError, setLogoutError] = useState("");

    async function handleLogout() {
        setLogoutError("");
        try {
            await logout();
        } catch {
            setLogoutError("Couldn't log out. Check your connection and try again.");
        }
    }
    
    return (
        <main className="max-w-2xl mx-auto p-6">
            <h1>{ user.email }</h1>

            <Button
                onClick={handleLogout}
                fullWidth
            >
                Logout
            </Button>
        </main>
    )
}