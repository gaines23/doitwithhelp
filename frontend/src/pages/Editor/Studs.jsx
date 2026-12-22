import { useState } from 'react';
import { Button, Card, Checkbox, SectionLabel, Segmented, Text } from '../../ui/ui';
import { STUD_SPACINGS, toUnits, validateZone, withGuessedStuds } from '../../engine';
import InchesInput from './InchesInput';

// The wall whose studs are marked here. Only the back wall takes studs for now.
const WALL = "back";

const SPACING_OPTIONS = STUD_SPACINGS.map((inches) => ({ value: inches, label: `${inches} in` }));

// "stud-5": one past the highest number a stud in this list has used, found or guessed, so
// a new stud never takes the id of a guess already in the list.
function nextId(studs) {
    const used = studs.map((s) => Number.parseInt(s.id.slice("stud-".length), 10) || 0);
    return `stud-${Math.max(0, ...used) + 1}`;
}

// The studs in the back wall: the wood posts inside it, which a screw into the wall has to
// reach. Stored in zone.studs as a list per wall. A stud the user found is "measured". One
// placed from the spacing is "estimated": a place to look, never a place to put a screw.
//   width  how long the wall is, in 1/32", or null while the space has no width.
export default function Studs({ studs: stored, width, updateIn, onCommit }) {
    const studs = stored?.[WALL] ?? [];
    // The place typed for a new stud, in 1/32", or null while that field is empty.
    const [adding, setAdding] = useState(null);
    // The spacing to guess with, in inches. It is not stored: the guesses are.
    const [spacing, setSpacing] = useState(STUD_SPACINGS[0]);

    // Stores the wall's list, unless the engine's shape check refuses it: a save can't fail on it.
    const store = (list, group) => {
        const next = { ...stored, [WALL]: list };
        if (validateZone({ studs: next }).length === 0) updateIn("zone", "studs", next, group);
    };
    // The list with one stud swapped for a changed copy of it.
    const swap = (next) => studs.map((s) => (s.id === next.id ? next : s));

    // A stud typed in is one the user found. The list is put in order from the left wall.
    // Runs on Enter, on the button, and when the field is left, like every other size field:
    // what is typed is stored. So the field never holds a place from an earlier visit.
    function add() {
        if (adding === null) return;
        const stud = { id: nextId(studs), x: adding, source: "measured" };
        store([...studs, stud].sort((a, b) => a.x - b.x));
        setAdding(null);
    }

    // Makes the guesses again from the found studs. The engine gives the list back as it
    // was when nothing changed, so a second press adds no undo step.
    const canGuess = width != null && studs.some((s) => s.source === "measured");
    function guess() {
        const next = withGuessedStuds(studs, width, toUnits(spacing));
        if (next !== studs) store(next);
    }

    return (
        <>
            <SectionLabel className="font-bold h-auto">Mark the studs in the back wall</SectionLabel>
            <Text muted small>
                Studs are the wood posts inside the wall. A screw that holds the parts to the wall has
                to go into one. Find a stud with a stud finder or a magnet, then type how far its
                middle is from the left wall.
            </Text>

            {studs.length === 0 && <Text small>No studs marked yet.</Text>}

            {studs.map((stud, i) => {
                const name = `Stud ${i + 1}`;
                const isFound = stud.source === "measured";
                return (
                    <Card key={stud.id} role="group" aria-label={name} className="flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                            <Text className="font-medium">{name}{isFound ? "" : ", a guess"}</Text>
                            <Button
                                variant="text"
                                size="small"
                                aria-label={`Remove ${name.toLowerCase()}`}
                                onClick={() => store(studs.filter((s) => s.id !== stud.id))}
                            >
                                Remove
                            </Button>
                        </div>
                        <InchesInput
                            label="From the left wall"
                            min={0}
                            required
                            hint={width != null && stud.x > width ? "This is past the end of the wall." : undefined}
                            dimension={{ value: stud.x }}
                            onChange={(typed) => store(swap({ ...stud, x: typed.value }), `zone.studs.${stud.id}.x`)}
                            onCommit={onCommit}
                        />
                        <Checkbox
                            label="I found a stud here"
                            checked={isFound}
                            onChange={(on) => store(swap({ ...stud, source: on ? "measured" : "estimated" }))}
                        />
                    </Card>
                );
            })}

            <div className="flex items-end gap-2">
                <InchesInput
                    label="New stud, from the left wall"
                    min={0}
                    dimension={{ value: adding }}
                    onChange={(typed) => setAdding(typed.value)}
                    onCommit={add}
                    onKeyDown={(e) => { if (e.key === "Enter") add(); }}
                />
                <Button variant="secondary" className="shrink-0" disabled={adding === null} onClick={add}>
                    Add stud
                </Button>
            </div>

            <Text muted small>
                Studs are often 16 in or 24 in apart. Once you have found one, the others can be
                guessed from it. A guess is a place to look, not a place to put a screw. When you
                find a stud there, tick its box. Guessing again replaces every stud that is not
                ticked.
            </Text>
            <Segmented label="Stud spacing" options={SPACING_OPTIONS} value={spacing} onChange={setSpacing} size="small" />
            <Button variant="secondary" disabled={!canGuess} onClick={guess}>Guess the other studs</Button>
            {width == null && <Text small>The others can be guessed once the space has a width.</Text>}
        </>
    );
}