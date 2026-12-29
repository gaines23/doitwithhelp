// The boxes a builder has ticked on the instructions of one design. A tick is kept by its
// key: the id of the board of the step, where that board is, and the words of the line the
// box is beside. So a tick stays with its line when steps are added or change their order.
// A board that is moved, and another board that is given the id of one that is gone, have
// new boxes on every line, none of them ticked: what was done to the old one is not done
// to this one. The keys are kept on the server, for each user: see useTicks.

// The key of the box beside `line` in `step`, a step of the sheet. `place` says where the
// board of the step is, as text. A step with none is told by its id alone.
export function tickKey(step, line) {
    return `${step.id}${step.place ? `@${step.place}` : ""}|${line}`;
}

// The lines of one step of the sheet that are things to do, in the order read: each gets
// a box to tick. How the board goes into its place, `how`, is read directly after where
// it goes. What the board meets only says where it is, and the lines in `info` only
// say more about the line before them, so those get none.
export function taskLines(step) {
    const info = step.info ?? [];
    return [...(step.before ?? []), step.caption, ...(step.how ?? []), ...step.checks, ...step.studs, ...(step.fix ?? [])].filter((line) => !info.includes(line));
}