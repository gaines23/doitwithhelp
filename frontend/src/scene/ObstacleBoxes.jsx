import { obstacleBox, toInches } from '../engine';

// Each obstacle as a see-through box: the space the engine keeps parts out of.
// measuring names the one being typed, as "obstacles.o1", and that one is drawn solid.
export default function ObstacleBoxes({ zone, measuring }) {
    const size = { W: zone.width.value, H: zone.height.value, D: zone.depth.value };
    return (zone.obstacles ?? []).map((o) => {
        const b = obstacleBox(o, size);
        const [w, h, d] = [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0].map(toInches);
        const at = [toInches(b.x0) + w / 2, toInches(b.y0) + h / 2, toInches(b.z0) + d / 2];
        const active = measuring === `obstacles.${o.id}`;
        return (
            <mesh key={o.id} position={at} renderOrder={9}>
                <boxGeometry args={[w, h, d]} />
                <meshBasicMaterial
                    color="#d9603b"
                    transparent
                    opacity={active ? 0.9 : 0.5}
                    depthTest={!active}
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
        );
    });
}