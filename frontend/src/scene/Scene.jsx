import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { toInches } from '../engine';
import { useMemo } from 'react';
import { closetShell } from './shells/closet.jsx';
import Room from './Room';
import Lights from './Lights.jsx';

export default function Scene({zone}) {
    const W = toInches(zone.width.value);
    const H = toInches(zone.height.value);
    const D = toInches(zone.depth.value);

    const shell = useMemo(() => closetShell({W, H, D}), [W,H,D]);

    return (
        <Canvas 
            camera={{ position: [0, 65, 145], fov: 40, near: 1, far: 3000 }}
            shadows="percentage"
            gl={{ toneMappingExposure: 1.15 }}
        >
            <color attach="background" args={["#1c1b19"]} />
            <Lights H={H} />

            <group position={[-W / 2, 0, -D]}>
                <Room shell={shell} />
            </group>

            <OrbitControls target={[0, H / 2, 0]} />
        </Canvas>
    )

}