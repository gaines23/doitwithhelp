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
import Doors from './Doors.jsx';
import { Button } from '../ui/ui';

export default function Scene({zone, parts, doors}) {
    const W = toInches(zone.width.value);
    const H = toInches(zone.height.value);
    const D = toInches(zone.depth.value);

    const shell = useMemo(() => closetShell({W, H, D}), [W,H,D]);

    const [materials] = useState(() => createMaterials());
    useEffect(() => () => materials.dispose(), [materials]);

    const [grabbing, setGrabbing] = useState(false);

    const [doorsOpen, setDoorsOpen] = useState(true);
    const [overDoors, setOverDoors] = useState(false);
    const doorType = doors?.planned || doors?.current || "sliding";
    const DRAWN_DOORS = ["sliding"];

    const hasDoors = DRAWN_DOORS.includes(doorType);
    const toggleDoors = () => setDoorsOpen((isOpen) => !isOpen);
    
    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 p-2">
                {hasDoors && (
                    <Button variant="secondary" onClick={toggleDoors}>
                        {doorsOpen ? "Close doors" : "Open doors"}
                    </Button>
                )}
            </div>

            <div className="min-h-0 flex-1">
                <Canvas 
                    camera={{ position: [0, 65, 145], fov: 40, near: 1, far: 3000 }}
                    shadows="percentage"
                    gl={{ toneMappingExposure: 1.15 }}
                    style={{ cursor: grabbing ? "grabbing" : overDoors ? "pointer" : "grab" }}
                    onPointerDown={() => setGrabbing(true)}
                    onPointerUp={() => setGrabbing(false)}
                    onPointerCancel={() => setGrabbing(false)}
                >
                    <color attach="background" args={["#1c1b19"]} />
                    <Lights H={H} />
                    <Reflections />

                    <group position={[-W / 2, 0, -D]}>
                        <Room shell={shell} materials={materials}/>
                        <Parts parts={parts} materials={materials} H={H} />
                        <Doors 
                            type={doorType}
                            opening={shell.opening}
                            open={doorsOpen}
                            onToggle={() => setDoorsOpen((isOpen) => !isOpen)}
                            materials={materials}
                            onHover={setOverDoors}
                        />
                    </group>

                    <OrbitControls target={[0, H / 2, 0]} />
                </Canvas>
            </div>
        </div>
    )

}