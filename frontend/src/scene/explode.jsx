// How far apart the exploded view pulls the boards: each ends up this many times as far
// from the anchor as it was.
export const SPREAD = 1.25;

// The boxes of stepBoxes pulled apart, so that the places where boards meet can be seen.
// Each box is moved straight away from `anchor`, a point given as a position is, until it
// is `spread` times as far from it as it was. It keeps its size, so two boards that touched
// now have a gap between them. A spread of 1 moves nothing.
export function explode(boxes, anchor, spread = SPREAD) {
    return boxes.map((box) => ({
        ...box,
        position: box.position.map((at, axis) => anchor[axis] + (at - anchor[axis]) * spread),
    }));
}