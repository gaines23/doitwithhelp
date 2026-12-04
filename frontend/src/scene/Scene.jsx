import { Canvas } from '@react-three/fiber';
import { toInches } from '../engine';
import { useEffect, useMemo, useState } from 'react';
import { closetShell } from './shells/closet.jsx';
import Room from './Room';
import Lights from './Lights.jsx';
import { createMaterials } from './materials';
import Parts from './Parts.jsx';
import Reflections from './Reflections.jsx';
import Doors from './Doors.jsx';
import { Button, Segmented } from '../ui/ui';
import CameraRig from './CameraRig.jsx';
import { WALL_VIEWS } from './walls.jsx';
import DoorSlidingOutlined from '@mui/icons-material/DoorSlidingOutlined';
import PauseRounded from '@mui/icons-material/PauseRounded';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';

const SWAY_KEY = "diwh-scene-motion";   // where the Pause motion choice is remembered

// Whether the idle motion starts on. A choice made with the button wins. Otherwise it is on,
// unless the device is set to reduce motion.
function initialSway() {
    try {
        const saved = localStorage.getItem(SWAY_KEY);
        if (saved !== null) return saved === "on";
    } catch {
        // Storage can be blocked, as in a private window. Fall through to the default.
    }
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function rememberSway(on) {
    try {
        localStorage.setItem(SWAY_KEY, on ? "on" : "off");
    } catch {
        // Not remembered this time. The button still works.
    }
}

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
    const [sway, setSway] = useState(initialSway);
    const [walls, setWalls] = useState("all");
    const doorType = doors?.planned || doors?.current;
    const DRAWN_DOORS = ["sliding", "bifold"];

    const hasDoors = DRAWN_DOORS.includes(doorType) && walls === "all";
    const toggleDoors = () => setDoorsOpen((isOpen) => !isOpen);
    const toggleSway = () => {
        rememberSway(!sway);
        setSway(!sway);
    };
    
    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 p-2">
                <div className="flex-2">
                    <Segmented label="Walls" size="small" className="bg-page" value={walls} onChange={setWalls} options={WALL_VIEWS} />
                </div>
                <div className="flex-1">
                    <div className="w-max ml-auto">
                        {hasDoors && (
                            <Button variant="secondary" size="small" startIcon={<DoorSlidingOutlined />} onClick={toggleDoors}>
                                {doorsOpen ? "Close doors" : "Open doors"}
                            </Button>
                        )}
                        <Button
                            variant="secondary"
                            size="small"
                            startIcon={sway ? <PauseRounded /> : <PlayArrowRounded />}
                            aria-pressed={sway}
                            onClick={toggleSway}
                        >
                            motion
                        </Button>
                    </div>
                </div>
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
                        <Room shell={shell} materials={materials} walls={walls} />
                        <Parts parts={parts} materials={materials} H={H} />
                        
                        { hasDoors &&
                            <Doors 
                                type={doorType}
                                opening={shell.opening}
                                open={doorsOpen}
                                onToggle={() => setDoorsOpen((isOpen) => !isOpen)}
                                materials={materials}
                                onHover={setOverDoors}
                            />
                        }
                    </group>

                    <CameraRig W={W} H={H} D={D} sway={sway} />

                </Canvas>
            </div>
        </div>
    )

}