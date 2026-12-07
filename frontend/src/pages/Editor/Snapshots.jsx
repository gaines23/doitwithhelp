import { useEffect, useState } from 'react'
import * as api from '../../api'
import { Button, SectionLabel, Stack, Text } from '../../ui/ui';
import { timeAgo } from '../../time';

const COPIED = ["zone", "doors", "finish", "parts"];
const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

// Saved copies of this design: save one, list them newest first, and go back to one.
export default function Snapshots({ design, dispatch }) {
    const [list, setList] = useState([]);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        api.snapshots(design.id, controller.signal)
            .then(setList)
            .catch((err) => {
                if (err.name !== "AbortError") setError("Couldn't load your saved copies.");
            });
        return () => controller.abort();
    }, [design.id]);

    async function save() {
        setSaving(true);
        setError("");
        try {
            // What is on screen now, which autosave may not have sent yet.
            const copy = Object.fromEntries(COPIED.map((key) => [key, design[key]]));
            const saved = await api.createSnapshot(design.id, copy);
            setList((prev) => [saved, ...prev]);
        } catch {
            setError("Couldn't save a copy. Check your connection.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <section aria-label="Saved copies" className="max-w-sm mx-auto mt-4 p-6 bg-page rounded-md">
            <Stack gap="sm">
                <SectionLabel className="font-bold h-auto">Saved copies</SectionLabel>
                <Button onClick={save} disabled={saving}>Save a copy</Button>
                {error && <Text small role="alert">{error}</Text>}
                {list.length === 0 && !error && <Text small muted>No saved copies yet.</Text>}
                <ul>
                    {list.map((snapshot) => (
                        <li key={snapshot.id} className="flex items-center justify-between">
                            <Text small>{timeAgo(snapshot.created_on)}, {clock(snapshot.created_on)}</Text>
                            <Button variant="text" onClick={() => dispatch({ type: "restore", snapshot })}>Restore</Button>
                        </li>
                    ))}
                </ul>
            </Stack>
        </section>
    );
}