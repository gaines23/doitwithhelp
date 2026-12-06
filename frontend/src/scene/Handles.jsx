import { useRef } from 'react';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { toInches, toUnits } from '../engine';
import { ATTACH, T } from './constants';

const a = new Vector3();   // scratch
const b = new Vector3();

// How many screen pixels one inch covers at the anchor's spot in the scene, along x or y.
function pixelsPerInch(anchor, axis, camera, size) {
    anchor.getWorldPosition(a);
    b.copy(a);
    b[axis] += 1;
    a.project(camera);     // to screen space: -1 to 1 across the canvas
    b.project(camera);
    return axis === "x" ? ((b.x - a.x) / 2) * size.width : ((b.y - a.y) / 2) * size.height;
}

const stop = (event) => event.stopPropagation();

// The three arrows from the design, each drawn around its own centre.
const ARROWS = {
    upDown: "M0-8v16m-5-11 5-5 5 5m-10 6 5 5 5-5",
    left: "M7 0h-14m5-5-5 5 5 5",
    right: "M-7 0h14m-5-5 5 5-5 5",
};

// One round handle. axis "y" drags up and down, "x" side to side.
//   at         [x, y, z] in inches: the point in the scene the handle follows
//   value      the stored length the drag changes, in 1/32 inch
//   onMove(v)  the value the drag has reached, snapped to a half inch
//   onDone()   the drag ended
//   onHold(is) true while a drag is going on, so the camera's idle motion can wait
function DragHandle({ axis, arrow, at, value, label, className, onMove, onDone, onHold }) {
    const anchor = useRef();
    const drag = useRef(null);   // { from, value, perInch } while a drag is going on
    const camera = useThree((state) => state.camera);
    const size = useThree((state) => state.size);
    const along = (event) => (axis === "x" ? event.clientX : event.clientY);

    function start(event) {
        event.stopPropagation();   // or the view would orbit as well
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
            from: along(event),
            value: toInches(value),
            perInch: pixelsPerInch(anchor.current, axis, camera, size),
        };
        onHold(true);
    }

    function move(event) {
        event.stopPropagation();
        if (!drag.current) return;
        const { from, value: startValue, perInch } = drag.current;
        // The screen's y runs downward, so a drag up is a smaller clientY.
        const pixels = axis === "x" ? along(event) - from : from - along(event);
        onMove(toUnits(Math.round((startValue + pixels / perInch) * 2) / 2));
    }

    function end(event) {
        event.stopPropagation();
        if (!drag.current) return;
        drag.current = null;
        onHold(false);
        onDone();
    }

    return (
        <group ref={anchor} position={at}>
            <Html center zIndexRange={[10, 0]}>
                <button
                    type="button"
                    aria-label={label}
                    className={`grid size-9 touch-none place-items-center rounded-full border-2 border-white bg-accent ${className}`}
                    onPointerDown={start}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={end}
                    onClick={stop}
                >
                    <svg aria-hidden="true" viewBox="-10 -10 20 20" className="size-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d={ARROWS[arrow]} />
                    </svg>
                </button>
            </Html>
        </group>
    );
}

// The drag handles for whatever is selected: up-down on a shelf or rod, and left and right
// wherever a panel stands at that end. parts and selection are as stored, in 1/32 inch.
export default function Handles({ parts, selection, H, dispatch, onHold }) {
    const part = selection?.kind === "part" ? parts.find((p) => p.id === selection.id) : null;
    const panel = part?.type === "panel" ? part : null;
    const span = selection?.kind === "section" ? selection
        // A panel is a span one board wide, from its left face to its right face.
        : panel ? { x0: panel.x, x1: panel.x + toUnits(T), z: panel.z, d: panel.d }
        : part && "x0" in part && part.type !== "kick" ? part
        : null;
    if (!span) return null;


    const near = (u, v) => Math.abs(u - v) < toUnits(ATTACH);
    const leftPanel = panel ?? parts.find((p) => p.type === "panel" && near(p.x + toUnits(T), span.x0));
    const rightPanel = panel ?? parts.find((p) => p.type === "panel" && near(p.x, span.x1));
    const edge = leftPanel ?? rightPanel;

    // Where the handles sit, in inches: at the part's height and front edge. A section has
    // neither, so its handles sit at a comfortable height on the front of its panels.
    const y = "y" in span ? toInches(span.y) : "y0" in span ? toInches(span.y0 + span.h / 2) : Math.min(46, H / 2);
    const z = "z" in span ? toInches(span.z + (span.d ?? 0)) : edge ? toInches(edge.z + edge.d) : 0;

    const done = () => dispatch({ type: "commit" });
    const dragPanel = (panel) => (x) => dispatch({ type: "movePanel", id: panel.id, x, group: `drag:${panel.id}` });

    return (
        <>
            {(span.type === "shelf" || span.type === "rod") && (
                <DragHandle
                    axis="y"
                    arrow="upDown"
                    label="Drag to move up or down"
                    className="-translate-y-7 cursor-ns-resize"
                    at={[toInches(span.x0 + span.x1) / 2, y, z]}
                    value={span.y}
                    onMove={(to) => dispatch({ type: "moveY", id: span.id, y: to, group: `drag:${span.id}` })}
                    onDone={done}
                    onHold={onHold}
                />
            )}
            {leftPanel && (
                <DragHandle
                    axis="x"
                    arrow="left"
                    label={panel ? "Drag to move this panel" : "Drag to move the left side"}
                    className="-translate-x-6 cursor-ew-resize"
                    at={[toInches(span.x0), y, z]}
                    value={leftPanel.x}
                    onMove={dragPanel(leftPanel)}
                    onDone={done}
                    onHold={onHold}
                />
            )}
            {rightPanel && (
                <DragHandle
                    axis="x"
                    arrow="right"
                    label={panel ? "Drag to move this panel" : "Drag to move the right side"}
                    className="translate-x-6 cursor-ew-resize"
                    at={[toInches(span.x1), y, z]}
                    value={rightPanel.x}
                    onMove={dragPanel(rightPanel)}
                    onDone={done}
                    onHold={onHold}
                />
            )}
        </>
    );
}
