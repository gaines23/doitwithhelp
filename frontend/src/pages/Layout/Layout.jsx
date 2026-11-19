import { Outlet } from 'react-router'
import SideMenu from './SideMenu'
import { useEffect, useState } from 'react'
import * as api from '../../api.jsx'

export default function Layout() {
    const [designs, setDesigns] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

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

    return (
        <div className="flex min-h-dvh bg-canvas">
            <SideMenu designs={designs} loading={loading} error={error}/>
            <main className="flex-1 min-w-0 p-4">
                <Outlet context={{ designs, setDesigns, loading, error }}/>
            </main>
        </div>
    )
}