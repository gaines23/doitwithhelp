import { Text } from '../../ui/ui';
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

// The saw cuts for one sheet of the plan, in the order to make them.
export default function SheetCuts({ sheet }) {
    // A sheet that is one board has no cuts.
    if (sheet.cuts.length === 0) return null;
    const ripped = sheet.cuts.some((cut) => cut.type === "rip");

    return (
        <ol aria-label={`Cuts for sheet ${sheet.n}`} className="mt-1 list-decimal pl-7">
            {sheet.cuts.map((cut) => (
                <Text small as="li" key={cut.n}>{cutText(cut, ripped)}</Text>
            ))}
        </ol>
    );
}