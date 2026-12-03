import Board from './Board';
import { T } from './constants';

const REVEAL = 0.25;     // gap around the front, so neighbouring fronts don't touch
const BOX_INSET = 1.5;   // the box is this much narrower than the front
const BOX_DROP = 2;      // and this much shorter
const SIDE_T = 0.5;      // thickness of the box sides and back
const BOTTOM_T = 0.4;    // thickness of the box bottom
const REAR_GAP = 1.25;   // space kept behind the box
const PULL_R = 0.28;     // radius of the pull

export default function Drawer({ part, material, materials }) {
    const { x0, x1, y0, h, z, d } = part;
    const dw = x1 - x0 - REVEAL;     // front width
    const dh = h - REVEAL;           // front height
    const bw = dw - BOX_INSET;       // box width
    const bh = dh - BOX_DROP;        // box height
    const L = d - T - REAR_GAP;      // box depth, front to back
    const boxZ = -T / 2 - L / 2;     // centre of the box, just behind the front
    const box = materials.birch;     // the box stays birch with either finish

    return (
        // The group sits at the centre of the drawer front. Everything inside is placed from there.
        <group position={[(x0 + x1) / 2, y0 + h / 2, z + d - T / 2]}>
            <Board size={[dw, dh, T]} position={[0, 0, 0]} material={material} />

            <Board size={[bw, BOTTOM_T, L]} position={[0, -bh / 2 - 0.05, boxZ]} material={box} />
            <Board size={[SIDE_T, bh, L]} position={[-(bw / 2 - SIDE_T / 2), -0.25, boxZ]} material={box} />
            <Board size={[SIDE_T, bh, L]} position={[bw / 2 - SIDE_T / 2, -0.25, boxZ]} material={box} />
            <Board size={[bw, bh, SIDE_T]} position={[0, -0.25, -T / 2 - L + SIDE_T / 2]} material={box} />

            <mesh
                position={[0, dh * 0.18, T / 2 + 0.55]}
                rotation={[0, 0, Math.PI / 2]}
                material={materials.metal}
                castShadow
            >
                <cylinderGeometry args={[PULL_R, PULL_R, Math.min(6, dw * 0.4), 12]} />
            </mesh>
        </group>
    );
}