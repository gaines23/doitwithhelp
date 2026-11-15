import { Spinner } from "../ui/ui";
import { useAuth } from "./AuthProvider"
import { useLocation, Outlet, Navigate } from 'react-router'

export const GuestOnly = () => {
    const { loading, isAuthenticated } = useAuth();
    const location = useLocation();

    if (loading) return <Spinner />;
    if (isAuthenticated) return <Navigate to={location.state?.from?.pathname ?? "/"} replace />;
    return <Outlet />;
}