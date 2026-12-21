import { tapeText } from './tapeText';

// A no-break space, so a line never breaks inside a size or a name.
const NBSP = "\u00a0";
const joined = (text) => text.replaceAll(" ", NBSP);

// What the list calls a piece: a board by its name, a strip by its letter, and "the rest of"
// either once a cut has been made on it. A sheet that is never ripped is one strip as wide as
// the sheet. No cut gave that strip its letter, so its pieces are called the sheet's.
function pieceName(piece, ripped) {
    if (piece.kind === "board") return joined(piece.label);
    const whole = piece.strip === null || !ripped ? "the sheet" : `strip${NBSP}${piece.strip}`;
    return piece.kind === "rest" ? `the rest of ${whole}` : whole;
}

// One cut as a sentence: what to cut, how far from its edge, and the piece that gives.
function cutText(cut, ripped) {
    const verb = cut.type === "rip" ? "Rip" : "Crosscut";
    const text = `${verb} ${pieceName(cut.on, ripped)} at ${joined(tapeText(cut.measure))}${NBSP}in: ${pieceName(cut.gives, ripped)}.`;
    // The piece on the far side of the saw cut is named when it is a strip or a board: no
    // other cut gives it.
    const named = cut.leaves?.kind === "strip" || cut.leaves?.kind === "board";
    return named ? `${text} What is left is ${pieceName(cut.leaves, ripped)}.` : text;
}

// The saw cuts of one sheet of the plan as sentences, in the order to make them. The screen
// and the PDF both show these, so they can't word a cut differently.
export function cutTexts(sheet) {
    const ripped = sheet.cuts.some((cut) => cut.type === "rip");
    return sheet.cuts.map((cut) => cutText(cut, ripped));
}

// What is left of one sheet when every cut is made, as one size for each piece in the order
// the cuts leave them. A size is width x length, the way the sheet to buy is written.
export function offcutTexts(sheet) {
    return sheet.offcuts.map((offcut) => joined(`${tapeText(offcut.width)} x ${tapeText(offcut.length)} in`));
}