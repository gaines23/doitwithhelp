// The height of a board's name, in the drawing's units (1/32 in): 3 in on the sheet.
const NAME_SIZE = 96;

// Whether a board's name fits inside its rectangle. A letter is about half its height wide, so
// 0.6 leaves room at both ends. The tall letters need a little more than the name's height.
const fits = (board) => board.width >= NAME_SIZE * 1.15 && board.length >= board.label.length * NAME_SIZE * 0.6;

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
                    {fits(board) && (
                        <text
                            x={board.x + board.length / 2}
                            y={board.y + board.width / 2}
                            fontSize={NAME_SIZE}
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