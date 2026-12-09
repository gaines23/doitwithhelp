import { useEffect, useState } from "react";
import { Input } from "../../ui/ui";
import { toInches, toUnits } from "../../engine";

// How long typing has to stop before a size field says its text isn't a length. Until then a
// fraction typed a key at a time ("72 1" on the way to "72 1/2") doesn't flash an error,
// which on a phone moves the panel down and back up.
const SIZE_ERROR_DELAY_MS = 1000;

// Edits one length ({ value, source }, value in 1/32") as inches: a zone dimension, or one
// field of a part.
//   min       the smallest value it stores, in 1/32". 1 for a size; 0 for a position, which
//             can sit against a wall.
//   required  an empty field is a mistake, not "no length yet". A part's fields are always
//             stored, so they are required; a zone dimension can be empty.
//   onCommit  runs when the field loses focus, so the caller can close its undo step.
// Keeps its own text so partial input like "72." isn't overwritten while typing, and shows
// the stored value again when it changes from outside the field (an undo, a measured value).
// A text input, not type="number": Chrome's number input drops the space and slash in
// "72 1/2" (making it 7212), and reports text it can't read, like "7e", as empty.
export default function InchesInput({ dimension, onChange, onCommit, min = 1, required = false, ...rest }) {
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

    // Whether what was typed can be stored: empty unless the field is required, or a whole
    // number of 1/32" that is at least min.
    const valid = (units) => (units === null ? !required : Number.isSafeInteger(units) && units >= min);

    const typedUnits = parseInches(text);
    const notALength = !valid(typedUnits);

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
        if (!valid(units)) {
            // Each valid keystroke is stored, so "7e" has already stored the 7. Keep the size
            // from before this edit until this one is fixed.
            const last = before?.value ?? null;
            if (value !== last) {
                setShownValue(last);
                onChange(before ?? { value: null, source: null });
            }
        } else if (units === null) {
            setShowError(false);
            onChange({ value: null, source: null });
        } else {
            setShowError(false);
            onChange({ value: units, source: "entered" });
        }
    }

    return (
        <Input
            value={text}
            onChange={handleChange}
            onFocus={() => setBefore(dimension)}
            onBlur={() => { setShowError(notALength); onCommit?.(); }}
            error={showError && notALength ? "Enter a length" : ""}
            {...rest}
        />
    );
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
