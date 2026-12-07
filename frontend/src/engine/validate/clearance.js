import { overlapsX } from '../geometry/boxes.js'
import { problem } from './problem.js'

const UNDER = ['shelf', 'drawer', 'rod']

// A rod needs room for clothes under it. The room is measured from the rod's centre line
// down to the highest shelf, drawer or rod below it, or to the floor. Depth is not
// compared: clothes hang well in front of and behind the rod. A warning, not an error:
// a low rod can still be built.
//
// hangMin is in stored units; hangMinInches is the same limit as the message shows it.
export function clearanceProblems(items, hangMin, hangMinInches) {
  const problems = []
  for (const { part, box } of items) {
    if (part.type !== 'rod') continue
    let top = 0        // the floor
    let below = null
    for (const item of items) {
      if (item.part === part || !UNDER.includes(item.part.type)) continue
      if (!overlapsX(item.box, box) || item.box.y1 > part.y) continue   // beside or above the rod
      if (item.box.y1 > top) { top = item.box.y1; below = item.part }
    }
    if (part.y - top < hangMin) {
      const message = `A rod has less than ${hangMinInches} in of hanging room under it.`
      problems.push(problem('clearance', 'warning', below ? [part, below] : [part], message))
    }
  }
  return problems
}
