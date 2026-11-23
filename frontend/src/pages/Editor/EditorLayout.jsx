import { useEffect, useState } from 'react'
import { useOutletContext, useParams } from 'react-router'
import * as api from '../../api'
import { Spinner } from '../../ui/ui';
import { useAutosave } from './autosave';
import Editor from './Editor';

// The editor page. Loads one design, autosaves it, and shares it between the
// editor panel and the design view, so both always read the same design.
export default function EditorLayout() {
    const { id } = useParams();
    const [design, setDesign] = useState(null);
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const { setDesigns } = useOutletContext();

    // Keep Layout's list in step with the server: swap in the saved copy and move it to
    // the top, matching the list endpoint's newest-first (-updated_on) order.
    const saveStatus = useAutosave(design, (saved) => {
        setDesigns((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
    });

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

    // update singular values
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
        // Fills the viewport minus Layout's p-4 (1rem top and bottom), so the design
        // view has a fixed height for the 3D canvas and the panel scrolls on its own.
        <div className="flex h-[calc(100dvh-2rem)] bg-canvas">
            {/* Design view: the 3D scene mounts here and reads the same design. */}
            <section aria-label="Design view" className="flex-1 min-w-0" />

            <div className="w-full max-w-sm shrink-0 overflow-y-auto">
                <Editor
                    design={design}
                    saveStatus={saveStatus}
                    onChange={handleChange}
                    updateIn={updateIn}
                />
            </div>
        </div>
    )
}
