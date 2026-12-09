const THICK = 1;    // how thick the line is drawn, in inches
const INSET = 3;    // how far the line sits from a corner, in inches

// The line for one tape reading, as a long thin box: where its centre is and its size,
// in inches from the left wall, the floor and the back wall.
function span(reading, W, H, D) {
    const spans = {
        "width.top":    { at: [W / 2, H - INSET, INSET], size: [W, THICK, THICK] },
        "width.middle": { at: [W / 2, H / 2, INSET],     size: [W, THICK, THICK] },
        "width.bottom": { at: [W / 2, INSET, INSET],     size: [W, THICK, THICK] },
        "height.left":  { at: [INSET, H / 2, INSET],     size: [THICK, H, THICK] },
        "height.right": { at: [W - INSET, H / 2, INSET], size: [THICK, H, THICK] },
        "depth.left":   { at: [INSET, H / 2, D / 2],     size: [THICK, THICK, D] },
        "depth.right":  { at: [W - INSET, H / 2, D / 2], size: [THICK, THICK, D] },
    };
    return spans[reading] ?? null;
}

// Shows where the tape goes for the reading being typed.
export default function MeasureGuide({ reading, W, H, D }) {
    const line = span(reading, W, H, D);
    if (!line) return null;
    return (
        <mesh position={line.at} renderOrder={10}>
            <boxGeometry args={line.size} />
            <meshBasicMaterial color="#77b0a3" transparent depthTest={false} toneMapped={false} />
        </mesh>
    );
}
