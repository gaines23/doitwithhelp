import { overlapsX, overlapsZ } from '../geometry/boxes.js'
import { problem } from './problem.js'

const BASES = ['kick', 'shelf', 'drawer']

// A drawer must sit on a toe kick, a shelf or another drawer. Only the lowest drawer of
// a stack is reported: the drawers above it sit on it.
export function baseProblems(items) {
  const problems = []
  for (const { part, box } of items) {
    if (part.type !== 'drawer') continue
    const seated = items.some((under) => (
      under.part !== part && BASES.includes(under.part.type)
      && under.box.y1 === box.y0 && overlapsX(under.box, box) && overlapsZ(under.box, box)
    ))
    if (!seated) {
      problems.push(problem('base', 'error', [part], 'A drawer has no toe kick, shelf or drawer under it.'))
    }
  }
  return problems
}
