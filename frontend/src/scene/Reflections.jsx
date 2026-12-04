import { memo } from 'react';
import { Environment } from '@react-three/drei';
import { BackSide } from 'three';

// What shiny surfaces reflect: a grey dome with three bright panels. From the prototype.
// It takes no props and is wrapped in memo, so it is captured once and never again
// when the design changes.
function Reflections() {
    return (
        <Environment>
            <mesh>
                <sphereGeometry args={[50, 16, 12]} />
                <meshBasicMaterial color="#c5c1ba" side={BackSide} />
            </mesh>
            <mesh position={[0, 30, 20]}>
                <boxGeometry args={[40, 2, 30]} />
                <meshBasicMaterial color="white" />
            </mesh>
            <mesh position={[-40, 10, 10]}>
                <boxGeometry args={[2, 30, 30]} />
                <meshBasicMaterial color="white" />
            </mesh>
            <mesh position={[30, 5, 35]}>
                <boxGeometry args={[20, 20, 2]} />
                <meshBasicMaterial color="white" />
            </mesh>
        </Environment>
    );
}

export default memo(Reflections);