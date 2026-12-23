import { Canvas } from '@react-three/fiber';
import { CHECK_DEFAULTS, openingRange, sections, toInches, toUnits } from '../engine';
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
import { T } from './constants';
import Handles from './Handles.jsx';
import MeasureGuide from './MeasureGuide.jsx';
import ObstacleBoxes from './ObstacleBoxes.jsx';
import StudLines from './StudLines.jsx';
import Rails from './Rails.jsx';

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

export default function Scene({zone, parts, doors, finish, selection, onSelect, dispatch, flagged, measuring}) {
    const W = toInches(zone.width.value);
    const H = toInches(zone.height.value);
    const D = toInches(zone.depth.value);

    // The door opening as measured. A return wall not measured yet gets the engine's guess,
    // the same one the door check uses, so the picture and the check agree.
    const range = openingRange(zone, { returnGuess: toUnits(CHECK_DEFAULTS.returnGuess) });
    const x0 = toInches(range.x0);
    const x1 = toInches(range.x1);
    const top = range.top === null ? null : toInches(range.top);

    const baseH = toInches(zone.baseboard?.height?.value ?? 0);
    const baseT = toInches(zone.baseboard?.thickness?.value ?? 0);

    const shell = useMemo(
        () => closetShell({ W, H, D, x0, x1, top, baseboard: { h: baseH, t: baseT } }),
        [W, H, D, x0, x1, top, baseH, baseT],
    );

    const [materials] = useState(() => createMaterials());
    useEffect(() => () => materials.dispose(), [materials]);

    const board = finish?.color === "white" ? materials.white : materials.birch;
    const rodMaterial = finish?.rod === "wood" ? materials.dowel : materials.metal;   // every rod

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

    const bays = useMemo(
        () => sections(parts, zone.width.value, toUnits(T)),
        [parts, zone.width.value],
    );

    function pickSection(x, z) {
        // Inside the closet: between the side walls and behind the door opening.
        const inside = x > 0 && x < W && z < D + 0.5;
        const u = toUnits(x);
        const hit = inside && bays.find((s) => u >= s.x0 && u <= s.x1);
        onSelect(hit ? { kind: "section", x0: hit.x0, x1: hit.x1 } : null);
    }

    // The selected shelf or rod gets a drag handle. held is true while it is being dragged,
    // so the camera's idle motion waits.
    const [held, setHeld] = useState(false);

    return (
        <div className="flex h-full flex-col">
            <div className="flex flex-wrap items-center gap-2 p-2">
                <div className="flex-2">
                    <Segmented 
                        label="Walls" 
                        size="small" 
                        className="bg-page whitespace-nowrap" 
                        value={walls} 
                        onChange={setWalls} 
                        options={WALL_VIEWS} 
                    />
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
                    onPointerMissed={() => onSelect(null)}
                >
                    <color attach="background" args={["#1c1b19"]} />
                    <Lights H={H} />
                    <Reflections />

                    <group position={[-W / 2, 0, -D]}>
                        <Room shell={shell} materials={materials} walls={walls} onPick={pickSection} />
                        <Parts 
                            parts={parts}
                            materials={materials}
                            H={H}
                            selectedId={selection?.kind === "part" ? selection.id : null}
                            onSelect={onSelect}
                            board={board}
                            rodMaterial={rodMaterial}
                            flagged={flagged}
                        />
                        <Rails zone={zone} parts={parts} material={board} highlight={materials.highlight} caution={materials.caution} selectedId={selection?.kind === "part" ? selection.id : null} />
                        <Handles parts={parts} selection={selection} H={H} width={zone.width.value} dispatch={dispatch} onHold={setHeld} />

                        <MeasureGuide reading={measuring} W={W} H={H} D={D} />
                        <ObstacleBoxes zone={zone} measuring={measuring} />
                        {walls !== "none" && <StudLines zone={zone} H={H} />}

                        {selection?.kind === "section" && (
                            <mesh position={[toInches(selection.x0 + selection.x1) / 2, H / 2, 0.05]}>
                                <planeGeometry args={[toInches(selection.x1 - selection.x0), H]} />
                                <meshBasicMaterial color="#77b0a3" transparent opacity={0.35} depthWrite={false} toneMapped={false} />
                            </mesh>
                        )}
                        { hasDoors &&
                            <Doors 
                                type={doorType}
                                opening={shell.opening}
                                open={doorsOpen}
                                onToggle={() => setDoorsOpen((isOpen) => !isOpen)}
                                materials={materials}
                                onHover={setOverDoors}
                                onPick={pickSection}
                            />
                        }
                    </group>

                    <CameraRig W={W} H={H} D={D} sway={sway} held={held} />

                </Canvas>
            </div>
        </div>
    )

}