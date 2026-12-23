// The height of a board's name, in the drawing's units (1/32 in): 3 in on the sheet. A name
// that does not fit at that size is drawn smaller, down to SMALLEST. Below that it is left out.
const NAME_SIZE = 96;
const SMALLEST = 72;

// The size a board's name is drawn at inside its rectangle, or null when it does not fit. A
// letter is about half its height wide, so 0.6 leaves room at both ends. The tall letters need
// a little more than the name's height.
function nameSize(board) {
    const size = Math.min(NAME_SIZE, board.width / 1.15, board.length / (board.label.length * 0.6));
    return size >= SMALLEST ? size : null;
}

// One sheet of the plan, drawn to scale: the sheet, and each board where it is cut from.
// The viewBox is the sheet in stored units, so a board's x, y, length and width are used as
// they come from the plan. Without `onSelect` it is only a picture: no board can be clicked.

export default function SheetDrawing({ sheet, selected, onSelect }) {
    return (
        <svg
            viewBox={`0 0 ${sheet.length} ${sheet.width}`}
            role="img"
            aria-label={`Drawing of sheet ${sheet.n}`}
            className="mt-1 block w-full overflow-visible"
        >
            <rect width={sheet.length} height={sheet.width} vectorEffect="non-scaling-stroke" className="fill-canvas stroke-muted" />
            {sheet.boards.map((board) => (
                <g
                    key={board.row}
                    onClick={onSelect ? (event) => { if (event.detail < 2) onSelect(board.row) } : undefined}
                    className={onSelect ? "group cursor-pointer select-none" : undefined}
                >
                    <title>{board.label}</title>
                    <rect
                        x={board.x}
                        y={board.y}
                        width={board.length}
                        height={board.width}
                        vectorEffect="non-scaling-stroke"
                        className={board.row === selected ? "fill-accent stroke-muted" : "fill-surface stroke-muted group-hover:fill-accent-soft"}
                    />
                    {nameSize(board) !== null && (
                        <text
                            x={board.x + board.length / 2}
                            y={board.y + board.width / 2}
                            fontSize={nameSize(board)}
                            textAnchor="middle"
                            dominantBaseline="central"
                            className={board.row === selected ? "fill-on-accent" : "fill-ink"}
                        >
                            {board.label}
                        </text>
                    )}
                </g>
            ))}
        </svg>
    );
}