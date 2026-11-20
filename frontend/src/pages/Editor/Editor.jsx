import { useEffect, useState } from 'react'
import { useOutletContext, useParams } from 'react-router'
import * as api from '../../api'
import { Input, Spinner, Text } from '../../ui/ui';
import { useAutosave } from './autosave';
import { toInches, toUnits } from '../../engine';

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
            <Input
                name="description"
                label="Description"
                placeholder="e.g. Update bathroom closet for more storage"
                value={design.description ?? ""}
                onChange={handleChange}
                slotProps={{ input: { maxLength: 256 } }}
            />

            <InchesInput dimension={design.zone.width} onChange={(width) => updateIn("zone", "width", width)} />

        </main>
    )
}

// Edits one zone dimension ({ value, source }, value in 1/32") as inches.
// Keeps its own text so partial input like "72." isn't overwritten while typing.
function InchesInput({ dimension, onChange, ...rest }) {
    const [text, setText] = useState(dimension?.value != null ? String(toInches(dimension.value)) : "");
    const [error, setError] = useState("");

    function handleChange(e) {
        const raw = e.target.value;
        setText(raw);
        if (raw === "") {
            setError("");
            onChange({ value: null, source: null });
            return;
        }
        const units = toUnits(Number(raw));
        if (Number.isInteger(units) && units > 0) {
            setError("");
            onChange({ value: units, source: "entered" });
        } else {
            // Keep the last valid length until this one is fixed.
            setError("Enter a length greater than 0");
        }
    }

    return (
        <Input
            type="number"
            slotProps={{ input: { min: 0, step: "any" } }}
            value={text}
            onChange={handleChange}
            error={error}
            {...rest}
        />
    );
}
