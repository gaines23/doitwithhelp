import { useState } from 'react'
import { Input, SectionLabel, Segmented, Stack, Text } from '../../ui/ui';
import { SPACES } from '../../spaces';
import ClosetPanel from './Panels/ClosetPanel';
import InchesInput from './InchesInput';
import UndoRedo from './UndoRedo';
import { ZONE_DIMENSIONS, unmeasured } from '../../engine';
import Readings from './Readings';
import Opening from './Opening';

const SAVE_MESSAGES = {
    saving: "Saving…",
    saved: "Saved",
    error: "Couldn't save. Check your connection",
    invalid: "Couldn't save this change. Reload to go back to the last saved version",
    conflict: "This design changed in another tab. Reload to see the latest",
};

const SIZE_VIEWS = [
    { value: "estimated", label: "Estimated" },
    { value: "measured", label: "Measured" },
];

const OPENING = ["opening.left", "opening.right", "opening.width", "opening.height"];

export default function Editor({ design, saveStatus, onChange, updateIn, dispatch, canUndo, canRedo, onMeasure }) {
    const space = SPACES[design.space] ?? {};
    // Closes the undo step a size field opened, when the field loses focus.
    const commit = () => dispatch({ type: "commit" });

    const [sizeView, setSizeView] = useState(() =>
        ZONE_DIMENSIONS.some((dim) => design.zone[dim]?.readings) ? "measured" : "estimated");

    const hasOpening = space.label === "Closet";
    const toMeasure = unmeasured(design.zone, hasOpening ? [...ZONE_DIMENSIONS, ...OPENING] : ZONE_DIMENSIONS);

    return (
        <section aria-label="Editor panel" className="max-w-sm mx-auto p-6 bg-page rounded-md">
            <div className="flex">
                <SectionLabel className="font-bold my-auto h-max">Design Details</SectionLabel>
                <UndoRedo canUndo={canUndo} canRedo={canRedo} dispatch={dispatch} />
            </div>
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
                    <Segmented label="Size fields" options={SIZE_VIEWS} value={sizeView} onChange={setSizeView} fullWidth size="small" />
                </div>

                <Text muted small>
                    Width is wall to wall, height is floor to ceiling, depth is back wall to the door opening. Fractions work, to the nearest 1/32.
                </Text>

                {sizeView === "estimated" && 
                    <div className="flex flex-row">
                        <InchesInput dimension={design.zone.width} onChange={(width) => updateIn("zone", "width", width, "zone.width")} onCommit={commit} label="Width" className="mr-1" />
                        <InchesInput dimension={design.zone.height} onChange={(height) => updateIn("zone", "height", height, "zone.height")} onCommit={commit} label="Height" className="mx-1" />
                        <InchesInput dimension={design.zone.depth} onChange={(depth) => updateIn("zone", "depth", depth, "zone.depth")} onCommit={commit} label="Depth" className="ml-1" />
                    </div>
                }
                
                {sizeView === "measured" && (
                    <>
                        {ZONE_DIMENSIONS.map((dim) => (
                            <Readings 
                                key={dim}
                                dim={dim}
                                dimension={design.zone[dim]}
                                updateIn={updateIn}
                                onCommit={commit}
                                onMeasure={onMeasure}
                            />
                        ))}
                        {hasOpening && <Opening opening={design.zone.opening} updateIn={updateIn} onCommit={commit} />}
                        <Text small role="status">
                            {toMeasure.length === 0
                                ? "Everything is measured."
                                : `Still to measure: ${toMeasure.map((path) => path.replace(".", " ")).join(", ")}`}
                        </Text>
                    </>
                )}

                {space.label === "Closet" && 
                    <ClosetPanel design={design} onChange={onChange} updateIn={updateIn} dispatch={dispatch}/>
                }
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