import { useRef } from 'react'
import { isWall, moveCorner, onPhoto, toPhoto } from './photoCorners'

// What each mark is called, in the order corners are kept.
const NAMES = ["Top left corner", "Top right corner", "Bottom right corner", "Bottom left corner"];
// How far an arrow key moves a mark, in the photo's pixels. With Shift held, one pixel.
const STEP = 10;
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// The photo with four marks on it, one for each corner of the back wall, and a line round
// the shape they make. A mark is moved by dragging it, or with the arrow keys.
//   photo     the design's photo, { url, px_width, px_height, corners, created_on }
//   corners   where the marks are: four [x, y] points in the photo's pixels
//   onChange  called with all four corners each time one of them moves
//   onError   called if the photo doesn't load (optional)
// This only moves the marks. Keeping them, and saving them, is up to whoever uses it.
export default function CornerMarks({ photo, corners, onChange, onError }) {
    // The frame is the box the photo is drawn in.
    const frame = useRef(null);
    // The mark being dragged: which one, and how far from its middle it was taken hold of,
    // so it doesn't jump to the pointer when the drag starts.
    const drag = useRef(null);
    const { px_width: w, px_height: h } = photo;

    function startDrag(event, index) {
        const rect = frame.current.getBoundingClientRect();
        const [x, y] = corners[index];
        drag.current = {
            index,
            dx: event.clientX - (rect.left + x / w * rect.width),
            dy: event.clientY - (rect.top + y / h * rect.height),
        };
        // Keeps the moves coming to this mark while the pointer is outside it.
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function moveDrag(event) {
        if (!drag.current) return;
        const { index, dx, dy } = drag.current;
        const point = toPhoto(event.clientX - dx, event.clientY - dy, frame.current.getBoundingClientRect(), photo);
        if (point) onChange(moveCorner(corners, index, point));
    }

    function endDrag() {
        drag.current = null;
    }

    function onKeyDown(event, index) {
        const arrow = ARROWS[event.key];
        if (!arrow) return;
        // Or the arrow key also scrolls the page.
        event.preventDefault();
        const step = event.shiftKey ? 1 : STEP;
        const [x, y] = corners[index];
        onChange(moveCorner(corners, index, onPhoto([x + arrow[0] * step, y + arrow[1] * step], photo)));
    }

    return (
        // Fills the space it is given, so the frame inside can be sized against it: cqw and
        // cqh below are hundredths of this box's width and height.
        <div className="flex h-full w-full items-center justify-center" style={{ containerType: "size" }}>
            {/* As big as fits, in the photo's own shape. So the frame's edges are the photo's
                edges, and a mark's place is a share of the frame's width and height. */}
            <div
                ref={frame}
                className="relative shrink-0"
                style={{
                    width: `min(100cqw, ${100 * w / h}cqh)`,
                    height: `min(100cqh, ${100 * h / w}cqw)`,
                }}
            >
                <img
                    src={photo.url}
                    alt="The photo this design was started from"
                    draggable={false}
                    className="block h-full w-full select-none"
                    onError={onError}
                />
                {/* The line round the wall. Drawn in the photo's pixels and stretched over the
                    frame. It turns red while the marks don't make the shape of a wall. */}
                <svg
                    viewBox={`0 0 ${w} ${h}`}
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                >
                    <polygon
                        points={corners.map(([x, y]) => `${x},${y}`).join(" ")}
                        vectorEffect="non-scaling-stroke"
                        strokeWidth="2"
                        className={isWall(corners) ? "fill-accent/15 stroke-accent" : "fill-danger/15 stroke-danger"}
                    />
                </svg>
                {corners.map(([x, y], index) => (
                    // 44 px across, so a finger can take hold of it. The dot in its middle is
                    // what shows. touch-none: dragging a mark must not scroll the page.
                    <button
                        key={NAMES[index]}
                        type="button"
                        aria-label={NAMES[index]}
                        className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-full outline-accent focus-visible:bg-on-accent/50 focus-visible:outline-2 active:cursor-grabbing"
                        style={{ left: `${x / w * 100}%`, top: `${y / h * 100}%` }}
                        onPointerDown={(event) => startDrag(event, index)}
                        onPointerMove={moveDrag}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                        onKeyDown={(event) => onKeyDown(event, index)}
                    >
                        <span className="block h-4 w-4 rounded-full border-2 border-on-accent bg-accent" />
                    </button>
                ))}
            </div>
        </div>
    );
}