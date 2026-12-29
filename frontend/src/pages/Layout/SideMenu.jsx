import { useState } from 'react'
import { Button, Callout, SectionLabel, Spinner, Stack, Text } from '../../ui/ui'
import { useAuth } from '../../auth/useAuth'
import { saveAll } from '../Editor/autosave'
import { whenTicksSaved } from '../useTicks'
import { NavLink, useNavigate } from 'react-router'

export default function SideMenu({ designs, loading, error }) {
    const { user, logout } = useAuth();
    const [logoutError, setLogoutError] = useState("");
    const [loggingOut, setLoggingOut] = useState(false);

    const navigate = useNavigate();

    async function handleLogout() {
        setLogoutError("");
        setLoggingOut(true);
        try {
            // Save a change still waiting in an open editor while the session exists: the
            // editor only closes after logout, and a save sent then would get a 403. The
            // same for the boxes ticked on a design's instructions that are still on their
            // way: they are waited for too, saved or not.
            const [saved] = await Promise.all([saveAll(), whenTicksSaved()]);
            if (!saved && !window.confirm("Your last change didn't save. Log out anyway?")) return;
            await logout();
        } catch {
            setLogoutError("Couldn't log out. Check your connection and try again.");
        } finally {
            setLoggingOut(false);
        }
    }

    // Pinned to the screen's height. If it stretched with the page, its h-1/6 and h-2/3 sections
    // would resize from page to page, and a long page would push Logout below the fold.
    return (
        <nav className="sticky top-0 flex h-dvh items-center justify-center px-4 py-4 bg-page">
            <Stack gap="xl" className="w-full max-w-sm h-full">
                <Stack gap="lg" className="h-1/6 grid">
                    <span className="w-max mx-auto hover:cursor-pointer" onClick={() => navigate("/")}>
                        <Text variant="h4" className="w-max mx-auto">DIWH</Text>
                        <Text small muted>Do It With Help</Text>
                    </span>
                    <Button onClick={() => navigate("/designs/new")}>
                        + New design
                    </Button>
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
                        disabled={loggingOut}
                        fullWidth
                    >
                        {loggingOut ? "Logging out…" : "Logout"}
                    </Button>
                </Stack>
            </Stack>
        </nav>
    )
}
