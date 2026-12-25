// The boards the board of one build step is joined to at that step: their ids, each once,
// in the order of the step's joints. The 3D view of the instructions draws them in a
// colour of their own, so the piece being put up and what it goes into are told apart
// from everything else that is up. The floor and the walls are no board, so a joint to
// one of those adds nothing.
//
// `plan` is an assembly plan and `at` is the number of the step, from 1. A number that is
// no step's gives none.
export function stepJoined(plan, at) {
    const step = plan.steps[at - 1];
    if (!step) return [];
    const others = plan.joints
        .filter((joint) => step.joints.includes(joint.id))
        .map((joint) => (joint.part === step.part ? joint.to : joint.part))
        .filter((id) => id !== null && id !== step.part);
    return [...new Set(others)];
}