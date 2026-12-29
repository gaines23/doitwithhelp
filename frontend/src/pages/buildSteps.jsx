// The engine's assembly plan as the rows a page of build steps shows: { above, steps, stuck }.
//
// - above: the messages of what the steps do not cover that is about no one board, in the
//   plan's order. A page shows them once, above the steps.
// - steps: one row for each step of the plan, in the order to build in:
//   { n, id, label, type, phase, length, width, thickness, box, meets, after, notes }
//     n       the number of the step, from 1
//     id, label, type   the board's: "shelf-1", "Shelf 1", "shelf"
//     phase   the part of the build the step belongs to: "frame", "shelves" or "rods"
//     length, width, thickness   the size to cut the board at, in stored units. A rod has
//             a length only: the other two are null.
//     box     the space the board fills when it is in place, in stored units
//     meets   what holds the board: one for each joint made at this step, in the plan's
//             order. See `meet` below. A board that hangs under a shelf is held by that
//             shelf: the plan makes the joint between the two at the step of the hanging
//             board, after the shelf's, and the row names the shelf.
//     after   the labels of the boards that must be up before this one
//     notes   the messages of what the steps do not cover that name this board, in the
//             plan's order
// - stuck: the labels of the boards the plan has no step for. The engine expects none.
//
// `plan` is what the engine's assemblyPlan resolved to. A plan that is not ready has no
// steps: a page shows its blockers. Nothing in the result is an object of the plan's.
export function buildSteps(plan) {
    const nodes = new Map(plan.nodes.map((node) => [node.id, node]));
    const joints = new Map(plan.joints.map((joint) => [joint.id, joint]));
    const labelOf = (id) => nodes.get(id).label;

    const steps = plan.steps.map((step, i) => {
        const node = nodes.get(step.part);
        return {
            n: i + 1,
            id: node.id,
            label: node.label,
            type: node.type,
            phase: step.phase,
            length: node.length,
            width: node.width,
            thickness: node.thickness,
            box: { ...node.box },
            meets: step.joints.map((id) => meet(joints.get(id), node.id, labelOf)),
            after: step.after.map(labelOf),
            notes: plan.notCovered.filter((entry) => entry.nodes.includes(node.id)).map((entry) => entry.message),
        };
    });
    const above = plan.notCovered.filter((entry) => entry.nodes.length === 0).map((entry) => entry.message);
    return { above, steps, stuck: plan.stuck.map(labelOf) };
}

// One joint as a row: { kind, end, to, ground, studs, screws, screw }.
//   kind    how the two meet, as the engine names it: "end_on_face", "on_top" and so on.
//           One kind is made here, "hangs_under": the engine's joint says that a shelf
//           lies on the top of this board, and it is made at this board's step, so the
//           shelf is up already and this board is hung under it.
//   end     the end of the board the joint is at, "left" or "right", or null
//   to      the label of the board that holds it, or null when `ground` does. For
//           "hangs_under" it is the shelf the board hangs under.
//   ground  "floor", "back_wall", "left_wall" or "right_wall", or null
//   studs   where a rail is screwed to the back wall: the place of each found stud a
//           screw goes into, from the left wall, left to right, in stored units
//   screws  how many screws go into each of those studs, or null while that is not chosen
//   screw   what the wall screw is called, or null while that is not chosen
// The last three are for a rail's joint to the back wall. With no found stud to screw
// into, and on every other joint, they are [], null and null: a screw is named only
// where one has a place. `id` is the id of the board of the step: a joint made at the step
// of the board it names as `to` is one that board hangs by.
function meet(joint, id, labelOf) {
    const fixings = joint.fixings ?? [];
    const hangs = joint.to === id;
    const other = hangs ? joint.part : joint.to;
    return {
        kind: hangs ? "hangs_under" : joint.kind,
        end: joint.end,
        to: other === null ? null : labelOf(other),
        ground: joint.ground,
        studs: fixings.map((fixing) => fixing.x),
        screws: fixings.length > 0 ? fixings[0].screws : null,
        screw: fixings.length > 0 ? joint.screw : null,
    };
}