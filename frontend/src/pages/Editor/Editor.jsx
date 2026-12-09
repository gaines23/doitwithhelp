import { useState } from 'react'
import { Input, SectionLabel, Segmented, Stack, Text } from '../../ui/ui';
import { SPACES } from '../../spaces';
import ClosetPanel from './Panels/ClosetPanel';
import InchesInput from './InchesInput';
import UndoRedo from './UndoRedo';
import { ZONE_DIMENSIONS, unmeasured } from '../../engine';
import Readings from './Readings';
import TapeFields from './TapeFields';
import Obstacles from './Obstacles';
import { obstacleInWords } from './obstacleNames';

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

const TAPE_GROUPS = [
    {
        name: "opening",
        title: "Measure the door opening",
        hint: "Width and height are inside the door frame. A return wall is measured on the inside, from the side wall to the edge of the opening. Enter 0 if there is none.",
        fields: [
            { key: "left", label: "Left return wall", min: 0 },
            { key: "right", label: "Right return wall", min: 0 },
            { key: "width", label: "Opening width", min: 1 },
            { key: "height", label: "Opening height", min: 1 },
        ],
    },
    {
        name: "baseboard",
        title: "Measure the baseboard",
        hint: "The trim along the bottom of the walls inside the space. Height is up from the floor, thickness is out from the wall. Enter 0 for both if there is none.",
        fields: [
            { key: "height", label: "Baseboard height", min: 0 },
            { key: "thickness", label: "Baseboard thickness", min: 0 },
        ],
    },
];

// What a path from unmeasured() is called in the "Still to measure" line.
function pathLabel(path, obstacles = []) {
    if (path === "obstacles") return "what is in the way";
    const obstacle = obstacles.find((o) => path === `obstacles.${o.id}`);
    return obstacle ? obstacleInWords(obstacle, obstacles) : path.replace(".", " ");
}

export default function Editor({ design, saveStatus, onChange, updateIn, dispatch, canUndo, canRedo, onMeasure }) {
    const space = SPACES[design.space] ?? {};
    // Closes the undo step a size field opened, when the field loses focus.
    const commit = () => dispatch({ type: "commit" });

    const [sizeView, setSizeView] = useState(() =>
        ZONE_DIMENSIONS.some((dim) => design.zone[dim]?.readings) ? "measured" : "estimated");

    const groups = TAPE_GROUPS.filter((group) => group.name !== "opening" || space.label === "Closet");
    const paths = groups.flatMap((group) => group.fields.map((field) => `${group.name}.${field.key}`));
    const toMeasure = unmeasured(design.zone, [...ZONE_DIMENSIONS, ...paths, "obstacles"]);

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

                        <Obstacles obstacles={design.zone.obstacles} updateIn={updateIn} onCommit={commit} onMeasure={onMeasure} />

                        {groups.map((group) => (
                            <TapeFields key={group.name} {...group} value={design.zone[group.name]} updateIn={updateIn} onCommit={commit} />
                        ))}

                        <Text small role="status">
                            {toMeasure.length === 0
                                ? "Everything is measured."
                                : `Still to measure: ${toMeasure.map((path) => pathLabel(path, design.zone.obstacles)).join(", ")}`}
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