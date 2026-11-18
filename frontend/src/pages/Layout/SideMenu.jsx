import { useState } from 'react'
import { Button, Callout, SectionLabel, Spinner, Stack, Text } from '../../ui/ui'
import { useAuth } from '../../auth/useAuth'
import { NavLink, useNavigate } from 'react-router'
import * as api from '../../api.jsx'

export default function SideMenu({ designs, setDesigns, loading, error }) {
    const { user, logout } = useAuth();
    const [logoutError, setLogoutError] = useState("");
    const [isCreating, setIsCreating] = useState(false);

    const navigate = useNavigate();
    const [createError, setCreateError] = useState("");

    async function handleLogout() {
        setLogoutError("");
        try {
            await logout();
        } catch {
            setLogoutError("Couldn't log out. Check your connection and try again.");
        }
    }

    async function handleNewDesign() {
        if (isCreating) return;
        setCreateError("");
        setIsCreating(true);
        try {
            const design = await api.createDesign({ name: "Untitled Design" });
            setDesigns((prev) => [design, ...prev]);
            navigate(`/designs/${design.id}`);
        } catch {
            setCreateError("Couldn't create a design. Check your connection and try again.");
        } finally {
            setIsCreating(false);
        }
    }

    return (
        <nav className="flex min-h-dvh items-center justify-center px-4 py-4 bg-page">
            <Stack gap="xl" className="w-full max-w-sm h-full">
                <Stack gap="lg" className="h-1/6 grid">
                    <span className="w-max mx-auto hover:cursor-pointer" onClick={() => navigate("/")}>
                        <Text variant="h4" className="w-max mx-auto">DIWH</Text>
                        <Text small muted>Do It With Help</Text>
                    </span>
                    <Button onClick={handleNewDesign}>
                        + New design
                    </Button>
                    {createError && (
                        <Callout tone="danger" role="alert">
                            <Text small className="text-danger">{createError}</Text>
                        </Callout>
                    )}
                </Stack>

                <Stack className="h-2/3">
                    <SectionLabel as="h2" className="text-muted font-bold">My designs</SectionLabel>
                    {loading && <Spinner />}
                    
                    {error && (
                    <Callout tone="danger" role="alert">
                        <Text small className="text-danger">{error}</Text>
                    </Callout>
                    )}
                    
                    {!loading && !error && designs.length === 0 && (
                        <Text small muted>No designs yet.</Text>
                    )}
                
                    <ul className="overflow-y-auto flex flex-col gap-1 w-full">
                        {designs.map((d) => (
                            <li 
                                key={d.id}
                            >
                                <NavLink
                                    to={`/designs/${d.id}`}
                                    className={({ isActive }) => isActive ? "text-accent font-semibold text-xs bg-accent/10 w-full flex p-2 rounded-sm" : "text-ink font-semibold text-xs w-full flex p-2 rounded-sm"}
                                >
                                    {d.name}
                                </NavLink>
                            </li>
                        ))}
                    </ul>
                </Stack>

                <Stack className="h-1/6 mt-auto grid">
                    <SectionLabel className="text-muted lowercase mr-auto">{ user.email }</SectionLabel>

                    {logoutError && (
                        <Callout tone="danger" role="alert">
                            <Text small className="text-danger">{logoutError}</Text>
                        </Callout>
                    )}

                    <Button
                        onClick={handleLogout}
                        fullWidth
                    >
                        Logout
                    </Button>
                </Stack>
            </Stack>
        </nav>
    )
}
