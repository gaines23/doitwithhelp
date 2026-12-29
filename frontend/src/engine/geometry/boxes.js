// The box each part fills, in stored units: { x0, x1, y0, y1, z0, z1 }.
// s holds the board thickness (boardT) and the rod radius (rodR), in stored units.
// A rod is treated as the square box around it. Returns null for a type it does not know.
export function box(part, s) {
  const t = s.boardT
  const r = s.rodR
  switch (part.type) {
    case 'panel':
      return { x0: part.x, x1: part.x + t, y0: 0, y1: part.h, z0: part.z, z1: part.z + part.d }
    case 'divider':
      return { x0: part.x, x1: part.x + t, y0: part.y0, y1: part.y0 + part.h, z0: part.z, z1: part.z + part.d }
    case 'shelf':
      return { x0: part.x0, x1: part.x1, y0: part.y - t, y1: part.y, z0: part.z, z1: part.z + part.d }
    case 'drawer':
      return { x0: part.x0, x1: part.x1, y0: part.y0, y1: part.y0 + part.h, z0: part.z, z1: part.z + part.d }
    case 'kick':
      return { x0: part.x0, x1: part.x1, y0: 0, y1: part.h, z0: part.z, z1: part.z + t }
    case 'rod':
      return { x0: part.x0, x1: part.x1, y0: part.y - r, y1: part.y + r, z0: part.z - r, z1: part.z + r }
    default:
      return null
  }
}

// Whether two spans share any length. Spans that only touch do not.
export function spansOverlap(a0, a1, b0, b1) {
  return a0 < b1 && b0 < a1
}

export function overlapsX(a, b) {
  return spansOverlap(a.x0, a.x1, b.x0, b.x1)
}

export function overlapsZ(a, b) {
  return spansOverlap(a.z0, a.z1, b.z0, b.z1)
}

// Whether two boxes share any volume. Boxes that only touch do not.
export function boxesOverlap(a, b) {
  return overlapsX(a, b) && spansOverlap(a.y0, a.y1, b.y0, b.y1) && overlapsZ(a, b)
}

// How two boxes touch, or null when they do not. Two boxes touch when a face of one lies
// on a face of the other: they end at the same place on one axis and share some length on
// each of the other two. Boxes that meet only along an edge or at a corner do not touch,
// and neither do boxes that share any volume.
// The answer is { axis, side }: the axis the two faces are square to, and the side of `a`
// that `b` is on.
//   x: 'left' or 'right'    y: 'below' or 'above'    z: 'back' or 'front'
// z is the distance from the back wall, so 'back' is the side nearer the back wall.
export function boxesTouch(a, b) {
  const overX = overlapsX(a, b)
  const overY = spansOverlap(a.y0, a.y1, b.y0, b.y1)
  const overZ = overlapsZ(a, b)

  if (overY && overZ) {
    if (a.x1 === b.x0) return { axis: 'x', side: 'right' }
    if (b.x1 === a.x0) return { axis: 'x', side: 'left' }
  }
  if (overX && overZ) {
    if (a.y1 === b.y0) return { axis: 'y', side: 'above' }
    if (b.y1 === a.y0) return { axis: 'y', side: 'below' }
  }
  if (overX && overY) {
    if (a.z1 === b.z0) return { axis: 'z', side: 'front' }
    if (b.z1 === a.z0) return { axis: 'z', side: 'back' }
  }
  return null
}