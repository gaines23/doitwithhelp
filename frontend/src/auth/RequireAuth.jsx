import { useAuth } from "./AuthProvider"
import { useLocation, Outlet, Navigate } from 'react-router'
import { Spinner } from "../ui/ui.jsx";

export const RequireAuth = () => {
    const { isAuthenticated, loading } = useAuth();
    const location = useLocation();

    if (loading) return <Spinner />;
    if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
    return <Outlet />
}