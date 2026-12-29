import { lengthText } from '../engine';

// "a", "a and b" or "a, b and c".
function listed(words) {
    if (words.length < 2) return words.join("");
    return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

// "1 screw", "3 screws".
const some = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The ends of a board, in the order they are spoken of, and the end across from each.
const END_ORDER = ["left", "right", "top", "bottom"];
const OPPOSITE = { left: "right", right: "left", top: "bottom", bottom: "top" };

// What a face of a board is called.
const FACE = { under: "underside", front: "front face", back: "back face", left: "left face", right: "right face" };

// Which way each face of a board looks, and which way the edge lies that places on it are
// measured from: x to the right, y up and z out from the back wall.
const LOOKS = { left: [-1, 0, 0], right: [1, 0, 0], under: [0, -1, 0], front: [0, 0, 1], back: [0, 0, -1] };
const TOWARD = { back: [0, 0, -1], bottom: [0, -1, 0] };
// What that edge and the one across from it are called.
const EDGES = { back: { near: "back edge", far: "front edge" }, bottom: { near: "bottom edge", far: "top edge" } };

// How one face of a board is drawn flat, as someone looking straight at that face sees it
// with the edge that is measured from at the bottom of the drawing:
//   { length, width, ends: { left, right }, edges: { near, far } }
// length runs across the drawing and width up it, in stored units. ends says which end of
// the board is at the left of the drawing and which at the right, and edges names its
// bottom edge, `near`, and its top one, `far`. Which end is at the right follows from the
// face and the edge: it is the direction the face's own right hand points. null for a
// face and an edge that do not go together, as the left face of a panel measured from its
// bottom edge, which is no edge of that face's length.
function layOut(box, face, from) {
    const [a, b] = [LOOKS[face], TOWARD[from]];
    // The right of the drawing: the face's direction crossed with the way to the edge.
    const right = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2]];
    const lies = right[0] !== 0;
    if (!lies && right[1] === 0) return null;
    const end = lies ? (right[0] > 0 ? "right" : "left") : (right[1] > 0 ? "top" : "bottom");
    return {
        length: lies ? box.x1 - box.x0 : box.y1 - box.y0,
        width: from === "back" ? box.z1 - box.z0 : box.y1 - box.y0,
        ends: { left: OPPOSITE[end], right: end },
        edges: EDGES[from],
    };
}

// The drawing of the pocket holes drilled in one face of a board: every hole at its
// place, with its distance from the edge it is measured from.
function holesView(node, joints, labelOf) {
    const { face, from } = joints[0].holes;
    const flat = layOut(node.box, face, from);
    if (flat === null) return null;
    const atEnds = joints
        .filter((joint) => joint.holes.end === flat.ends.left || joint.holes.end === flat.ends.right)
        .toSorted((a, b) => END_ORDER.indexOf(a.holes.end) - END_ORDER.indexOf(b.holes.end));
    if (atEnds.length === 0) return null;
    const title = `${node.label}, seen at its ${FACE[face]}`;
    const intoOf = (joint) => labelOf(joint.holes.board === joint.part ? joint.to : joint.part);
    return {
        id: `${node.id}:${face}:${from}`,
        title,
        ...flat,
        marks: atEnds.flatMap((joint) => joint.holes.at.map((across, i) => ({
            id: `${joint.id}#${i + 1}`,
            kind: "pocket",
            along: joint.holes.end === flat.ends.right ? flat.length : 0,
            across,
            lines: [lengthText(across)],
        }))),
        notes: [
            ...atEnds.map((joint) => {
                const n = joint.holes.at.length;
                return `The ${some(n, "pocket hole")} at its ${joint.holes.end} end ${n === 1 ? "is" : "are"} for the ${n === 1 ? "screw" : "screws"} into ${intoOf(joint)}.`;
            }),
            `Each distance is measured from its ${flat.edges.near}, which is at the bottom of the drawing.`,
        ],
        label: `${title}: ${atEnds.map((joint) => `${some(joint.holes.at.length, "pocket hole")} at its ${joint.holes.end} end, ${listed(joint.holes.at.map(lengthText))} from its ${flat.edges.near}`).join("; ")}.`,
    };
}

