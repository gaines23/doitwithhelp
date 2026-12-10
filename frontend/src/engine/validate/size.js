import { name, problem } from './problem.js'

// A part has no size: its right end is not past its left end, or its height or depth is
// zero or less. Such a part overlaps nothing and reaches past no wall, so no other check
// would report it.
export function sizeProblems(items) {
  return items
    .filter(({ box }) => box.x1 <= box.x0 || box.y1 <= box.y0 || box.z1 <= box.z0)
    .map(({ part }) => problem('size', 'error', [part], `A ${name(part)} has no size.`))
}
