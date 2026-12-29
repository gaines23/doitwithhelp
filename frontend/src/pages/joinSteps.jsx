// The ends of a board, in the order a page lists them.
const END_ORDER = ["left", "right", "top", "bottom"];

// How the board of each build step is joined, as rows a page shows: one for each step of
// the plan, in the order to build in.
//   { id, drill, drive, supports, bare }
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
//             how many, and screw is what the screw is called. They are the screws of
//             the joints the plan makes at this step. So a board that hangs under a
//             shelf has here the screws through the holes at its own top, up into the
//             shelf, and the step of the shelf, which comes first, does not.
// - supports  for a rod, the supports to screw on before it is hung, the closed one first:
//               { board, face, support, screws, up, out, screw }
//             board is the label of the board the support goes on. The rest is the
//             engine's: see rodSupport.
// - bare      the joints of this step that pocket-hole screws should make, but that have
//             no hole: the place where the two boards meet is too small for one.
//               { end, to }
//             end is the end of this board the joint is at, or null, and to is the label
//             of the other board. No screw joins the two there, so such a joint is in
//             neither `drill` nor `drive`, here or on the row of the other board. The
//             engine's 'no_room' note says so on the step of the board that would have
//             been drilled.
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
            bare: mine
                .filter((joint) => joint.method === "pocket_screws" && (joint.holes ?? null) === null)
                .map((joint) => ({ end: joint.end, to: labelOf(joint.part === step.part ? joint.to : joint.part) })),
        };
    });
}