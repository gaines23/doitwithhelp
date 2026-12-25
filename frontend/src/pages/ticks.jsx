// The boxes a builder has ticked on the instructions of one design. A tick is kept by its
// key: the id of the board of the step, where that board is, and the words of the line the
// box is beside. So a tick stays with its line when steps are added or change their order.
// A board that is moved, and another board that is given the id of one that is gone, have
// new boxes on every line, none of them ticked: what was done to the old one is not done
// to this one.

// Where the ticks of a design are remembered in this browser. The id is the number in the
// address, so "07" and "7" are one design, as they are to the server.
const storeKey = (designId) => `diwh-instructions-ticks-${Number(designId)}`;

// The key of the box beside `line` in `step`, a step of the sheet. `place` says where the
// board of the step is, as text. A step with none is told by its id alone.
export function tickKey(step, line) {
    return `${step.id}${step.place ? `@${step.place}` : ""}|${line}`;
}

// The lines of one step of the sheet that are things to do, in the order read: each gets
// a box to tick. What the board meets only says where it is, and the lines in `info` only
// say more about the line before them, so those get none.
export function taskLines(step) {
    const info = step.info ?? [];
    return [...(step.before ?? []), step.caption, ...step.checks, ...step.studs, ...(step.fix ?? [])].filter((line) => !info.includes(line));
}

// The keys ticked for a design, as remembered in this browser: a list of text. An empty
// list when nothing is remembered, when what is there is not a list of text, and when the
// browser lets nothing be read, as in a private window.
export function loadTicks(designId) {
    try {
        const kept = JSON.parse(localStorage.getItem(storeKey(designId)) ?? "[]");
        return Array.isArray(kept) ? kept.filter((key) => typeof key === "string") : [];
    } catch {
        return [];
    }
}

// Remembers the keys ticked for a design, or forgets the design when there are none.
export function saveTicks(designId, keys) {
    try {
        if (keys.length === 0) localStorage.removeItem(storeKey(designId));
        else localStorage.setItem(storeKey(designId), JSON.stringify(keys));
    } catch {
        // Not remembered this time. The boxes still work until the page is left.
    }
}

// Calls onChange when the ticks of a design are changed from another tab or window of this
// browser, so two of them open on one design show the same boxes. Gives back the function
// that stops it.
export function watchTicks(designId, onChange) {
    // A key of null means everything kept was cleared.
    const heard = (event) => {
        if (event.key === null || event.key === storeKey(designId)) onChange();
    };
    window.addEventListener("storage", heard);
    return () => window.removeEventListener("storage", heard);
}