import { useMemo } from 'react';
import { rng, seedFrom } from './rng';

const ITEM_H = 1.2;        // one folded item
const ITEM_PITCH = 1.22;   // spacing between items in a stack
const ITEM_D = 11;         // depth of a folded item or a bin
const BIN_W = 13;
const BIN_H = 8;

// Stacks of folded clothes: as many stacks as fit across, each up to four items high.
function foldedFor(shelf, clear, materials) {
    const w = shelf.x1 - shelf.x0;
    const most = Math.floor((clear - 0.8) / ITEM_PITCH);     // items that fit in one stack
    const stacks = most < 1 ? 0 : Math.max(w >= 6 ? 1 : 0, Math.floor((w - 1.5) / 12.5));
    const gap = w / Math.max(stacks, 1);
    const itemW = Math.min(10.5, w - 1.5);
    const z = shelf.z + shelf.d / 2 + 0.4;
    const r = rng(seedFrom(shelf.id));
    const out = [];
    for (let s = 0; s < stacks; s++) {
        if (stacks > 1 && r() < 0.18) continue;              // leave a space now and then
        const count = Math.min(most, 1 + ((r() * 4) | 0));
        const cx = shelf.x0 + gap * (s + 0.5) + (r() - 0.5) * (stacks > 1 ? 1.2 : 0);
        const lean = (r() - 0.5) * 0.1;
        for (let k = 0; k < count; k++) {
            const width = itemW - r() * 1.5;
            const material = materials.cloth[(r() * materials.cloth.length) | 0];
            const turn = lean + (r() - 0.5) * 0.08;
            out.push({
                key: `${s}-${k}`,
                size: [width, ITEM_H, ITEM_D],
                position: [cx, shelf.y + ITEM_H / 2 + k * ITEM_PITCH, z],
                turn,
                material,
            });
        }
    }
    return out;
}

// Storage bins: one for about every 18 in of shelf, if there is room above.
function binsFor(shelf, clear, materials) {
    const w = shelf.x1 - shelf.x0;
    if (clear < 8.4 || w < 14) return [];
    const count = Math.max(1, Math.floor(w / 18));
    const gap = w / count;
    const z = shelf.z + shelf.d / 2 + 0.4;
    const r = rng(seedFrom(shelf.id));
    const out = [];
    for (let s = 0; s < count; s++) {
        if (count > 2 && r() < 0.2) continue;
        const cx = shelf.x0 + gap * (s + 0.5) + (r() - 0.5) * (count > 1 ? 2 : 0);
        out.push({
            key: s,
            size: [BIN_W, BIN_H, ITEM_D],
            position: [cx, shelf.y + BIN_H / 2, z],
            turn: 0,
            material: materials.bin,
        });
    }
    return out;
}

// One entry per kind of contents. "none" has no entry, so it draws nothing.
const MAKERS = { folded: foldedFor, bins: binsFor };

export default function ShelfContents({ shelf, clear, materials }) {
    const items = useMemo(() => {
        const make = MAKERS[shelf.contents];
        return make ? make(shelf, clear, materials) : [];
    }, [shelf, clear, materials]);

    return items.map((item) => (
        <mesh
            key={item.key}
            position={item.position}
            rotation={[0, item.turn, 0]}
            material={item.material}
            castShadow
            receiveShadow
        >
            <boxGeometry args={item.size} />
        </mesh>
    ));
}