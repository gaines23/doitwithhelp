import { Text } from '../ui/ui';
import { viewStretches } from './pieceViews';

// The sizes of the drawing, in its own units. The board is always HIGH from its bottom edge
// to its top one, so the scale follows its width and the words keep one size.
const HIGH = 160;     // the board, from edge to edge
const SIDE = 20;      // left and right of the board
const TOP = 42;       // above the board: the names of its ends, then of its top edge
const BELOW = 24;     // under the board: the name of its bottom edge
const GAP = 26;       // between two stretches of a board that is not drawn whole
const NARROWEST = 320;   // the least the drawing is wide, so the names above it fit
const TEXT = 13;
// A board drawn narrower than this has the names of its ends side by side over its middle:
// over its corners they would run into each other.
const ROOM_FOR_ENDS = 200;
// About how wide a line of words is drawn, for keeping it inside the board.
const wideOf = (line) => line.length * TEXT * 0.5;

// A break in the board, drawn as a zigzag from its top edge to its bottom one at x.
function breakLine(x) {
    const points = [];
    for (let i = 0; i <= 8; i += 1) points.push(`${x + (i % 2 === 0 ? -3 : 3)},${TOP + (HIGH * i) / 8}`);
    return points.join(" ");
}

// One flat drawing of a face of a board, with what a build step puts in it: see pieceViews,
// which gives `view`. The board is drawn to scale. A long one is drawn in stretches, see
// viewStretches, with a zigzag where a stretch is cut off. A pocket hole is a dark slot at
// the end it is drilled at, with its distance beside it. A rod socket is a ring, with its
// two distances by it. The words under the drawing are the view's notes, and its label
// names the whole drawing for a reader who cannot see it. One unit of the drawing is one
// pixel on the screen where there is room, so the words are one size in every drawing: it
// is drawn smaller only where the page is narrower than it.
export default function PieceDrawing({ view }) {
    const scale = HIGH / view.width;
    // Where each stretch is across the drawing.
    const stretches = [];
    let across = 0;
    for (const each of viewStretches(view)) {
        stretches.push({ ...each, x: across, wide: (each.to - each.from) * scale });
        across += (each.to - each.from) * scale + GAP;
    }
    const boardWide = across - GAP;
    // On a short board drawn whole and drilled at both ends, the distances of the two ends
    // would run into each other inside it. They are then drawn outside it, beyond each end.
    const pockets = view.marks.filter((mark) => mark.kind === "pocket");
    const wordsAt = (along) => Math.max(0, ...pockets.filter((mark) => mark.along === along).map((mark) => wideOf(mark.lines[0])));
    const outside = stretches.length === 1 && wordsAt(0) > 0 && wordsAt(view.length) > 0 && boardWide < wordsAt(0) + wordsAt(view.length) + 72;
    const beside = outside ? Math.max(wordsAt(0), wordsAt(view.length)) + 8 : 0;
    const wide = Math.max(NARROWEST, boardWide + (SIDE + beside) * 2);
    const left = (wide - boardWide) / 2;
    const bottom = TOP + HIGH;
    // Where a place on the board is in the drawing. A place in no stretch is at the nearest end.
    const stretchOf = (along) => stretches.find((each) => along >= each.from && along <= each.to) ?? stretches[along < 0 ? 0 : stretches.length - 1];
    const xOf = (along) => {
        const at = stretchOf(along);
        return left + at.x + (Math.min(at.to, Math.max(at.from, along)) - at.from) * scale;
    };
    const yOf = (up) => bottom - up * scale;
    const tight = boardWide < ROOM_FOR_ENDS;

    return (
        <figure className="m-0">
            <Text small as="figcaption" className="font-semibold">{view.title}</Text>
            <svg viewBox={`0 0 ${wide} ${bottom + BELOW}`} role="img" aria-label={view.label} style={{ width: wide }} className="mt-1 block max-w-full overflow-visible">
                {/* The names of the two ends, over the corners, and of the two long edges. An
                    end that is not drawn is named with an arrow toward it. */}
                <text x={tight ? wide / 2 - 8 : left} y={14} fontSize={TEXT} textAnchor={tight ? "end" : "start"} className="fill-ink font-semibold">{stretches[0].from > 0 ? "\u2190 " : ""}{view.ends.left} end</text>
                <text x={tight ? wide / 2 + 8 : left + boardWide} y={14} fontSize={TEXT} textAnchor={tight ? "start" : "end"} className="fill-ink font-semibold">{view.ends.right} end{stretches[stretches.length - 1].to < view.length ? " \u2192" : ""}</text>
                <text x={wide / 2} y={TOP - 8} fontSize={TEXT} textAnchor="middle" className="fill-muted">{view.edges.far}</text>
                <text x={wide / 2} y={bottom + 17} fontSize={TEXT} textAnchor="middle" className="fill-muted">{view.edges.near}</text>

                {stretches.map((each) => {
                    const x0 = left + each.x;
                    const x1 = x0 + each.wide;
                    return (
                        <g key={each.from}>
                            <rect x={x0} y={TOP} width={each.wide} height={HIGH} className="fill-canvas" />
                            {/* Its two long edges, then each side: the end of the board, or a break. */}
                            <line x1={x0} y1={TOP} x2={x1} y2={TOP} className="stroke-muted" />
                            <line x1={x0} y1={bottom} x2={x1} y2={bottom} className="stroke-ink" strokeWidth={2} />
                            {each.from === 0
                                ? <line x1={x0} y1={TOP} x2={x0} y2={bottom} className="stroke-muted" />
                                : <polyline points={breakLine(x0)} className="fill-none stroke-muted" />}
                            {each.to === view.length
                                ? <line x1={x1} y1={TOP} x2={x1} y2={bottom} className="stroke-muted" />
                                : <polyline points={breakLine(x1)} className="fill-none stroke-muted" />}
                        </g>
                    );
                })}

                {view.marks.map((mark) => {
                    const x = xOf(mark.along);
                    const y = yOf(mark.across);
                    // The slot is inside the board, at the end the hole is at. Its distance is on the
                    // side of it where the board is, or beyond the end when the board is too short.
                    const inward = x < wide / 2 ? 1 : -1;
                    if (mark.kind === "pocket") {
                        const words = outside ? { x: x - inward * 8, anchor: inward === 1 ? "end" : "start" } : { x: x + inward * 30, anchor: inward === 1 ? "start" : "end" };
                        return (
                            <g key={mark.id}>
                                <rect x={inward === 1 ? x + 5 : x - 23} y={y - 4} width={18} height={8} rx={4} className="fill-ink" />
                                <text x={words.x} y={y} fontSize={TEXT} textAnchor={words.anchor} dominantBaseline="central" className="fill-ink">{mark.lines[0]}</text>
                            </g>
                        );
                    }
                    // A socket: a ring with a dot at its middle. Its words go under it, or over it
                    // when it is in the lower half of the board, and are kept inside its stretch.
                    // In a stretch narrower than they are, they are in the middle of it.
                    const at = stretchOf(mark.along);
                    const half = Math.max(...mark.lines.map(wideOf)) / 2;
                    const middle = at.wide < half * 2 + 8
                        ? left + at.x + at.wide / 2
                        : Math.min(left + at.x + at.wide - half - 4, Math.max(left + at.x + half + 4, x));
                    const pitch = TEXT + 3;
                    const first = y < TOP + HIGH / 2 ? y + 22 : y - 22 - pitch * (mark.lines.length - 1);
                    return (
                        <g key={mark.id}>
                            <circle cx={x} cy={y} r={8} className="fill-none stroke-ink" strokeWidth={2} />
                            <circle cx={x} cy={y} r={2} className="fill-ink" />
                            {mark.lines.map((line, i) => (
                                <text key={line} x={middle} y={first + i * pitch} fontSize={TEXT} textAnchor="middle" dominantBaseline="central" className="fill-ink">{line}</text>
                            ))}
                        </g>
                    );
                })}
            </svg>
            {view.notes.map((note) => <Text small as="div" key={note} className="text-muted">{note}</Text>)}
        </figure>
    );
}