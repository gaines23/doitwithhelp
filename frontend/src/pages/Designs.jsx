import { useAuth } from '../auth/AuthProvider'
import { Button } from '../ui/ui';

export default function Designs() {
    const { user, logout } = useAuth();
    
    return (
        <main className="max-w-2xl mx-auto p-6">
            <h1>{ user.email }</h1>

            <Button
                onClick={logout}
                type="submit" 
                fullWidth
            >
                Logout
            </Button>
        </main>
    )
}