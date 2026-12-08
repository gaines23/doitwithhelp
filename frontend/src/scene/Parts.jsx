import { toInches } from '../engine';
import { ROD_R, T } from './constants';
import Board from './Board';
import Drawer from './Drawer';
import { useMemo } from 'react';
import Garments from './Garments';
import { rodHang, shelfClear } from './clearance';
import ShelfContents from './ShelfContents';
import { DRAG_PIXELS } from './constants';

// Every length a part can store. Parts are stored in 1/32 inch and drawn in inches.
const LENGTHS = ["x", "x0", "x1", "y", "y0", "h", "z", "d"];

function inInches(part) {
    const out = { ...part };
    for (const key of LENGTHS) {
        if (key in part) out[key] = toInches(part[key]);
    }
    return out;
}

// x is the panel's left face, and it stands on the floor.
function Panel({ part, material }) {
    const { x, h, z, d } = part;
    return <Board size={[T, h, d]} position={[x + T / 2, h / 2, z + d / 2]} material={material} />;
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

function Rod({ part, parts, materials, mark, rodMaterial }) {
    const { x0, x1, y, z } = part;
    return (
        <>
        <mesh
            position={[(x0 + x1) / 2, y, z]}
            rotation={[0, 0, Math.PI / 2]}
            material={mark ?? rodMaterial}
            castShadow
            receiveShadow
        >
            <cylinderGeometry args={[ROD_R, ROD_R, x1 - x0, 20]} />
        </mesh>
        <Garments rod={part} hang={rodHang(part, parts)} materials={materials} />
        </>
    );
}

function Shelf({ part, parts, H, material, materials }) {
    const { x0, x1, y, z, d } = part;
    return (
        <>
            <Board size={[x1 - x0, T, d]} position={[(x0 + x1) / 2, y - T / 2, z + d / 2]} material={material} />
            <ShelfContents shelf={part} clear={shelfClear(part, parts, H)} materials={materials} />
        </>
    );
}

const PART_COMPONENTS = { panel: Panel, shelf: Shelf, divider: Divider, kick: Kick, rod: Rod, drawer: Drawer };

export default function Parts({ parts, materials, board, rodMaterial, H, selectedId, onSelect, flagged }) {
    const inches = useMemo(() => parts.map(inInches), [parts]);

    return inches.map((x) => {
        const Part = PART_COMPONENTS[x.type];
        if (!Part) return null;
        const selected = x.id === selectedId;

        // Selected wins, then what the buildability check says about the part.
        const mark = selected ? materials.highlight
            : flagged?.get(x.id) === "error" ? materials.problem
            : flagged?.get(x.id) === "warning" ? materials.caution
            : null;

        function handleClick(event) {
            event.stopPropagation();                  // the nearest part only
            if (event.delta > DRAG_PIXELS) return;    // that was an orbit, not a click
            onSelect({ kind: "part", id: x.id });
        }

        return (
            <group key={x.id} onClick={handleClick}>
                <Part
                    part={x}
                    parts={inches}
                    material={mark ?? board}
                    mark={mark}
                    rodMaterial={rodMaterial}
                    materials={materials}
                    selected={selected}
                    H={H}
                />
            </group>
        );
    });
}