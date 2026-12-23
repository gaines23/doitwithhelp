import { Button, Card, Checkbox, Dropdown, SectionLabel, Text } from '../../ui/ui';
import { OBSTACLE_KINDS, OBSTACLE_SIDES, toUnits, validateZone } from '../../engine';
import InchesInput from './InchesInput';
import { KIND_LABELS, obstacleTitle } from './obstacleNames';

const KIND_OPTIONS = OBSTACLE_KINDS.map((kind) => ({ value: kind, label: KIND_LABELS[kind] }));

// The numbers a new obstacle starts with, in inches, by kind. A kind with no row starts as
// "other". Each number is stored with the obstacle and shown in its fields, to type over.
const STARTS = {
    // 1 in from the side wall, so it starts clear of a panel that stands at that wall.
    other: { x0: 1, x1: 5, y0: 12, y1: 16, z0: 0, z1: 1 },   // TODO(verify): a guess, not a real size
};

// The three directions an obstacle is measured in. title names the picker, size the size
// field. pick is what each wall is called in the picker, and at is the label of the
// distance field when measuring from that wall. The walls themselves, and their order,
// come from the engine's OBSTACLE_SIDES.
const AXES = [
    {
        axis: "x", title: "Side to side, measured from", size: "Size side to side",
        pick: { left: "The left wall", right: "The right wall", both: "Wall to wall" },
        at: { left: "From the left wall", right: "From the right wall" },
    },
    {
        axis: "y", title: "Up and down, measured from", size: "Size up and down",
        pick: { floor: "The floor", ceiling: "The ceiling", both: "Floor to ceiling" },
        at: { floor: "From the floor", ceiling: "From the ceiling" },
    },
    {
        axis: "z", title: "Front to back, measured from", size: "Size front to back",
        pick: { back: "The back wall", front: "The front", both: "Back to front" },
        at: { back: "From the back wall", front: "From the front" },
    },
];
// The two tape numbers in each direction: [part, the smallest it can be].
const PARTS = [["at", 0], ["size", 1]];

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

// The wall an obstacle is measured from in one direction. The engine's first is the default.
const sideOf = (o, axis) => o.from?.[axis] ?? OBSTACLE_SIDES[axis][0];

// The obstacle measured from another wall in one direction. Its numbers stay as typed, so
// a measured one goes back to "entered" until it is ticked again.
function withSide(o, axis, side) {
    const source = o.source === "measured" ? "entered" : o.source;
    return { ...o, from: { ...o.from, [axis]: side }, source };
}

// "o3": one past the highest number an obstacle in this design has used.
function nextId(obstacles) {
    const used = obstacles.map((o) => Number.parseInt(o.id.slice(1), 10) || 0);
    return `o${Math.max(0, ...used) + 1}`;
}

// The things in the space that parts have to keep clear of, such as an outlet. Each one is
// stored complete in zone.obstacles: adding one stores its starting numbers at once.
export default function Obstacles({ obstacles: stored, updateIn, onCommit, onMeasure }) {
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
                Anything the parts have to keep clear of, such as an outlet. For each direction, pick
                the wall you measured from, then type how far it is from that wall and its size in that
                direction. Something on a wall is 0 from that wall.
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
                    {AXES.map(({ axis, title, size, pick, at }) => {
                        const side = sideOf(o, axis);
                        return (
                            <div key={axis} className="flex flex-col gap-2 mt-2">
                                <Dropdown
                                    label={title}
                                    value={side}
                                    options={OBSTACLE_SIDES[axis].map((value) => ({ value, label: pick[value] }))}
                                    onChange={(next) => store(swap(withSide(o, axis, next)))}
                                />
                                {side !== "both" && (
                                    <div className="grid grid-cols-2 gap-2">
                                        {PARTS.map(([part, min]) => (
                                            <InchesInput
                                                key={side + part}
                                                label={part === "at" ? at[side] : size}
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
                                )}
                            </div>
                        );
                    })}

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