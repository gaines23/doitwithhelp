import { TOOLS, TOOL_NAMES } from '../engine';
import { takesLevel } from './stepText';

// "a", "a and b" or "a, b and c".
function listed(words) {
    if (words.length < 2) return words.join("");
    return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

// "1 screw", "3 screws".
const some = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// What each type of board is, in a few words, after its name.
const KIND = {
    panel: "an upright panel",
    divider: "a short upright divider",
    shelf: "a shelf",
    rail: "a rail on the back wall",
    kick: "a toe kick",
    rod: "a hanging rod",
};

// What holds the board at this step: the floor, the back wall, each board one of its ends
// is on, with which end and the left end first, and then the boards it lies or stands on
// top of, as one entry. The back wall holds a rail only through a screw into a found stud:
// with none, the wall is not here, and neither is an end that is only at a side wall.
// Nothing holds the board there, and the note on its step says so. An end that meets a
// face at a place too small for a pocket hole is not here either: no screw holds it
// there, and `join.bare` names it. A board that lies or stands on another with no screw
// still rests on it, as a shelf does on a rail, so that one stays. A board that hangs
// under a shelf is held by the underside of that shelf, through the screws at its top:
// with no hole there, nothing holds it, and the shelf is not here.
function holdTexts(step, join) {
    const unscrewed = (join.bare ?? []).filter((each) => each.end === null).map((each) => each.to);
    const bare = (join.bare ?? []).filter((each) => each.end !== null);
    const held = (meet) => !bare.some((each) => each.end === meet.end && each.to === meet.to);
    const kinds = (...names) => step.meets.filter((each) => names.includes(each.kind) && held(each));
    const texts = [];
    if (kinds("on_floor").length > 0) texts.push("the floor");
    if (kinds("at_back_wall").some((each) => each.studs.length > 0)) texts.push("the back wall");
    for (const end of ["left", "right"]) {
        for (const each of kinds("end_on_face").filter((meet) => meet.end === end)) texts.push(`${each.to} (at its ${end} end)`);
    }
    const under = kinds("on_top", "stands_on").map((each) => each.to);
    if (under.length > 0) texts.push(`the ${under.length === 1 ? "top" : "tops"} of ${listed(under)}`);
    for (const each of kinds("hangs_under").filter((meet) => !unscrewed.includes(meet.to))) texts.push(`the underside of ${each.to}`);
    return texts;
}

// The ends of a board, in the order they are spoken of.
const END_ORDER = ["left", "right", "top", "bottom"];

// What the holes drilled in this board now are for, when the screws through them are
// driven at a later step, as one sentence, or "" when every hole is used at this step.
// When some are used now and some later, the sentence says at which end the later ones are.
function laterText(step, join) {
    const now = step.meets.map((each) => each.to);
    const later = join.drill.filter((each) => !now.includes(each.into));
    if (later.length === 0) return "";
    const boards = [...new Set(later.map((each) => each.into))];
    const comes = `${listed(boards)}, which ${boards.length === 1 ? "goes" : "go"} up at a later step.`;
    if (later.length === join.drill.length) return `The pocket holes drilled in it now are for ${comes}`;
    const ends = END_ORDER.filter((end) => later.some((each) => each.end === end));
    return `The pocket holes at its ${listed(ends)} ${ends.length === 1 ? "end" : "ends"} are for ${comes}`;
}

// The tools the step takes, by the names in the engine's TOOLS, in that order. A drill
// for every hole and every screw, a pocket-hole jig for the holes drilled at this step,
// and a level for the checks.
function toolsOf(step, join) {
    const used = new Set();
    if (join.drill.length > 0) used.add("pocket_hole_jig");
    if (join.drill.length > 0 || join.drive.length > 0 || join.supports.length > 0) used.add("drill");
    if (step.meets.some((each) => each.studs.length > 0)) used.add("drill");
    if (takesLevel(step)) used.add("level");
    return TOOLS.filter((tool) => used.has(tool));
}

// What is put in at this step, to have at hand before the board goes up: the pocket-hole
// screws driven now, the wall screws, and the sockets of a rod. Holes drilled now for a
// later step take their screws at that step, so those are not counted here.
function hardwareOf(step, join) {
    const texts = [];
    const pocket = join.drive.reduce((sum, each) => sum + each.count, 0);
    if (pocket > 0) texts.push(some(pocket, "pocket-hole screw"));
    const wall = step.meets.reduce((sum, each) => sum + (each.screws === null ? 0 : each.studs.length * each.screws), 0);
    if (wall > 0) texts.push(some(wall, "wall screw"));
    if (join.supports.length > 0) texts.push(`${some(join.supports.length, "rod socket")} and ${join.supports.length === 1 ? "its" : "their"} screws`);
    return texts;
}

// More about one step of the build, as rows a page shows under the step's heading, each
// { name, text }, in this order:
//   "This piece"  the board the step works on: its name and what it is
//   "Held by"     what holds it once this step is done: the floor, the back wall when
//                 a screw goes into a stud, and the boards it is joined to
//   "Later"       the boards that go up later and are screwed through the holes drilled
//                 in this one now
//   "Tools"       the tools the step takes. A tape measure is always one: every board
//                 is put in its place by a measure.
//   "Have ready"  the screws and the sockets put in at this step, with how many
// A row with nothing to say is left out, so only the first and "Tools" are always there.
// `step` is one row of buildSteps(plan).steps and `join` is the row of joinSteps(plan)
// for the same step. The words of the step itself are stepText's and joinText's.
export function stepDetail(step, join) {
    const rows = [{ name: "This piece", text: `${step.label}, ${KIND[step.type]}` }];
    const holds = holdTexts(step, join);
    if (holds.length > 0) rows.push({ name: "Held by", text: listed(holds) });
    const later = laterText(step, join);
    if (later !== "") rows.push({ name: "Later", text: later });
    rows.push({ name: "Tools", text: listed(["a tape measure", ...toolsOf(step, join).map((tool) => TOOL_NAMES[tool])]) });
    const hardware = hardwareOf(step, join);
    if (hardware.length > 0) rows.push({ name: "Have ready", text: listed(hardware) });
    return rows;
}