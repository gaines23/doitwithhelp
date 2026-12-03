import { useState } from 'react';
import { Object3D } from 'three';

export default function Lights({H}) {
    const [sunTarget] = useState(() => new Object3D());

    return (
        <>
            <hemisphereLight color="#fffaf4" groundColor="#ada091" intensity={1.1} />

            <primitive object={sunTarget} position={[0, 45, -10]} />
            <directionalLight 
                color="#fff4e7"
                intensity={2.98}
                position={[-70, 150, 170]}
                target={sunTarget}
                castShadow
                shadow-mapSize={[2048, 2048]}
                shadow-camera-left={-120}
                shadow-camera-right={120}
                shadow-camera-top={120}
                shadow-camera-bottom={-120}
                shadow-camera-near={10}
                shadow-camera-far={520}
                shadow-bias={-0.0006}
                shadow-normalBias={0.4}
                shadow-radius={1.5}
            />

            <pointLight 
                color="#fff8ef"
                intensity={1.85}
                distance={180}
                decay={0.15}
                position={[0, H - 8, -6]}
            />
        </>
    )

}