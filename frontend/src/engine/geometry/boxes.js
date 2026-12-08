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
