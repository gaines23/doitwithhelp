import { lengthText } from '../engine';

// "a", "a and b" or "a, b and c".
function listed(words) {
    if (words.length < 2) return words.join("");
    return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

// "1 screw", "3 screws".
const some = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The ends of a board, in the order they are spoken of.
const END_ORDER = ["left", "right", "top", "bottom"];

// What a face of a board is called.
const FACE = { under: "underside", front: "front face", back: "back face", left: "left face", right: "right face" };

// The pocket holes to drill in the board, as sentences. Holes that are the same at its
// left end and at its right end are one sentence, "at each end".
function drillTexts(drill) {
    const alike = (a, b) => a.face === b.face && a.from === b.from && a.at.join() === b.at.join();
    const left = drill.find((each) => each.end === "left");
    const right = drill.find((each) => each.end === "right");
    const both = left && right && alike(left, right);
    const groups = drill
        .filter((each) => !(both && each === right))
        .map((each) => (both && each === left
            ? { ...each, where: "at each end", into: [left.into, right.into] }
            : { ...each, where: `at its ${each.end} end`, into: [each.into] }));
    return groups.map((group) => (
        `Before it goes up, drill ${some(group.at.length, "pocket hole")} in its ${FACE[group.face]} ${group.where}, `
        + `${listed(group.at.map(lengthText))} from its ${group.from} edge, for the screws into ${listed(group.into)}.`
    ));
}

// The pocket-hole screws to drive, as sentences, and then which screw to use. Screws
// through the board's own holes come first, one sentence for each end. Screws through
// the holes of the boards under it, which were drilled at their own steps, are one sentence.
function driveTexts(drive, label) {
    if (drive.length === 0) return [];
    const texts = drive
        .filter((each) => each.board === label)
        .toSorted((a, b) => END_ORDER.indexOf(a.end) - END_ORDER.indexOf(b.end))
        .map((each) => `Drive ${some(each.count, "screw")} through the pocket holes at its ${each.end} end into ${each.into}.`);
    const under = drive.filter((each) => each.board !== label);
    if (under.length === 1) texts.push(`Drive ${some(under[0].count, "screw")} up into it through the pocket holes at the ${under[0].end} of ${under[0].board}.`);
    if (under.length > 1) texts.push(`Drive screws up into it through the pocket holes at the ${under[0].end} of ${listed(under.map((each) => each.board))}: ${under[0].count} at each.`);
    texts.push(`Use this screw in the pocket holes: ${drive[0].screw}.`);
    return texts;
}

// The line of `fix` that only names the pocket-hole screw. It is nothing to do on its own,
// so a page that puts a box to tick beside each thing to do puts none beside it. `row`
// and `label` are as joinText takes them. A step that drives no pocket-hole screw has none.
export function joinInfo(row, label) {
    return driveTexts(row.drive, label).slice(-1);
}

// The supports of a rod, as sentences: where they are screwed on before the rod is hung,
// and how the rod goes into them. A rod with one support has an end that only a side
// wall holds, so nothing is said about hanging it: its note says what is missing.
function supportTexts(supports) {
    if (supports.length === 0) return { before: [], fix: [] };
    const [first] = supports;
    const place = `with its middle ${lengthText(first.up)} from the floor and ${lengthText(first.out)} from the back wall`;
    const on = (each) => `the ${each.face} face of ${each.board}`;
    const pair = supports.length === 2;
    const before = [
        pair
            ? `Before it is hung, screw the ${supports[0].support} rod socket to ${on(supports[0])} and the ${supports[1].support} one to ${on(supports[1])}, each ${place}.`
            : `Before it is hung, screw the ${first.support} rod socket to ${on(first)}, ${place}.`,
        `Fix ${pair ? "each" : "it"} with ${first.screws} of ${first.screw}, and check that they are shorter than the panel is thick.`,
    ];
    const fix = pair ? ["Push one end into the closed socket, then lower the other end into the open one, which has its opening up."] : [];
    return { before, fix };
}

// How the board of one step is joined, as the words a page shows:
//   { before, fix }
//     before  what to do to the board before it goes up: the pocket holes to drill in it,
//             or for a rod the supports to screw on
//     fix     what fixes it once it is in its place: the pocket-hole screws to drive and
//             which screw to use, or for a rod how it goes into its supports
// `row` is one row of joinSteps, and `label` is the label of its board, which tells its
// own holes from those of the boards under it. A list with nothing to say is empty.
// Everything that shows how a board is joined takes its words from here.
export function joinText(row, label) {
    const supports = supportTexts(row.supports);
    return {
        before: [...drillTexts(row.drill), ...supports.before],
        fix: [...driveTexts(row.drive, label), ...supports.fix],
    };
}