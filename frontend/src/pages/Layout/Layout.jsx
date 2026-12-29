import { NavLink, Outlet, useLocation } from 'react-router'
import Drawer from '@mui/material/Drawer'
import useMediaQuery from '@mui/material/useMediaQuery'
import SideMenu from './SideMenu'
import { useEffect, useRef, useState } from 'react'
import * as api from '../../api.jsx'
import { Button, Callout, Stack, Text } from '../../ui/ui'

export default function Layout() {
    const [designs, setDesigns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    // Messages that outlive the page that added them, such as an editor that closed with a
    // change it couldn't save. Each stays at the top of the page until it's closed.
    const [notices, setNotices] = useState([]);
    const lastNoticeId = useRef(0);

    // Under md the side menu opens as a drawer from the top bar's Menu button. Any link in it
    // closes it, even one to the page that's open: every navigation gets a new location key.
    // It also closes when the window widens to md (a phone turned sideways), where the side
    // menu shows again. Set while rendering, the way React suggests for state that follows a prop.
    const { key: locationKey } = useLocation();
    const wide = useMediaQuery("(min-width: 48rem)");  // Tailwind's md; MUI's md is 900px
    const [menuOpen, setMenuOpen] = useState(false);
    const [menuKey, setMenuKey] = useState(locationKey);
    if (locationKey !== menuKey) {
        setMenuKey(locationKey);
        setMenuOpen(false);
    }
    if (menuOpen && wide) setMenuOpen(false);

    // The same text again moves to the end with a new id, so it shows (and is announced) again.
    function addNotice(text) {
        const id = ++lastNoticeId.current;
        setNotices((prev) => [...prev.filter((n) => n.text !== text), { id, text }]);
    }

    useEffect(() => {
        const controller = new AbortController();

        api.designs(controller.signal)
            .then((list) => {
                // Merge rather than replace: a design created or saved while the list was
                // loading is already at the top, and this response may not include it.
                setDesigns((prev) => [...prev, ...list.filter((d) => !prev.some((p) => p.id === d.id))]);
                setLoading(false);
            })
            .catch((err) => {
                if (err.name === "AbortError") return;
                setError("Couldn't load your designs. Check your connection and reload");
                setLoading(false);
            });
        return () => controller.abort();
    }, []);

    const sideMenu = <SideMenu designs={designs} loading={loading} error={error}/>;

    return (
        <div className="flex min-h-dvh flex-col bg-canvas md:flex-row">
            {/* Phones: a top bar in place of the side menu. EditorLayout's height counts on its h-14.
                Not for paper: a printed page is the page's own words, with no menu beside them. */}
            <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between border-b border-line bg-page px-4 md:hidden print:hidden">
                <NavLink to="/" className="font-semibold text-ink no-underline">DIWH</NavLink>
                <Button variant="text" onClick={() => setMenuOpen(true)}>Menu</Button>
            </header>
            {/* A fixed width, so a long design name wraps and the backdrop stays there to tap. */}
            <Drawer
                open={menuOpen}
                onClose={() => setMenuOpen(false)}
                slotProps={{ paper: { "aria-label": "Menu", className: "w-72 max-w-[85vw]" } }}
            >
                {sideMenu}
            </Drawer>
            <div className="hidden md:block print:hidden">
                {sideMenu}
            </div>
            <main className="flex-1 min-w-0 p-4">
                {notices.length > 0 && (
                    <Stack gap="sm" className="mb-4">
                        {notices.map((notice) => (
                            <Callout key={notice.id} tone="danger" role="alert" className="flex items-start gap-3">
                                {/* min-w-0 and wrap-anywhere let a long design name wrap instead of pushing Close off screen. */}
                                <Text small className="min-w-0 flex-1 wrap-anywhere text-danger">{notice.text}</Text>
                                <Button
                                    variant="text"
                                    className="shrink-0"
                                    onClick={() => setNotices((prev) => prev.filter((n) => n.id !== notice.id))}
                                >
                                    Close
                                </Button>
                            </Callout>
                        ))}
                    </Stack>
                )}
                <Outlet context={{ designs, setDesigns, loading, error, addNotice }}/>
            </main>
        </div>
    )
}