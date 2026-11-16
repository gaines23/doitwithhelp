import { useState } from 'react'
import { Button, Callout, H2, H3, H4, SectionLabel, Stack, Text } from '../../ui/ui'
import { useAuth } from '../../auth/AuthProvider'
import { NavLink } from 'react-router'

export default function SideMenu({ designs, setDesigns, loading, error }) {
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
        <nav className="flex min-h-dvh items-center justify-center px-4 py-4 bg-[#f5f5f5]">
            <Stack gap="xl" className="w-full max-w-sm h-full">
                <Stack gap="lg" className="h-1/6 grid">
                    <span className="flex items-baseline gap-1 w-max mx-auto">
                        <Text variant="h4" className="w-max mx-auto">DIWH</Text>
                        <Text small muted>Do It With Help</Text>
                    </span>
                    <Button>
                        + New design
                    </Button>
                </Stack>               
                
                <Stack className="h-2/3">
                    <SectionLabel as="h2" className="text-muted font-bold">My designs</SectionLabel>
                    {loading && <Text small muted>Loading…</Text>}
                    
                    {error && (
                    <Callout tone="danger" role="alert">
                        <Text small className="text-danger">{error}</Text>
                    </Callout>
                    )}
                    
                    {!loading && !error && designs.length === 0 && (
                        <Text small muted>No designs yet.</Text>
                    )}
                
                    <ul>
                        {designs.map((d) => (
                            <li key={d.id}>
                                <NavLink
                                    to={`/designs/${d.id}`}
                                    className={({ isActive }) => isActive ? "text-accent font-medium" : "text-ink"}
                                >
                                    {d.name}
                                </NavLink>
                            </li>
                        ))}
                    </ul>
                </Stack>

                <Stack className="h-1/6">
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
