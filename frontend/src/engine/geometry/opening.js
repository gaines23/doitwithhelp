// The door opening along the front of the space, in stored units:
// { x0, x1, top, leftMeasured, rightMeasured }. x0 and x1 are the edges of the opening,
// from the left wall, and top is its height from the floor, or null when it has none yet.
//
// Each edge comes from the return wall on that side. A return wall with no size yet is
// taken to be s.returnGuess wide, which is what the 3D view draws. 0 is a real size: the
// opening starts flush with the side wall. A side is measured only when its size came off
// a tape. The space must have a width.
export function openingRange(zone, s) {
  const opening = zone.opening ?? {}
  const left = opening.left?.value ?? null
  const right = opening.right?.value ?? null
  return {
    x0: left ?? s.returnGuess,
    x1: zone.width.value - (right ?? s.returnGuess),
    top: opening.height?.value ?? null,
    leftMeasured: left !== null && opening.left.source === 'measured',
    rightMeasured: right !== null && opening.right.source === 'measured',
  }
}
