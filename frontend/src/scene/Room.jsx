import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { wallVisible } from './walls.jsx';

const eye = new Vector3();

function groupByWall(items) {
    const byWall = {};
    for (const x of items) (byWall[x.wall] ??= []).push(x);
    return byWall;
}

export default function Room({ shell, materials, walls }) {
    const root = useRef();
    const groups = useRef({});      // wall name -> that wall's group
    const byWall = useMemo(() => groupByWall(shell.items), [shell]);

    useFrame(({ camera }) => {
        root.current.updateWorldMatrix(true, false);
        root.current.worldToLocal(eye.copy(camera.position));
        for (const name in groups.current) {
            const group = groups.current[name];
            if (group) group.visible = wallVisible(walls, name, shell.faces[name], eye);
        }
    });

    return (
        <group ref={root}>
            {Object.entries(byWall).map(([name, items]) => (
                <group key={name} ref={(group) => { groups.current[name] = group; }}>
                    {items.map((x) => (
                        <mesh
                            key={x.key}
                            position={x.position}
                            rotation={[x.rotationX ?? 0, 0, 0]}
                            castShadow={x.shape === "box"}
                            receiveShadow={x.wall !== "ceiling"}
                            material={materials[x.material]}
                        >
                            {x.shape === "plane"
                                ? <planeGeometry args={x.size} />
                                : <boxGeometry args={x.size} />
                            }
                        </mesh>
                    ))}
                </group>
            ))}
        </group>
    );
}