import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, Shape } from 'three';
import { DRAG_PIXELS } from './constants';

const PANEL_T = 1.2;      // sliding panel thickness
const TOP_GAP = 1.5;      // a panel is this much shorter than the opening
const FLOOR_GAP = 0.25;   // and sits this far off the floor
const OVERLAP = 1;        // each panel is this much wider than half the opening
const STACK = 1.5;        // an open panel stops this far short of lining up with the other
const SPEED = 6;          // how quickly a door eases open or closed
const BADGE_R = 2.5;      // radius of the round badge behind a door's arrow
const BADGE_LIFT = 0.06;  // how far the badge sits off the door's face, so the two don't flicker
const LEAF_T = 1.1;       // bifold leaf thickness
const LEAF_GAP = 0.1;     // gap between neighbouring leaves
const FOLD = 1.42;        // how far a leaf swings when fully open, in radians (about 81 degrees)
  
// The outline of an arrow pointing right, drawn flat. It is drawn 6 in long, to fit a badge
// of radius 4.5, and ARROW_SCALE shrinks or grows it to fit whatever BADGE_R is.
const ARROW_SCALE = BADGE_R / 4.5;
const ARROW = new Shape();
ARROW.moveTo(-3, -0.8);
ARROW.lineTo(0.4, -0.8);
ARROW.lineTo(0.4, -2.2);
ARROW.lineTo(3, 0);
ARROW.lineTo(0.4, 2.2);
ARROW.lineTo(0.4, 0.8);
ARROW.lineTo(-3, 0.8);
ARROW.closePath();

// Given to a mesh as its raycast, so the pointer ignores it and clicks reach what is behind.
const ignorePointer = () => null;

// A dark round badge with a white arrow, on the face of a door panel. It shows which way a
// click will move the doors. direction: 1 points right, -1 points left.
function ArrowBadge({ direction, z }) {
    return (
        <group position-z={z}>
            <mesh raycast={ignorePointer}>
                <circleGeometry args={[BADGE_R, 32]} />
                <meshBasicMaterial color="#1c1b19" transparent opacity={0.6} toneMapped={false} />
            </mesh>
            <mesh
                position-z={0.05}
                rotation-z={direction > 0 ? 0 : Math.PI}
                scale={ARROW_SCALE}
                raycast={ignorePointer}
            >
                <shapeGeometry args={[ARROW]} />
                <meshBasicMaterial color="#ffffff" toneMapped={false} />
            </mesh>
        </group>
    );
}

// Two panels on two tracks. Either one can slide across in front of or behind the other.
function Sliding({ opening, open, onToggle, material }) {
    const left = useRef();                           // back track, closed on the left
    const right = useRef();                          // front track, closed on the right
    const [slides, setSlides] = useState("right");   // which panel moves when the doors open
    const leftAmount = useRef(0);                    // 0 is home, 1 is slid across
    const rightAmount = useRef(open ? 1 : 0);

    const cw = opening.x1 - opening.x0;              // clear width
    const ph = opening.top - TOP_GAP;                // panel height
    const yc = ph / 2 + FLOOR_GAP;
    const pw = cw / 2 + OVERLAP;                     // panel width
    const leftHome = opening.x0 + pw / 2;
    const rightHome = opening.x1 - pw / 2;
    const badgeZ = PANEL_T / 2 + BADGE_LIFT;         // just in front of a panel's face

    useFrame((state, delta) => {
        leftAmount.current = MathUtils.damp(leftAmount.current, open && slides === "left" ? 1 : 0, SPEED, delta);
        rightAmount.current = MathUtils.damp(rightAmount.current, open && slides === "right" ? 1 : 0, SPEED, delta);
        left.current.position.x = leftHome + (rightHome - STACK - leftHome) * leftAmount.current;
        right.current.position.x = rightHome + (leftHome + STACK - rightHome) * rightAmount.current;
    });

    // Closed: the panel you click is the one that slides. Open: any click slides it back.
    function handleClick(event, panel) {
        event.stopPropagation();    // a click reaches every panel under the pointer; keep the nearest
        if (event.delta > DRAG_PIXELS) return;
        if (!open) setSlides(panel);
        onToggle();
    }

    return (
        <>
            <mesh
                ref={left}
                position-y={yc}
                position-z={opening.z + 1.0}
                material={material}
                onClick={(event) => handleClick(event, "left")}
                castShadow
                receiveShadow
            >
                <boxGeometry args={[pw, ph, PANEL_T]} />
                {/* Closed: a click slides this panel right. Open: it is behind the other panel. */}
                {!open && <ArrowBadge direction={1} z={badgeZ} />}
            </mesh>
            <mesh
                ref={right}
                position-y={yc}
                position-z={opening.z + 2.4}
                material={material}
                onClick={(event) => handleClick(event, "right")}
                castShadow
                receiveShadow
            >
                <boxGeometry args={[pw, ph, PANEL_T]} />
                {/* This panel is always the one in front, so its arrow shows what the next
                    click does: slide left to open, or the way the open panel slides back. */}
                <ArrowBadge direction={open && slides === "right" ? 1 : -1} z={badgeZ} />
            </mesh>
        </>
    );
}