// The drawing of the face of a board that a rod socket is screwed to, with the middle of
// the socket at its place. Where it goes is told from the floor and the back wall, as the
// step tells it. The mark is drawn where that is on this board. On a board that stands on
// the floor with its back edge at the back wall, the two are the same, and the drawing
// says so. On any other board, a divider on a shelf for one, the words beside the mark
// and the second note give the place on the board itself, from its bottom end and its
// back edge: the floor and the wall are not at its edges.
function socketView(node, joint) {
    const { face, support, up, out } = joint.support;
    const flat = layOut(node.box, face, "back");
    if (flat === null) return null;
    const fromBottom = up - node.box.y0;
    const fromBack = out - node.box.z0;
    const atGround = node.box.y0 === 0 && node.box.z0 === 0;
    const title = `${node.label}, seen at its ${FACE[face]}`;
    const where = `${lengthText(up)} from the floor and ${lengthText(out)} from the back wall`;
    return {
        id: `${node.id}:${face}:${joint.id}`,
        title,
        ...flat,
        marks: [{
            id: joint.id,
            kind: "socket",
            along: flat.ends.right === "top" ? fromBottom : flat.length - fromBottom,
            across: fromBack,
            lines: atGround
                ? [`${lengthText(up)} from the floor`, `${lengthText(out)} from the back wall`]
                : [`${lengthText(fromBottom)} from its bottom end`, `${lengthText(fromBack)} from its ${flat.edges.near}`],
        }],
        notes: [
            `The middle of the ${support} rod socket goes ${where}.`,
            atGround
                ? `The floor is at its bottom end, and the back wall is at its ${flat.edges.near}, which is at the bottom of the drawing.`
                : `On this board that is ${lengthText(fromBottom)} from its bottom end and ${lengthText(fromBack)} from its ${flat.edges.near}, which is at the bottom of the drawing.`,
        ],
        label: `${title}: the middle of the ${support} rod socket, ${where}.`,
    };
}

// The flat drawings for each build step, one list for each step of the plan, in the order
// to build in. A drawing shows one face of one board, as someone looking straight at that
// face sees it, with what the step puts in it:
//   { id, title, length, width, ends, edges, marks, notes, label }
//
// - id       unique among the drawings of the step
// - title    which board and which face: "Panel 3, seen at its right face"
// - length, width, ends, edges   how the face is drawn: see layOut
// - marks    what is put in the face, each { id, kind, along, across, lines }. kind is
//            "pocket" for a pocket hole and "socket" for a rod socket. along is how far it
//            is from the left of the drawing and across how far up from the bottom of it,
//            in stored units. A pocket hole is at an end of the board, so its along is 0
//            or the length. lines are the words drawn beside it: its distance, or for a
//            socket its two distances.
// - notes    sentences shown under the drawing: what the holes are for, and which edge
//            the distances are measured from
// - label    the whole drawing in one sentence, for a reader who cannot see it
//
// A step has a drawing of its own board for the pocket holes drilled in it before it goes
// up, and for a rod one of each board a socket is screwed to, the closed one first. A
// step that drills nothing and has no socket has none: the top shelf, which is screwed
// through holes drilled before. The wall screws of a rail are not drawn: they go in where
// the studs are, once the rail is on the wall.
//
// `plan` is an assembly plan that has been through the engine's `joinery`. One that has
// not has nothing to draw. Nothing in the result is an object of the plan's.
export function pieceViews(plan) {
    const nodes = new Map(plan.nodes.map((node) => [node.id, node]));
    const labelOf = (id) => nodes.get(id).label;
    const drilled = plan.joints.filter((joint) => (joint.holes ?? null) !== null);

    return plan.steps.map((step) => {
        // The holes of this board, by the face they are in and the edge they are measured from.
        const mine = drilled.filter((joint) => joint.holes.board === step.part);
        const faces = [...new Set(mine.map((joint) => `${joint.holes.face}:${joint.holes.from}`))];
        const holes = faces.map((key) => holesView(nodes.get(step.part), mine.filter((joint) => `${joint.holes.face}:${joint.holes.from}` === key), labelOf));
        const sockets = plan.joints
            .filter((joint) => step.joints.includes(joint.id) && (joint.support ?? null) !== null)
            .toSorted((a, b) => (a.support.support === b.support.support ? 0 : a.support.support === "closed" ? -1 : 1))
            .map((joint) => socketView(nodes.get(joint.support.board), joint));
        return [...holes, ...sockets].filter((view) => view !== null);
    });
}

// The stretches of a drawing's length that are drawn, in stored units from its left:
// [{ from, to }], in order. A long board is not drawn whole. A board with pocket holes, or
// with no mark, is drawn as its two ends, each as far in as three quarters of its width,
// with a break between them. A board with only a socket is drawn as the place around the
// socket, the whole width to either side, to leave room for its words: its ends are drawn
// only if that reaches them. So no drawing is much wider than another. Stretches that meet
// are one, so a short board is drawn whole, as one stretch.
export function viewStretches(view) {
    const reach = view.width * 0.75;
    const around = (mark) => (mark.kind === "socket" ? view.width : reach);
    const clip = (at) => Math.min(view.length, Math.max(0, at));
    const socketsOnly = view.marks.length > 0 && view.marks.every((mark) => mark.kind === "socket");
    const ends = socketsOnly ? [] : [[0, reach], [view.length - reach, view.length]];
    const wanted = [...ends, ...view.marks.map((mark) => [mark.along - around(mark), mark.along + around(mark)])]
        .map(([from, to]) => ({ from: clip(from), to: clip(to) }))
        .toSorted((a, b) => a.from - b.from);
    const stretches = [];
    for (const each of wanted) {
        const last = stretches[stretches.length - 1];
        if (last && each.from <= last.to) last.to = Math.max(last.to, each.to);
        else stretches.push({ ...each });
    }
    return stretches;
}