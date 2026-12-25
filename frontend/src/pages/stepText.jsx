import { lengthText } from '../engine';

// "a", "a and b" or "a, b and c".
function listed(words) {
    if (words.length < 2) return words.join("");
    return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

// How far something is from a wall: "against the back wall" or "2 in from the back wall".
function fromWall(units, wall) {
    return units === 0 ? `against the ${wall} wall` : `${lengthText(units)} from the ${wall} wall`;
}

// The size to cut the board at, in the words of the cut list's columns. A rod has a length only.
function sizeText(step) {
    const long = `${lengthText(step.length)} long`;
    return step.width === null ? long : `${long}, ${lengthText(step.width)} wide, ${lengthText(step.thickness)} thick`;
}

// What to do with the board and where it goes, from its type and the space it fills. In a
// box x is from the left wall, y is up from the floor and z is from the back wall.
function captionText(step, width) {
    const { x0, x1, y0, y1, z0, z1 } = step.box;
    const back = `its back edge ${fromWall(z0, "back")}`;
    if (step.type === "panel" || step.type === "divider") {
        // A divider is often wider than it is high, so its caption says which way up it goes.
        const high = step.type === "divider" ? ` ${lengthText(step.length)} high,` : "";
        const stood = y0 === 0 ? `Stand it on the floor,${high} with` : `Stand it up,${high} with its bottom edge ${lengthText(y0)} from the floor,`;
        const side = x1 === width ? "its right face against the right wall" : `its left face ${fromWall(x0, "left")}`;
        return `${stood} ${back} and ${side}.`;
    }
    if (step.type === "shelf") return `Set it flat, with its top ${lengthText(y1)} from the floor and ${back}.`;
    if (step.type === "rail") return `Hold it flat against the back wall, with its top edge ${lengthText(y1)} from the floor.`;
    if (step.type === "kick") return `Stand it on its long edge on the floor, with its back face ${lengthText(z0)} from the back wall.`;
    // A rod. Its box is the square around it, so its center is the middle of the box.
    return `Hang it with its center ${lengthText((y0 + y1) / 2)} from the floor and ${lengthText((z0 + z1) / 2)} from the back wall.`;
}

// What the board meets, as sentences: at its left end, at its right end, what it lies on,
// then what it stands on. Several boards at one of these are one sentence. A sentence says
// that two boards meet, never how they are joined: the plan does not know that yet. The
// floor and the back wall are in the caption, so those two joints have no sentence here.
// A board that runs from side to side is said to be at a side wall when its end is there,
// whatever holds that end: a note on the step says when only the wall does.
function meetTexts(step, width) {
    const boards = (kind, end = null) => step.meets.filter((each) => each.kind === kind && each.end === end).map((each) => each.to);
    const lying = step.type !== "panel" && step.type !== "divider";
    const atWall = { left: lying && step.box.x0 === 0, right: lying && step.box.x1 === width };
    const texts = [];
    for (const end of ["left", "right"]) {
        const faces = boards("end_on_face", end);
        if (faces.length > 0) texts.push(`Its ${end} end meets the face of ${listed(faces)}.`);
        if (atWall[end]) texts.push(`Its ${end} end is at the ${end} wall.`);
    }
    const under = boards("on_top");
    if (under.length > 0) texts.push(`It lies on top of ${listed(under)}.`);
    const base = boards("stands_on");
    if (base.length > 0) texts.push(`It stands on ${listed(base)}.`);
    return texts;
}

// Where a rail is screwed to the back wall, as sentences. None for a rail with no found
// stud a screw can go into: the note on its step says so. A screw is named here and
// nowhere else.
function studTexts(meets) {
    const wall = meets.find((each) => each.studs.length > 0);
    if (!wall) return [];
    const one = wall.studs.length === 1;
    const texts = [`Screw it into the ${one ? "stud" : "studs"} at ${listed(wall.studs.map(lengthText))} from the left wall.`];
    if (wall.screws !== null) texts.push(`Put ${wall.screws} ${wall.screws === 1 ? "screw" : "screws"} into ${one ? "the stud" : "each stud"}.`);
    if (wall.screw !== null) texts.push(`Use this screw: ${wall.screw}.`);
    return texts;
}

// The lines of `studs` that only say more about the line before them: how many screws go
// into a stud, and which screw. They are nothing to do on their own, so a page that puts
// a box to tick beside each thing to do puts none beside these. `step` is one row of
// buildSteps(plan).steps.
export function studInfo(step) {
    return studTexts(step.meets).slice(1);
}

// Whether the checks of a step take a level: every check of how a board stands or lies
// does. A toe kick has no such check, and neither has a board that nothing holds.
export function takesLevel(step) {
    return step.meets.length > 0 && ["panel", "divider", "shelf", "rail", "rod"].includes(step.type);
}

// What to check, and what to mind, before the next step: two lines at most. They come from
// the way the board stands or lies, so no number is in them. A panel stands on its edge, so
// it is held until another board steadies it. A toe kick has none, and neither has a board
// that nothing holds: its note says what is missing.
function checkTexts(step) {
    if (step.meets.length === 0) return [];
    const checks = [];
    if (step.type === "panel" || step.type === "divider") checks.push("Check that it stands straight up.");
    if (step.type === "panel") checks.push("Hold it or prop it until it stands steady.");
    if (step.type === "shelf" || step.type === "rail" || step.type === "rod") checks.push("Check that it is level.");
    if (step.meets.some((each) => each.kind === "on_top")) checks.push("Check that it sits flat on what it lies on.");
    return checks;
}

// One step of the build as the words a page shows:
//   { title, size, caption, meets, checks, studs }
//     title    the board's label. The page shows the number of the step.
//     size     the size to cut it at: "83 1/4 in long, 14 in wide, 3/4 in thick"
//     caption  one sentence: what to do with the board and where it goes
//     meets    a sentence for each place it meets another board or a side wall
//     checks   what to check, and what to mind, once the board is in its place
//     studs    for a rail with a found stud a screw can go into: where to screw it to
//              the wall, how many screws, and which screw. Last, so that a rail is
//              checked for level before it is screwed.
// `step` is one row of buildSteps(plan).steps and `width` is the width of the space in
// stored units, which says when a board is at the right wall. A list with nothing
// to say is empty. The step's notes are not here: a page shows them as they are. Nor are the
// boards that must be up first: the sentences of `meets` name the same boards, and the
// steps are in the order to build in. Everything that shows a step takes its words from
// here, so no two places can word one differently.
export function stepText(step, width) {
    return {
        title: step.label,
        size: sizeText(step),
        caption: captionText(step, width),
        meets: meetTexts(step, width),
        checks: checkTexts(step),
        studs: studTexts(step.meets),
    };
}