// One side of a bifold door: two leaves joined by hinges.
// dir is 1 for the side hinged on the left of the opening, -1 for the side hinged on the right.
function BifoldSide({ dir, x, y, z, leafW, ph, open, onToggle, material }) {
    const hinge1 = useRef();                 // on the door frame
    const hinge2 = useRef();                 // between the two leaves
    const amount = useRef(open ? 1 : 0);     // 0 is closed, 1 is folded open

    useFrame((state, delta) => {
        amount.current = MathUtils.damp(amount.current, open ? 1 : 0, SPEED, delta);
        const angle = amount.current * FOLD;
        hinge1.current.rotation.y = -dir * angle;
        hinge2.current.rotation.y = 2 * dir * angle;
    });

    function handleClick(event) {
        event.stopPropagation();
        if (event.delta > DRAG_PIXELS) return;
        onToggle();
    }

    return (
        <group ref={hinge1} position={[x, y, z]} onClick={handleClick}>
            <mesh position-x={dir * leafW / 2} material={material} castShadow receiveShadow>
                <boxGeometry args={[leafW - LEAF_GAP, ph, LEAF_T]} />
            </mesh>

            <group ref={hinge2} position-x={dir * leafW}>
                <mesh position-x={dir * leafW / 2} material={material} castShadow receiveShadow>
                    <boxGeometry args={[leafW - LEAF_GAP, ph, LEAF_T]} />
                    {/* Closed: the arrow points at the frame this side folds toward. */}
                    {!open && <ArrowBadge direction={-dir} z={LEAF_T / 2 + BADGE_LIFT} />}
                </mesh>
            </group>
        </group>
    );
}

// Four leaves: two fold to the left of the opening and two to the right.
function Bifold({ opening, open, onToggle, material }) {
    const cw = opening.x1 - opening.x0;      // clear width
    const ph = opening.top - TOP_GAP;        // leaf height
    const shared = {
        y: ph / 2 + FLOOR_GAP,
        z: opening.z + 2.25,
        leafW: cw / 4,
        ph,
        open,
        onToggle,
        material,
    };

    return (
        <>
            <BifoldSide dir={1} x={opening.x0} {...shared} />
            <BifoldSide dir={-1} x={opening.x1} {...shared} />
        </>
    );
}

// One entry per door type that has a drawing. Other types draw nothing.
const DOOR_COMPONENTS = { sliding: Sliding, bifold: Bifold };

export default function Doors({ type, opening, open, onToggle, onHover, materials }) {
    const Door = DOOR_COMPONENTS[type];
    if (!Door || !opening) return null;

    return (
        <group
            onPointerOver={() => onHover(true)}
            onPointerOut={() => onHover(false)}wq
        >
            <Door opening={opening} open={open} onToggle={onToggle} material={materials.door} />
        </group>
    );
}
