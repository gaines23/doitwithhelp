import { boxesOverlap } from '../geometry/boxes.js'
import { name, plural, problem } from './problem.js'

// Two parts fill the same space. Parts that only touch, such as a shelf between two
// panels, do not overlap. One problem for each pair.
export function overlapProblems(items) {
  const problems = []
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]
      const b = items[j]
      if (!boxesOverlap(a.box, b.box)) continue
      const message = a.part.type === b.part.type
        ? `Two ${plural(a.part)} overlap.`
        : `A ${name(a.part)} and a ${name(b.part)} overlap.`
      problems.push(problem('overlap', 'error', [a.part, b.part], message))
    }
  }
  return problems
}
