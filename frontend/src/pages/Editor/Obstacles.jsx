import { Button, Card, Checkbox, Dropdown, SectionLabel, Text } from '../../ui/ui';
import { OBSTACLE_KINDS, toUnits, validateZone } from '../../engine';
import InchesInput from './InchesInput';
import { KIND_LABELS, obstacleTitle } from './obstacleNames';

const KIND_OPTIONS = OBSTACLE_KINDS.map((kind) => ({ value: kind, label: KIND_LABELS[kind] }));

// The numbers a new obstacle starts with, in inches, by kind. A kind with no row starts as
// "other". Each number is stored with the obstacle and shown in its fields, to type over.
const STARTS = {
    other: { x0: 0, x1: 4, y0: 12, y1: 16, z0: 0, z1: 1 },   // TODO(verify): a guess, not a real size
};

// The tape numbers of one obstacle. Each is along one axis: "at" is how far the obstacle
// starts from the wall, "size" is how big it is.
const TAPE_FIELDS = [
    { axis: "x", part: "at", label: "From the left wall", min: 0 },
    { axis: "y", part: "at", label: "Up from the floor", min: 0 },
    { axis: "x", part: "size", label: "Width", min: 1 },
    { axis: "y", part: "size", label: "Height", min: 1 },
    { axis: "z", part: "size", label: "Sticks out", min: 1 },
];

// One tape number of an obstacle, in stored units.
function tape(o, axis, part) {
    const near = o[`${axis}0`];
    return part === "at" ? near : o[`${axis}1`] - near;
}

// The obstacle with one tape number changed. Moving it keeps its size. Typing a number
// makes a starting guess "entered"; a measured obstacle stays measured.
function withTape(o, axis, part, units) {
    const [near, far] = [`${axis}0`, `${axis}1`];
    const at = part === "at" ? units : o[near];
    const size = part === "size" ? units : o[far] - o[near];
    const source = o.source === "measured" ? "measured" : "entered";
    return { ...o, [near]: at, [far]: at + size, source };
}

// "o3": one past the highest number an obstacle in this design has used.
function nextId(obstacles) {
    const used = obstacles.map((o) => Number.parseInt(o.id.slice(1), 10) || 0);
    return `o${Math.max(0, ...used) + 1}`;
}

// The things in the space that parts have to keep clear of, such as an outlet. Each one is
// stored complete in zone.obstacles: adding one stores its starting numbers at once.
export default function Obstacles({ obstacles: stored, updateIn, onCommit }) {
    const obstacles = stored ?? [];
    // Stores the list, unless the engine's shape check refuses it: a save can't fail on it.
    const store = (list, group) => {
        if (validateZone({ obstacles: list }).length === 0) updateIn("zone", "obstacles", list, group);
    };
    // The list with one obstacle swapped for a changed copy of it.
    const swap = (next) => obstacles.map((o) => (o.id === next.id ? next : o));

    function add(kind) {
        const start = STARTS[kind] ?? STARTS.other;
        const box = Object.fromEntries(Object.entries(start).map(([key, inches]) => [key, toUnits(inches)]));
        store([...obstacles, { id: nextId(obstacles), kind, source: "estimated", ...box }]);
    }

    return (
        <>
            <SectionLabel className="font-bold h-auto">Mark what is in the way</SectionLabel>
            <Text muted small>
                Anything on the back wall that the parts have to keep clear of, such as an outlet.
                Measure to its left edge and its bottom edge.
            </Text>
            {obstacles.map((o) => (
                <Card 
                    key={o.id} 
                    role="group"
                    aria-label={obstacleTitle(o, obstacles)}
                    className="flex flex-col gap-2"
                    onFocus={() => onMeasure?.(`obstacles.${o.id}`)}
                    onBlur={() => onMeasure?.(null)}
                >
                    <div className="flex items-center justify-between">
                        <Text className="font-medium">{obstacleTitle(o, obstacles)}</Text>
                        <Button variant="text" size="small" onClick={() => store(obstacles.filter((x) => x.id !== o.id))}>
                            Remove
                        </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        {TAPE_FIELDS.map(({ axis, part, label, min }) => (
                            <InchesInput
                                key={axis + part}
                                label={label}
                                min={min}
                                required
                                dimension={{ value: tape(o, axis, part) }}
                                onChange={(typed) => store(
                                    swap(withTape(o, axis, part, typed.value)),
                                    `zone.obstacles.${o.id}.${axis}.${part}`,
                                )}
                                onCommit={onCommit}
                            />
                        ))}
                    </div>
                    <Checkbox
                        label="Measured with a tape"
                        checked={o.source === "measured"}
                        onChange={(on) => store(swap({ ...o, source: on ? "measured" : "entered" }))}
                    />
                </Card>
            ))}
            
            {!stored && (
                <Button variant="secondary" onClick={() => store([])}>Nothing is in the way</Button>
            )}
            {stored?.length === 0 && <Text small>Nothing is in the way.</Text>}

            <Dropdown
                label="Add something in the way"
                placeholder="Choose what it is"
                value=""
                options={KIND_OPTIONS}
                onChange={add}
            />
        </>
    );
}