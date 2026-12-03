import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { toInches } from '../engine';
import { useEffect, useMemo, useState } from 'react';
import { closetShell } from './shells/closet.jsx';
import Room from './Room';
import Lights from './Lights.jsx';
import { createMaterials } from './materials';
import Parts from './Parts.jsx';
import Reflections from './Reflections.jsx';

export default function Scene({zone, parts}) {
    const W = toInches(zone.width.value);
    const H = toInches(zone.height.value);
    const D = toInches(zone.depth.value);

    const shell = useMemo(() => closetShell({W, H, D}), [W,H,D]);

    const [materials] = useState(() => createMaterials());
    useEffect(() => () => materials.dispose(), [materials]);

    const [grabbing, setGrabbing] = useState(false);

    return (
        <Canvas 
            camera={{ position: [0, 65, 145], fov: 40, near: 1, far: 3000 }}
            shadows="percentage"
            gl={{ toneMappingExposure: 1.15 }}
            style={{ cursor: grabbing ? "grabbing" : "grab" }}
            onPointerDown={() => setGrabbing(true)}
            onPointerUp={() => setGrabbing(false)}
            onPointerCancel={() => setGrabbing(false)}
        >
            <color attach="background" args={["#1c1b19"]} />
            <Lights H={H} />
            <Reflections />

            <group position={[-W / 2, 0, -D]}>
                <Room shell={shell} materials={materials}/>
                <Parts parts={parts} materials={materials} />
            </group>

            <OrbitControls target={[0, H / 2, 0]} />
        </Canvas>
    )

}