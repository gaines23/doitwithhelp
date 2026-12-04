import { useEffect, useState } from 'react'
import { Button, Input, SectionLabel, Stack, Text } from '../../ui/ui';
import { toInches, toUnits } from '../../engine';
import { SPACES } from '../../spaces';
import ClosetPanel from './Panels/ClosetPanel';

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
        <section aria-label="Editor panel" className="max-w-sm mx-auto p-6 bg-page rounded-md">
            <SectionLabel className="font-bold h-8">Design Details</SectionLabel>
            <Text small muted role="status">{SAVE_MESSAGES[saveStatus] ?? ""}</Text>
            
            <Stack className="h-max my-auto">
                <NameInput
                    name="name"
                    label="Name"
                    value={design.name ?? ""}
                    onChange={onChange}
                    slotProps={{ input: { maxLength: 200 } }}
                />
                <Input
                    name="description"
                    label="Description"
                    placeholder={space.descriptionPlaceholder}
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

                {space.label === "Closet" && <ClosetPanel design={design} onChange={onChange} updateIn={updateIn} />}
            </Stack>
        </section>
    )
}

// The design's name. The server won't save a blank name, and autosave sends the whole
// design, so while this field is empty (or only spaces) it shows an error and the design
// keeps its last name, the way InchesInput keeps the last valid length.
function NameInput({ value, onChange, ...rest }) {
    const [text, setText] = useState(value);
    const [error, setError] = useState("");
    const [shownValue, setShownValue] = useState(value);
    // The name from before this edit, which a blank field goes back to.
    const [before, setBefore] = useState(value);

    // As in InchesInput: show the stored name again when it changes from outside the field.
    if (value !== shownValue) {
        setShownValue(value);
        if (text !== value) {
            setText(value);
            setError("");
            setBefore(value);
        }
    }

    function handleChange(e) {
        const { name, value: typed } = e.target;
        setText(typed);
        if (typed.trim() === "") {
            setError("Enter a name");
            // Each keystroke is stored, so clearing the field a letter at a time has already
            // stored the first letter. Go back to the name from before this edit.
            if (value !== before) {
                setShownValue(before);
                onChange({ target: { name, value: before } });
            }
        } else {
            setError("");
            onChange(e);
        }
    }

    return <Input value={text} onChange={handleChange} onFocus={() => setBefore(value)} error={error} {...rest} />;
}

// How long typing has to stop before a size field says its text isn't a length. Until then a
// fraction typed a key at a time ("72 1" on the way to "72 1/2") doesn't flash an error,
// which on a phone moves the panel down and back up.
const SIZE_ERROR_DELAY_MS = 1000;

// Edits one zone dimension ({ value, source }, value in 1/32") as inches.
// Keeps its own text so partial input like "72." isn't overwritten while typing, and shows
// the stored value again when it changes from outside the field (an undo, a measured value).
// A text input, not type="number": Chrome's number input drops the space and slash in
// "72 1/2" (making it 7212), and reports text it can't read, like "7e", as empty.
function InchesInput({ dimension, onChange, ...rest }) {
    const value = dimension?.value ?? null;
    const [text, setText] = useState(inchesText(value));
    // Whether the field says its text isn't a length: from when typing stops or the field
    // loses focus, until the text is a length again.
    const [showError, setShowError] = useState(false);
    const [shownValue, setShownValue] = useState(value);
    // The size from before this edit ({ value, source }), which a typo goes back to.
    const [before, setBefore] = useState(dimension);

    // Set while rendering, the way React suggests for state that follows a prop. Typing here
    // changes the value too, but then the text already means that value, so it stays as typed.
    if (value !== shownValue) {
        setShownValue(value);
        if (parseInches(text) !== value) {
            setText(inchesText(value));
            setShowError(false);
            setBefore(dimension);
        }
    }

    const typedUnits = parseInches(text);
    const notALength = typedUnits !== null && !isLength(typedUnits);

    // text is here so each key starts the wait again: the error shows once typing stops.
    useEffect(() => {
        if (!notALength || showError) return;
        const timer = setTimeout(() => setShowError(true), SIZE_ERROR_DELAY_MS);
        return () => clearTimeout(timer);
    }, [text, notALength, showError]);

    function handleChange(e) {
        const raw = e.target.value;
        setText(raw);
        const units = parseInches(raw);
        if (units === null) {
            setShowError(false);
            onChange({ value: null, source: null });
        } else if (isLength(units)) {
            setShowError(false);
            onChange({ value: units, source: "entered" });
        } else {
            // Each valid keystroke is stored, so "7e" has already stored the 7. Keep the size
            // from before this edit until this one is fixed.
            const last = before?.value ?? null;
            if (value !== last) {
                setShownValue(last);
                onChange(before ?? { value: null, source: null });
            }
        }
    }

    return (
        <Input
            value={text}
            onChange={handleChange}
            onFocus={() => setBefore(dimension)}
            onBlur={() => setShowError(notALength)}
            // Short enough for one line under a size field from 360px wide up.
            error={showError && notALength ? "Enter a length" : ""}
            {...rest}
        />
    );
}

// Whether a size from parseInches can be stored: a whole number of 1/32" over 0.
function isLength(units) {
    return Number.isInteger(units) && units > 0;
}

// Typed inches to stored units (1/32"), to the nearest 1/32: "72", "72.5", or a fraction
// the way a tape measure reads, "72 1/2", "72-1/2" or "1/2". Returns null for an empty
// field and NaN for text that isn't a length.
function parseInches(text) {
    const s = text.trim();
    if (s === "") return null;
    const fraction = s.match(/^(?:(\d+)[\s-]+)?(\d+)\/(\d+)$/);
    if (fraction) {
        const [, whole = "0", top, bottom] = fraction;
        // A tape's fractions are under an inch. This also keeps "72 15/1", typed on the way
        // to "72 15/16", from being stored as 87 inches.
        if (Number(top) >= Number(bottom)) return NaN;
        return toUnits(Number(whole) + Number(top) / Number(bottom));
    }
    return /^(\d+\.?\d*|\.\d+)$/.test(s) ? toUnits(Number(s)) : NaN;
}

// The text a stored length shows as: inches, or "" when there is no length yet.
function inchesText(units) {
    return units != null ? String(toInches(units)) : "";
}
