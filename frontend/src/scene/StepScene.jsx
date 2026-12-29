import { useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { toInches } from '../engine';
import { Button, Text } from '../ui/ui';
import { closetShell } from './shells/closet.jsx';
import Room from './Room';
import Lights from './Lights.jsx';
import Reflections from './Reflections.jsx';
import CameraRig from './CameraRig.jsx';
import StepBoards from './StepBoards.jsx';
import { SPREAD } from './explode';
import { createMaterials } from './materials';

// A click on a wall does nothing here. A click on a board goes to its step: see StepBoards.
const noPick = () => {};

// The 3D view of the instructions: the room, and the build as far as step `at`. zone and
// finish are the design's, as stored, and `steps` are the rows of buildSteps. It is the
// editor's Scene with less in it: the same room, lights and camera, with StepBoards where
// the editor draws its parts. The view can be turned and zoomed. Nothing in it can be changed.
// A click on a board calls onStep with the number of the step that puts it up. A button
// over the view shows the boards still to come, drawn faint, and hides them again. Another
// pulls the boards apart, so the places where they meet can be seen, and puts them together.
// The board of the current step slides into its place, unless the device asks for less motion,
// and a third button plays that slide again.
// `joined` are the ids of the boards the board of this step is joined to, as stepJoined
// gives them: they are drawn in blue. A line under the buttons says what the colours and
// the dots are. The words of the step name the same boards, so the colours are never the
// only way to tell them.
export default function StepScene({ zone, finish, steps, at, marks, joined, onStep }) {
    const W = toInches(zone.width.value);
    const H = toInches(zone.height.value);
    const D = toInches(zone.depth.value);
    const baseH = toInches(zone.baseboard?.height?.value ?? 0);
    const baseT = toInches(zone.baseboard?.thickness?.value ?? 0);

    // The room. The wall the doors are in is never drawn here (see `walls` below), so the
    // door opening is left as the shell makes it.
    const shell = useMemo(
        () => closetShell({ W, H, D, baseboard: { h: baseH, t: baseT } }),
        [W, H, D, baseH, baseT],
    );

    // Made once, and thrown away when the view goes.
    const [materials] = useState(() => createMaterials());
    useEffect(() => () => materials.dispose(), [materials]);

    const board = finish?.color === "white" ? materials.white : materials.birch;
    const rodMaterial = finish?.rod === "wood" ? materials.dowel : materials.metal;

    // Whether the pointer is over a board, which can be clicked.
    const [overBoard, setOverBoard] = useState(false);
    // Whether the boards still to come are drawn, faint. Off when the view opens.
    const [ghost, setGhost] = useState(false);
    // Whether the boards are drawn pulled apart. They are pulled away from the floor at the
    // middle of the back wall: up, forward, and out to each side.
    const [apart, setApart] = useState(false);
    const anchor = apart ? [W / 2, 0, 0] : undefined;
    // Pulled apart, the picture is wider and taller, so the camera is told a bigger size to fit.
    const fit = apart ? SPREAD : 1;
    // Whether the reader's device asks for less motion: then no board slides. Read once, when
    // the view opens.
    const [still] = useState(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
    // How many times the reader has asked for the slide again. A new number starts it over.
    const [run, setRun] = useState(0);

    return (
        // The buttons, then the canvas in all the height that is left.
        <div className="flex h-full flex-col">
            <div className="flex flex-wrap justify-end gap-2 p-2">
                {/* Nothing slides for a reader who asked for less motion, so there is nothing to play. */}
                {!still && (
                    <Button variant="secondary" size="small" onClick={() => setRun(run + 1)}>
                        Play again
                    </Button>
                )}
                <Button variant="secondary" size="small" onClick={() => setGhost(!ghost)}>
                    {ghost ? "Hide the finished design" : "Show the finished design"}
                </Button>
                <Button variant="secondary" size="small" onClick={() => setApart(!apart)}>
                    {apart ? "Put the boards together" : "Pull the boards apart"}
                </Button>
            </div>
            <Text small className="px-2 pb-1 text-right text-muted">
                Green: the piece of this step. Blue: the boards that hold it. Dots: its screws and sockets.
            </Text>
            <div className="min-h-0 flex-1">
                <Canvas
                    camera={{ position: [0, 65, 145], fov: 40, near: 1, far: 3000 }}
                    shadows="percentage"
                    gl={{ toneMappingExposure: 1.15 }}
                    style={{ cursor: overBoard ? "pointer" : "grab" }}
                >
                    <color attach="background" args={["#1c1b19"]} />
                    <Lights H={H} />
                    <Reflections />

                    {/* Moved so that 0, 0, 0 inside the group is the floor at the back left corner
                        of the room. The boxes of the steps are measured from there: x from the left
                        wall, y up from the floor, z out from the back wall. */}
                    <group position={[-W / 2, 0, -D]}>
                        {/* "some": a wall that stands between the camera and the boards is not drawn.
                            "none": only the floor is. Pulled apart, the boards go out past the walls. */}
                        <Room shell={shell} materials={materials} walls={apart ? "none" : "some"} onPick={noPick} />
                        <StepBoards steps={steps} at={at} material={board} rodMaterial={rodMaterial} highlight={materials.highlight} ghost={ghost} anchor={anchor} run={run} still={still} marks={marks} joined={joined} joinedMaterial={materials.joined} onPick={onStep} onHover={setOverBoard} />
                    </group>

                    {/* No idle motion: the view stays where the reader leaves it. */}
                    <CameraRig W={W * fit} H={H * fit} D={D} sway={false} held={false} />
                </Canvas>
            </div>
        </div>
    );
}