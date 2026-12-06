import { useEffect, useState } from 'react'
import { Button, Checkbox, Dropdown, SectionLabel, Segmented, Stack, Text } from '../../../ui/ui'
import { SPACES } from '../../../spaces'
import { DOOR_OPTIONS, FINISHES } from '../../../ui/options';
import { BALANCED_DEFAULTS, balanced, hanging, shelving } from '../../../engine';

const LAYOUTS = {balanced, hanging, shelving};
const NARROWEST = {balanced: 34, hanging: 17, shelving: 29};

// What to say when a layout does not fit, for each reason its template gives.
function whyNot(reason, layout, label) {
    return {
        "zone-incomplete": "Enter the width, height and depth first.",
        "too-narrow": `This space is too narrow for the ${label} layout. It needs about ${NARROWEST[layout]} in.`,
        "too-low": `This space is too low for the ${label} layout. It needs ${BALANCED_DEFAULTS.minHeight} in.`,
        "too-shallow": `This space is too shallow for the ${label} layout. Hanging clothes need ${BALANCED_DEFAULTS.minDepth} in.`,
    }[reason];
}

export default function ClosetPanel({ design, onChange, updateIn, dispatch }) {
    const [layout, setLayout] = useState("balanced");
    const [drawers, setDrawers] = useState(true);
    const [finish, setFinish] = useState("birch");
    const [busy, setBusy] = useState(false);
    const [reason, setReason] = useState(null);

    const make = LAYOUTS[layout];
    const label = SPACES.closet.layouts.find((x) => x.value === layout).label;

    // Says so as soon as the size is too small for the layout, without waiting for the button.
    // The zone is a new object after every size edit, so this runs once per edit.
    useEffect(() => {
        let current = true;
        const check = make ? make(design.zone) : Promise.resolve({reason: null});
        check.then((result) => {
            if (current) setReason(result.reason === "zone-incomplete" ? null : result.reason);
        });
        return () => {current = false};
    }, [design.zone, make]);

    async function applyLayout() {
        setBusy(true);
        const result = await make(design.zone, {drawers});
        setBusy(false);
        setReason(result.reason);
        if (!result.reason) onChange({target: {name: "parts", value: result.parts}});
    }

    // Replaces the design's parts with the Balanced layout for its current size.
    async function applyBalanced() {
        setBusy(true);
        const result = await balanced(design.zone, { drawers });
        setBusy(false);
        setReason(result.reason);
        if (!result.reason) onChange({ target: { name: "parts", value: result.parts } });
    }

    const balance = "Double hanging on the left, a shelf tower in the middle, and full-length hanging on the right.";
    const hanging = "Two bays of rods: double hanging on the left and full-length on the right. Very little folding storage.";
    const shelving = "Two shelf towers for folded items and shoes, with one short full-length rod on the left.";

    return (
        <Stack>
            <SectionLabel className="font-bold h-auto">Layout</SectionLabel>
            <Segmented
                label="Layout"
                fullWidth
                options={SPACES.closet.layouts}
                value={layout}
                onChange={setLayout}
            />
            <Text small muted>
                {
                    layout === "balanced" ? balance
                    : layout === "hanging" ? hanging
                    : shelving
                }
            </Text>

            {layout !== "hanging" &&
                <Checkbox 
                    label="Drawers"
                    hint="A toe kick and three drawers at the bottom. Off: shelves instead."
                    checked={drawers}
                    onChange={setDrawers}
                />
            }

            <Button onClick={applyLayout} disabled={busy || !make}>Use {label} Layout</Button>
            {reason && <Text small role="alert">{whyNot(reason, layout, label)}</Text>}
            <div className="flex">
                <Button variant="secondary" className="w-1/2 mx-1" onClick={() => dispatch({type: "flip"})}>Flip</Button>
                <Button variant="secondary" className="w-1/2 mx-1">Start over</Button>
            </div>
            <Text muted small>
                Rod heights, shelf spacing, and clearances are starting values and are not verified yet.
            </Text>
            
            <SectionLabel className="font-bold h-auto">Doors</SectionLabel>
            <Dropdown 
                label="Current Doors"
                placeholder="Choose a door"
                value={design.doors?.current ?? ""}
                onChange={(value) => updateIn("doors", "current", value)}
                options={DOOR_OPTIONS}
            />
            <Dropdown 
                label="Planned Doors"
                placeholder="No change"
                value={design.doors?.planned ?? ""}
                onChange={(value) => updateIn("doors", "planned", value)}
                options={[{ value: "", label: "No change" }, ...DOOR_OPTIONS]}
            />
            <Text muted small>Drawer boxes stay birch with either finish</Text>

            <SectionLabel className="font-bold h-auto">Finish</SectionLabel>
            <Segmented 
                label="Finish"
                fullWidth
                value={finish}
                onChange={setFinish}
                options={FINISHES.map((x) => ({
                    value: x.value,
                    label: (
                        <span className="flex items-center gap-2">
                            <span 
                                aria-hidden="true"
                                className="size-3 rounded-xs border border-line-strong"
                                style={{ background: x.swatch }}
                            />
                            {x.label}
                        </span>
                    )
                }))}
            />

            <Button>Layout settings</Button>
        </Stack>
    )
}
