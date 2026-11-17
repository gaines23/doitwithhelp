import { Outlet } from 'react-router'
import SideMenu from './SideMenu'
import { useEffect, useState } from 'react'
import * as api from '../../api.jsx'

export default function Layout() {
    const [designs, setDesigns] = useState([] || null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();

        api.designs(controller.signal)
            .then((list) => {
                setDesigns(list);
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
            <SideMenu designs={designs} setDesigns={setDesigns} loading={loading} error={error}/>
            <main className="flex-1 min-w-0 p-6">
                <Outlet context={{ designs, setDesigns, loading, error }}/>
            </main>
        </div>
    )
}