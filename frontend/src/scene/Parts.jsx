import { toInches } from '../engine';
import { T } from './constants';

// Every length a part can store. Parts are stored in 1/32 inch and drawn in inches.
const LENGTHS = ["x", "x0", "x1", "y", "y0", "h", "z", "d"];

function inInches(part) {
    const out = { ...part };
    for (const key of LENGTHS) {
        if (key in part) out[key] = toInches(part[key]);
    }
    return out;
}

function Board({ size, position, material }) {
    return (
        <mesh position={position} material={material} castShadow receiveShadow>
            <boxGeometry args={size} />
        </mesh>
    );
}

// x is the panel's left face, and it stands on the floor.
function Panel({ part, material }) {
    const { x, h, z, d } = part;
    return <Board size={[T, h, d]} position={[x + T / 2, h / 2, z + d / 2]} material={material} />;
}

// y is the shelf's top surface, so the board hangs below it.
function Shelf({ part, material }) {
    const { x0, x1, y, z, d } = part;
    return <Board size={[x1 - x0, T, d]} position={[(x0 + x1) / 2, y - T / 2, z + d / 2]} material={material} />;
}

function Divider({ part, material }) {
    const { x, y0, h, z, d } = part;
    return <Board size={[T, h, d]} position={[x + T / 2, y0 + h / 2, z + d / 2]} material={material} />;
}

// A kick has no depth of its own: it is one board thick.
function Kick({ part, material }) {
    const { x0, x1, h, z } = part;
    return <Board size={[x1 - x0, h, T]} position={[(x0 + x1) / 2, h / 2, z + T / 2]} material={material} />;
}

const PART_COMPONENTS = { panel: Panel, shelf: Shelf, divider: Divider, kick: Kick };

export default function Parts({ parts, materials }) {
    const board = materials.birch;   // the design's finish will pick this later

    return parts.map((stored) => {
        const Part = PART_COMPONENTS[stored.type];
        if (!Part) return null;      // rods and drawers come in the next lessons
        return <Part key={stored.id} part={inInches(stored)} material={board} />;
    });
}