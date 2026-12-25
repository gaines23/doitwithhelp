import { toInches } from '../engine';

// Where one pocket hole is on its board, in stored units. `box` is the board's, and `holes`
// says which end, which face and what `along` is measured from: see pocketHoles in the
// engine. Each of the three settles one of x, y and z.
function holePlace(box, holes, along) {
    const place = { x: 0, y: 0, z: 0 };
    // The end of the board the holes are at.
    if (holes.end === "left") place.x = box.x0;
    if (holes.end === "right") place.x = box.x1;
    if (holes.end === "top") place.y = box.y1;
    if (holes.end === "bottom") place.y = box.y0;
    // How far along, from the back edge or from the bottom edge.
    if (holes.from === "back") place.z = box.z0 + along;
    if (holes.from === "bottom") place.y = box.y0 + along;
    // The face the hole is in.
    if (holes.face === "under") place.y = box.y0;
    if (holes.face === "front") place.z = box.z1;
    if (holes.face === "back") place.z = box.z0;
    if (holes.face === "left") place.x = box.x0;
    if (holes.face === "right") place.x = box.x1;
    return [place.x, place.y, place.z];
}

// The fasteners of one build step, as the 3D view of the instructions marks them: a mark
// for each one that is put in at step `at`.
//   { id, kind, board, position }
//
// - kind      "pocket" for a pocket-hole screw, "socket" for a rod socket, "wall" for a
//             screw through a rail into a stud
// - board     the id of the board the mark is on: the one with the pocket hole, the one a
//             socket is screwed to, or the rail. When that board is drawn somewhere
//             else, as in the exploded view, its marks move with it.
// - position  where the mark is, in inches: [from the left wall, up from the floor, out
//             from the back wall], as the boxes of stepBoxes are measured
// - id        unique among the marks of the plan
//
// `plan` is an assembly plan that has been through the engine's `joinery`, and `at` is the
// number of the step, from 1. A step that puts in no fastener has no marks, and so has a
// number that is no step's, and a plan that has not been through the joinery, but for the
// wall screws of its rails, which the plan has without it.
export function stepMarks(plan, at) {
    const step = plan.steps[at - 1];
    if (!step) return [];
    const boxOf = (id) => plan.nodes.find((node) => node.id === id).box;
    const inches = (place) => place.map(toInches);

    return plan.joints.filter((joint) => step.joints.includes(joint.id)).flatMap((joint) => {
        const holes = joint.holes ?? null;
        const support = joint.support ?? null;
        if (holes !== null) {
            return holes.at.map((along, i) => ({ id: `${joint.id}#${i + 1}`, kind: "pocket", board: holes.board, position: inches(holePlace(boxOf(holes.board), holes, along)) }));
        }
        if (support !== null) {
            const box = boxOf(support.board);
            return [{ id: joint.id, kind: "socket", board: support.board, position: inches([support.face === "right" ? box.x1 : box.x0, support.up, support.out]) }];
        }
        // A rail's wall screws go in through its front face.
        return (joint.fixings ?? []).map((fixing) => ({ id: fixing.id, kind: "wall", board: joint.part, position: inches([fixing.x, fixing.y, boxOf(joint.part).z1]) }));
    });
}