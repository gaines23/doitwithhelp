import { useState } from 'react'
import { Input, Text } from '../../ui/ui';
import { toInches, toUnits } from '../../engine';

const SAVE_MESSAGES = {
    saving: "Saving…",
    saved: "Saved",
    error: "Couldn't save. Check your connection",
    conflict: "This design changed in another tab. Reload to see the latest",
};

// The editor panel. EditorLayout owns the design and passes it in, with:
//   onChange(event)              sets a top-level field from an input's name and value
//   updateIn(section, key, value) sets one key inside a JSON section such as zone
export default function Editor({ design, saveStatus, onChange, updateIn }) {
    return (
        <section aria-label="Editor panel" className="max-w-sm mx-auto p-6">
            <h1>Editor</h1>
            <Text small muted role="status">{SAVE_MESSAGES[saveStatus] ?? ""}</Text>
            <Input name="name" value={design.name ?? ""} onChange={onChange} />
            <Input
                name="description"
                label="Description"
                placeholder="e.g. Update bathroom closet for more storage"
                value={design.description ?? ""}
                onChange={onChange}
                slotProps={{ input: { maxLength: 256 } }}
            />

            <InchesInput dimension={design.zone.width} onChange={(width) => updateIn("zone", "width", width)} />
            <InchesInput dimension={design.zone.height} onChange={(height) => updateIn("zone", "height", height)} />
            <InchesInput dimension={design.zone.depth} onChange={(depth) => updateIn("zone", "depth", depth)} />

        </section>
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
