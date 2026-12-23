import { useEffect, useState } from 'react'
import { Button, Checkbox, ConfirmDialog, Dropdown, SectionLabel, Segmented, Stack, Text } from '../../../ui/ui'
import { SPACES } from '../../../spaces'
import { DOOR_OPTIONS, FINISHES, ROD_MATERIALS } from '../../../ui/options';
import { BALANCED_DEFAULTS, balanced, hanging, lengthText, shelving, toUnits } from '../../../engine';

const LAYOUTS = {balanced, hanging, shelving};
const NARROWEST = {balanced: 37, hanging: 18.25, shelving: 29};

// What to say when a layout does not fit, for each reason its template gives.
function whyNot(reason, layout, label) {
    return {
        "zone-incomplete": "Enter the width, height and depth first.",
        "too-narrow": `This space is too narrow for the ${label} layout. It needs about ${lengthText(toUnits(NARROWEST[layout]))}.`,
        "too-low": `This space is too low for the ${label} layout. It needs ${lengthText(toUnits(BALANCED_DEFAULTS.minHeight))}.`,
        "too-shallow": `This space is too shallow for the ${label} layout. Hanging clothes need ${lengthText(toUnits(BALANCED_DEFAULTS.minDepth))}.`,
    }[reason];
}

export default function ClosetPanel({ design, onChange, updateIn, dispatch }) {
    const [layout, setLayout] = useState("balanced");
    const [drawers, setDrawers] = useState(true);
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

    const [asking, setAsking] = useState({open: false, title: "", parts: []});

    async function isEdited() {
        if (design.parts.length === 0) return false;
        const now = JSON.stringify(design.parts);
        for (const layoutFn of Object.values(LAYOUTS)) {
            for (const withDrawers of [true, false]) {
                const fresh = await layoutFn(design.zone, {drawers: withDrawers});
                if (JSON.stringify(fresh.parts) === now) return false;
            }
        }
        return true;
    }

    // Puts new parts in the design as one undo step, with nothing selected.
    function replaceParts(parts) {
        if (JSON.stringify(parts) === JSON.stringify(design.parts)) return;   // nothing would change
        onChange({target: {name: "parts", value: parts}});
        dispatch({type: "select", selection: null});
    }

    // Builds a layout for the current size and puts it in the design. Asks first when that
    // would replace parts the user added or changed.
    async function build(layoutFn, options, title) {
        setBusy(true);
        const result = await layoutFn(design.zone, options);
        const edited = !result.reason && await isEdited();
        setBusy(false);
        setReason(result.reason);
        if (result.reason) return;
        if (edited) setAsking({open: true, title, parts: result.parts});
        else replaceParts(result.parts);
    }

    const applyLayout = () => build(make, {drawers}, `Use the ${label} layout?`);

    function startOver() {
        setLayout("balanced");
        setDrawers(true);
        build(balanced,  {drawers: true}, "Start over?");
    }

    const closeAsking = () => setAsking((was) => ({...was, open: false}));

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
                <Button variant="secondary" className="w-1/2 mx-1" onClick={startOver} disabled={busy}>Start over</Button>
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
                value={design.finish?.color ?? "birch"}
                onChange={(color) => updateIn("finish", "color", color)}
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

            {/* One choice for every rod in the design, stored beside the board colour. */}
            <Segmented
                label="Rods"
                fullWidth
                value={design.finish?.rod || "metal"}
                onChange={(rod) => updateIn("finish", "rod", rod)}
                options={ROD_MATERIALS.map((x) => ({
                    value: x.value,
                    label: (
                        <span className="flex items-center gap-2">
                            <span
                                aria-hidden="true"
                                className="size-3 rounded-xs border border-line-strong"
                                style={{ background: x.swatch }}
                            />
                            {x.label} rods
                        </span>
                    )
                }))}
            />

            <Button>Layout settings</Button>

            <ConfirmDialog
                open={asking.open}
                title={asking.title}
                confirmLabel="Replace"
                onConfirm={() => { replaceParts(asking.parts); closeAsking(); }}
                onCancel={closeAsking}
            >
                <Text>This replaces every part in the design, including the ones you added or changed. Undo brings them back.</Text>
            </ConfirmDialog>
        </Stack>
    )
}
