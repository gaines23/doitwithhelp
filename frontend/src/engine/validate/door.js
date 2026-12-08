import { roundHalfUp } from '../schema.js'
import { openingRange } from '../geometry/opening.js'
import { problem } from './problem.js'

const RETURN = "A drawer is behind the wall beside the door opening and can't open all the way. Move it toward the middle."
const SLIDING = "A drawer is behind the middle of the sliding doors and can't open all the way. Move it to one side, or plan different doors."
const BIFOLD = "A drawer is behind the folded bifold doors and can't open all the way. Move it toward the middle, or plan different doors."
// Added to a warning: the opening was not measured, so the check worked from a guess.
const UNSURE = ' Measure the door opening to be sure.'

function isPlainObject(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x)
}

// A drawer that can't be pulled all the way out, because the front wall or an open door
// is in its way. Only a drawer that reaches the front wall when it is fully open is
// looked at: a shallow one in a deep space opens inside the space.
//
// It runs once the design says what doors the space will have (planned, or else current;
// 'none' is an answer, '' is not) or has anything measured about the opening. Each cause
// that applies gives one problem. A cause that rests on a return wall nobody has measured
// is a warning, since the edge of the opening is then a guess.
//
// s holds the settings in stored units. bifoldFold is a ratio, so it comes as it is.
export function doorProblems(items, zone, doors, s, bifoldFold) {
  const type = doors?.planned || doors?.current
  if (!type && !isPlainObject(zone.opening)) return []

  const D = zone.depth.value
  const { x0, x1, leftMeasured, rightMeasured } = openingRange(zone, s)
  const bothMeasured = leftMeasured && rightMeasured
  const problems = []
  const add = (part, measured, message) => {
    problems.push(problem('door', measured ? 'error' : 'warning', [part], measured ? message : message + UNSURE))
  }

  for (const { part, box: b } of items) {
    if (part.type !== 'drawer') continue
    // The box behind the front is shorter than the drawer by the front and a gap at the back.
    const travel = Math.max(0, b.z1 - b.z0 - s.boardT - s.drawerRearGap)
    if (b.z1 + travel <= D) continue

    const behindLeft = b.x0 < x0
    const behindRight = b.x1 > x1
    if (behindLeft) add(part, leftMeasured, RETURN)
    if (behindRight) add(part, rightMeasured, RETURN)

    if (type === 'sliding') {
      // Two panels: either half of the opening can be clear, but never the middle. Both
      // sides of each test are doubled, so half the opening stays a whole number.
      const fitsLeft = 2 * b.x1 <= x0 + x1 - 2 * s.slidingOverlap
      const fitsRight = 2 * b.x0 >= x0 + x1 + 2 * s.slidingOverlap
      if (!fitsLeft && !fitsRight) add(part, bothMeasured, SLIDING)
    } else if (type === 'bifold') {
      // Two leaves fold up at each edge of the opening. A leaf is a quarter of the opening wide.
      const stack = roundHalfUp((x1 - x0) * bifoldFold / 4) + s.bifoldLeafT
      const left = !behindLeft && b.x0 < x0 + stack
      const right = !behindRight && b.x1 > x1 - stack
      if (left || right) add(part, bothMeasured, BIFOLD)
    }
    // No doors, pocket, hinged and accordion doors leave the whole opening clear, so only
    // the return walls count. TODO(verify): an accordion door folds into a stack at one
    // edge of the opening, which is not modelled. Its size must come from the door maker.
  }
  return problems
}
