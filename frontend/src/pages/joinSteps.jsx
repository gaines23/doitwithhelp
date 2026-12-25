// The ends of a board, in the order a page lists them.
const END_ORDER = ["left", "right", "top", "bottom"];

// How the board of each build step is joined, as rows a page shows: one for each step of
// the plan, in the order to build in.
//   { id, drill, drive, supports }
//
// - id        the board's, as on the row buildSteps gives for the same step
// - drill     the pocket holes to drill in this board while it lies flat, before it goes
//             up: one entry for each of its ends that has holes.
//               { end, face, from, at, into }
//             end, face, from and at are the engine's: see pocketHoles. `into` is the label
//             of the board the screws through these holes will go into. That board may
//             come many steps later: a panel is drilled at its top for a shelf that lies
//             on it.
// - drive     the pocket-hole screws to drive at this step, now that both boards are up:
//               { board, end, into, count, screw }
//             board is the label of the board whose holes they go through, and end says
//             which of its ends. into is the label of the board they go into. count is
//             how many, and screw is what the screw is called.
// - supports  for a rod, the supports to screw on before it is hung, the closed one first:
//               { board, face, support, screws, up, out, screw }
//             board is the label of the board the support goes on. The rest is the
//             engine's: see rodSupport.
//
// `plan` is an assembly plan that has been through the engine's `joinery`. A plan that
// has not has no joinery to show, so every list is empty. Nothing in the result is an
// object of the plan's.
export function joinSteps(plan) {
    const labelOf = (id) => plan.nodes.find((node) => node.id === id).label;
    const byEnd = (a, b) => END_ORDER.indexOf(a.end) - END_ORDER.indexOf(b.end);
    const drilled = plan.joints.filter((joint) => (joint.holes ?? null) !== null);

    return plan.steps.map((step) => {
        const mine = plan.joints.filter((joint) => step.joints.includes(joint.id));
        return {
            id: step.part,
            drill: drilled
                .filter((joint) => joint.holes.board === step.part)
                .map((joint) => ({
                    end: joint.holes.end,
                    face: joint.holes.face,
                    from: joint.holes.from,
                    at: [...joint.holes.at],
                    into: labelOf(joint.holes.board === joint.part ? joint.to : joint.part),
                }))
                .toSorted(byEnd),
            drive: mine
                .filter((joint) => (joint.holes ?? null) !== null)
                .map((joint) => ({
                    board: labelOf(joint.holes.board),
                    end: joint.holes.end,
                    into: labelOf(joint.holes.board === joint.part ? joint.to : joint.part),
                    count: joint.holes.at.length,
                    screw: joint.holes.screw,
                })),
            supports: mine
                .filter((joint) => (joint.support ?? null) !== null)
                .map((joint) => ({ ...joint.support, board: labelOf(joint.support.board) }))
                .toSorted((a, b) => (a.support === b.support ? 0 : a.support === "closed" ? -1 : 1)),
        };
    });
}