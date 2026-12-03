import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { toInches } from '../engine'

export default function Scene({zone}) {
    const W = toInches(zone.width.value);
    const H = toInches(zone.height.value);
    const D = toInches(zone.depth.value);

    return (
        <Canvas camera={{ position: [0, 65, 145], fov: 40, near: 1, far: 3000 }}>
            <color attach="background" args={["#1c1b19"]} />
            <ambientLight intensity={0.6} />
            <directionalLight position={[60, 150, 90]} intensity={2.5} />

            <gridHelper args={[400, 40]} />
            <mesh position={[0, H / 2, 0]}>
                <boxGeometry args={[W, H, D]} />
                <meshStandardMaterial color="#d8c29d" />
            </mesh>

            <OrbitControls target={[0, H / 2, 0]} />
        </Canvas>
    )

}