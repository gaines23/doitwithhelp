import { useState } from 'react'
import { Button, Input, SectionLabel, Stack, Text } from '../../ui/ui';
import { toInches, toUnits } from '../../engine';
import { SPACES } from '../../spaces';

const SAVE_MESSAGES = {
    saving: "Saving…",
    saved: "Saved",
    error: "Couldn't save. Check your connection",
    invalid: "Couldn't save this change. Reload to go back to the last saved version",
    conflict: "This design changed in another tab. Reload to see the latest",
};

// The editor panel. EditorLayout owns the design and passes it in, with:
//   onChange(event)              sets a top-level field from an input's name and value
//   updateIn(section, key, value) sets one key inside a JSON section such as zone
export default function Editor({ design, saveStatus, onChange, updateIn }) {
    const space = SPACES[design.space] ?? {};
    
    return (
        <section aria-label="Editor panel" className="max-w-sm mx-auto p-6">
            <SectionLabel className="font-bold h-8">Design Details</SectionLabel>
            <Text small muted role="status">{SAVE_MESSAGES[saveStatus] ?? ""}</Text>
            
            <Stack className="h-max my-auto">
                <Input
                    name="name"
                    label="Name"
                    value={design.name ?? ""}
                    onChange={onChange}
                    slotProps={{ input: { maxLength: 200 } }}
                />
                <Input
                    name="description"
                    label="Description"
                    placeholder="e.g. Update bathroom closet for more storage"
                    multiline
                    minRows={2}
                    className="h-auto"
                    value={design.description ?? ""}
                    onChange={onChange}
                    slotProps={{ input: { maxLength: 256, className: "px-0" } }}
                />
            </Stack>
            
            <Stack className="my-8">
                <SectionLabel className="font-bold h-auto">Space Size, in inches</SectionLabel>
                <div className="flex flex-row">
                    <InchesInput dimension={design.zone.width} onChange={(width) => updateIn("zone", "width", width)} label="Width" className="mr-1" />
                    <InchesInput dimension={design.zone.height} onChange={(height) => updateIn("zone", "height", height)} label="Height" className="mx-1" />
                    <InchesInput dimension={design.zone.depth} onChange={(depth) => updateIn("zone", "depth", depth)} label="Depth" className="ml-1" />
                </div>

                <div className="flex flex-row">
                    <Button className="h-max rounded-xl mx-1">Measured</Button>
                    <Button className="h-max rounded-xl mx-1">Estimated</Button>
                    <Button className="h-max rounded-xl mx-1">Entered</Button>
                </div>

                <Text muted small>
                    Width is wall to wall, height is floor to ceiling, depth is back wall to the door opening. Fractions work, to the nearest 1/32.
                </Text>

                <Stack>
                    <SectionLabel className="font-bold h-auto">Layout</SectionLabel>
                    
                
                </Stack>
            </Stack>
        </section>
    )
}

// Edits one zone dimension ({ value, source }, value in 1/32") as inches.
// Keeps its own text so partial input like "72." isn't overwritten while typing, and shows
// the stored value again when it changes from outside the field (an undo, a measured value).
function InchesInput({ dimension, onChange, ...rest }) {
    const value = dimension?.value ?? null;
    const [text, setText] = useState(inchesText(value));
    const [error, setError] = useState("");
    const [shownValue, setShownValue] = useState(value);

    // Set while rendering, the way React suggests for state that follows a prop. Typing here
    // changes the value too, but then the text already means that value, so it stays as typed.
    if (value !== shownValue) {
        setShownValue(value);
        const typed = text === "" ? null : toUnits(Number(text));
        if (typed !== value) {
            setText(inchesText(value));
            setError("");
        }
    }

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

// The text a stored length shows as: inches, or "" when there is no length yet.
function inchesText(units) {
    return units != null ? String(toInches(units)) : "";
}
