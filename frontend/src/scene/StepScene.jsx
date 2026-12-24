import { useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { toInches } from '../engine';
import { closetShell } from './shells/closet.jsx';
import Room from './Room';
import Lights from './Lights.jsx';
import Reflections from './Reflections.jsx';
import CameraRig from './CameraRig.jsx';
import StepBoards from './StepBoards.jsx';
import { createMaterials } from './materials';

// A click on a wall does nothing here.
const noPick = () => {};

// The 3D view of the instructions: the room, and the build as far as step `at`. zone and
// finish are the design's, as stored, and `steps` are the rows of buildSteps. It is the
// editor's Scene with less in it: the same room, lights and camera, with StepBoards where
// the editor draws its parts. The view can be turned and zoomed. Nothing in it can be changed.
export default function StepScene({ zone, finish, steps, at }) {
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

    return (
        <Canvas
            camera={{ position: [0, 65, 145], fov: 40, near: 1, far: 3000 }}
            shadows="percentage"
            gl={{ toneMappingExposure: 1.15 }}
            style={{ cursor: "grab" }}
        >
            <color attach="background" args={["#1c1b19"]} />
            <Lights H={H} />
            <Reflections />

            {/* Moved so that 0, 0, 0 inside the group is the floor at the back left corner
                of the room. The boxes of the steps are measured from there: x from the left
                wall, y up from the floor, z out from the back wall. */}
            <group position={[-W / 2, 0, -D]}>
                {/* "some": a wall that stands between the camera and the boards is not drawn. */}
                <Room shell={shell} materials={materials} walls="some" onPick={noPick} />
                <StepBoards steps={steps} at={at} material={board} rodMaterial={rodMaterial} highlight={materials.highlight} />
            </group>

            {/* No idle motion: the view stays where the reader leaves it. */}
            <CameraRig W={W} H={H} D={D} sway={false} held={false} />
        </Canvas>
    );
}