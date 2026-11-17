import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import * as api from '../api'
import { Input, Spinner, Text } from '../ui/ui';
import { useAutosave } from '../editor/autosave';

const SAVE_MESSAGES = {
    saving: "Saving…",
    saved: "Saved",
    error: "Couldn't save. Check your connection",
    conflict: "This design changed in another tab. Reload to see the latest",
};

export default function Editor() {
    const { id } = useParams();
    const [design, setDesign] = useState(null);
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const saveStatus = useAutosave(design);

    useEffect(() => {
        const controller = new AbortController();
        api.getDesign(id, controller.signal)
            .then((list) => {
                setDesign(list || null);
                setIsLoading(false);
            })
            .catch((err) => {
                if (err.name === "AbortError") return;
                setError("Couldn't load your designs. Check your connection and reload");
            });
        return () => controller.abort();
    }, [id]);

    // update singular valuesx  
    function handleChange(e) {
        const { name, value } = e.target;
        setDesign((prev) => ({ ...prev, [name]: value }));
    }

    // update nested JSON values
    function updateIn(section, key, value) {
        setDesign((prev) => ({ ...prev, [section]: { ...prev[section], [key]: value } }));
    }

    if (error) return <p>{error}</p>;
    if (!design || isLoading) return <Spinner />;

    return (
        <main className="max-w-2xl mx-auto p-6">
            <h1>Editor</h1>
            <Text small muted role="status">{SAVE_MESSAGES[saveStatus] ?? ""}</Text>
            <Input name="name" value={design.name ?? ""} onChange={handleChange} />

            <Input type="number" value={design.zone.width ?? ""} onChange={(e) => updateIn("zone", "width", Number(e.target.value))} />

        </main>
    )
}
