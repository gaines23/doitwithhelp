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
    if (under.length > 1) {
        // "3 at each" when every board has as many, and each board's own number when not.
        const alike = under.every((each) => each.count === under[0].count);
        const counts = alike ? `${under[0].count} at each` : listed(under.map((each) => `${each.count} at ${each.board}`));
        texts.push(`Drive screws up into it through the pocket holes at the ${under[0].end} of ${listed(under.map((each) => each.board))}: ${counts}.`);
    }
    texts.push(`Use this screw in the pocket holes: ${drive[0].screw}.`);
    return texts;
}

// The line of `fix` that only names the pocket-hole screw. It is nothing to do on its own,
// so a page that puts a box to tick beside each thing to do puts none beside it. `row`
// and `label` are as joinText takes them. A step that drives no pocket-hole screw has none.
export function joinInfo(row, label) {
    return driveTexts(row.drive, label).slice(-1);
}

// The supports of a rod, as sentences, in the order they are done: the check of their
// screws, which comes before a screw goes in, the check of the rod's length against the
// space it hangs in, where the supports are screwed on before the rod is hung, and how the
// rod goes into them. The open one is a cup, and which way its opening goes is said where
// it is screwed on, not after. A rod with one support has an end that only a side wall
// holds, so nothing is said about hanging it: its note says what is missing.
//
// The cut list gives a rod shorter than the space by what its sockets take, and that is a
// starting value, not the figure of the sockets the builder bought: see rodSocketGap in
// the engine's materials. So the rod is tried in its place before a socket goes on, and
// no number is in that line. The space is named left to right: the closed support, the
// first of a pair, is at the rod's left end, and a rod with one support runs from the
// face that support is on to the side wall that face looks at.
function supportTexts(supports) {
    if (supports.length === 0) return { before: [], how: [] };
    const [first] = supports;
    const place = `with its middle ${lengthText(first.up)} from the floor and ${lengthText(first.out)} from the back wall`;
    // "the open one, with its opening up, to the left face of Panel 1".
    const goes = (each) => `${each.support === "open" ? ", with its opening up," : ""} to the ${each.face} face of ${each.board}`;
    const pair = supports.length === 2;
    const face = (each) => `the ${each.face} face of ${each.board}`;
    const wall = `the ${first.face} wall`;
    const space = pair ? `${face(supports[0])} and ${face(supports[1])}`
        : first.face === "right" ? `${face(first)} and ${wall}`
        : `${wall} and ${face(first)}`;
    const before = [
        `Before it is hung, check that ${first.screw} are shorter than the panel is thick.`,
        `Before the ${pair ? "sockets go" : "socket goes"} on, hold it between ${space}, where it will hang: it should be a little shorter than the space, and if it is not, trim it.`,
        pair
            ? `Screw the ${supports[0].support} rod socket${goes(supports[0])} and the ${supports[1].support} one${goes(supports[1])}, each with ${first.screws} of those screws and ${place}.`
            : `Screw the ${first.support} rod socket${goes(first)}, with ${first.screws} of those screws and ${place}.`,
    ];
    const how = pair ? ["Push one end into the closed socket, then lower the other end into the open one."] : [];
    return { before, how };
}

// How the board of one step is joined, as the words a page shows:
//   { before, how, fix }
//     before  what to do to the board before it goes up: the pocket holes to drill in it,
//             or for a rod the check of the sockets' screws, the check of its length
//             against the space it hangs in, and the sockets to screw on
//     how     how the board goes into its place, read directly after where it goes: for
//             a rod, how it goes into its two sockets. Empty for every other board.
//     fix     what fixes it once it is in its place: the pocket-hole screws to drive and
//             which screw to use
// `row` is one row of joinSteps, and `label` is the label of its board, which tells its
// own holes from those of the boards under it. A list with nothing to say is empty.
// Everything that shows how a board is joined takes its words from here.
export function joinText(row, label) {
    const supports = supportTexts(row.supports);
    return {
        before: [...drillTexts(row.drill), ...supports.before],
        how: supports.how,
        fix: driveTexts(row.drive, label),
    };
}