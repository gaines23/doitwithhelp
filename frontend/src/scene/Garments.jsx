import { useMemo } from 'react';
import { rng, seedFrom } from './rng';
import { HANG_DROP } from './clearance';

const MIN_HANG = 14;   // with less room than this, the rod is drawn empty.

// The garments on one rod. The same rod and hang always give the same clothes.
// The order of the r() calls decides the picture, so don't reorder these lines.
function garmentsFor(rod, hang, colors) {
    const kind = rod.contents;
    const room = kind === "short" ? Math.min(hang, 30) : hang;
    if (kind === "none" || room < MIN_HANG) return [];

    const r = rng(seedFrom(rod.id));
    const out = [];
    for (let x = rod.x0 + 2.4; x < rod.x1 - 1.8; x += 2.1 + r() * 0.9) {
        if (r() < 0.12) continue;            // leave a gap on the rail now and then
        const share = kind === "long" ? 0.86 + 0.14 * r()
            : kind === "short" ? 0.8 + 0.2 * r()
            : 0.68 + 0.32 * r();
        const len = room * share;
        const width = 1.2 + r() * 0.7;
        const depth = 14.5 + r() * 3;
        const color = (r() * colors) | 0;
        const turn = (r() - 0.5) * 0.28;
        out.push({
            key: out.length,
            size: [width, len, depth],
            position: [x, rod.y - HANG_DROP - len / 2, rod.z],
            turn,
            color,
        });
    }
    return out;
}

export default function Garments({ rod, hang, materials }) {
    const items = useMemo(
        () => garmentsFor(rod, hang, materials.cloth.length),
        [rod, hang, materials],
    );

    return items.map((g) => (
        <mesh
            key={g.key}
            position={g.position}
            rotation={[0, g.turn, 0]}
            material={materials.cloth[g.color]}
            castShadow
            receiveShadow
        >
            <boxGeometry args={g.size} />
        </mesh>
    ));
}