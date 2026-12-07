import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, Mesh } from 'three';
import { wallVisible } from './walls.jsx';
import { DRAG_PIXELS } from './constants.jsx';

const eye = new Vector3();
const point = new Vector3();

function groupByWall(items) {
    const byWall = {};
    for (const x of items) (byWall[x.wall] ??= []).push(x);
    return byWall;
}

// A wall that is hidden in this view lets the pointer through to what is behind it.
function raycastIfShown(raycaster, intersects) {
    if (this.parent.visible) Mesh.prototype.raycast.call(this, raycaster, intersects);
}

export default function Room({ shell, materials, walls, onPick }) {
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

    function handleClick(event) {
        event.stopPropagation();                  // a wall hides what is behind it
        if (event.delta > DRAG_PIXELS) return;
        root.current.worldToLocal(point.copy(event.point));
        onPick(point.x, point.z);                 // inches from the left wall and the back wall
    }

    return (
        <group ref={root} onClick={handleClick}>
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
                            raycast={raycastIfShown}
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