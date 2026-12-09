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

// How each drawer opens: a list of { part, full, open, causes }. `full` is how far the
// drawer comes out with nothing in its way, and `open` is how far it gets, both in stored
// units. `causes` says what is in its way, each { message, measured }, and is empty for a
// drawer with nothing in its way.
//
// Only a drawer that reaches the front wall when it is fully open can be stopped: a
// shallow one in a deep space opens inside the space. A stopped drawer gets as far as the
// front of the space, so `open` is less than `full` unless the drawer has no travel at
// all. TODO(verify): the doors sit further out than the front of the space, so a real
// drawer comes out a little more. As the 3D view draws them, the nearer sliding panel is
// 0.4 in past it and the folded bifold leaves are 2.2 in past it.
//
// Nothing is stopped until the design says what doors the space will have (planned, or
// else current; 'none' is an answer, '' is not) or has anything measured about the
// opening. A cause that rests on a return wall nobody has measured has measured false,
// since the edge of the opening is then a guess.
//
// s holds the settings in stored units. bifoldFold is a ratio, so it comes as it is.
export function drawerReach(items, zone, doors, s, bifoldFold) {
  const type = doors?.planned || doors?.current
  const known = Boolean(type) || isPlainObject(zone.opening)
  const D = zone.depth.value
  const { x0, x1, leftMeasured, rightMeasured } = openingRange(zone, s)
  const bothMeasured = leftMeasured && rightMeasured

  return items.filter(({ part }) => part.type === 'drawer').map(({ part, box: b }) => {
    // The box behind the front is shorter than the drawer by the front and a gap at the back.
    const full = Math.max(0, b.z1 - b.z0 - s.boardT - s.drawerRearGap)
    const causes = []
    // Written as 'not within the space' so a drawer with a size missing is still looked at.
    if (known && !(b.z1 + full <= D)) {
      const behindLeft = b.x0 < x0
      const behindRight = b.x1 > x1
      if (behindLeft) causes.push({ message: RETURN, measured: leftMeasured })
      if (behindRight) causes.push({ message: RETURN, measured: rightMeasured })

      if (type === 'sliding') {
        // Two panels: either half of the opening can be clear, but never the middle. Both
        // sides of each test are doubled, so half the opening stays a whole number.
        const fitsLeft = 2 * b.x1 <= x0 + x1 - 2 * s.slidingOverlap
        const fitsRight = 2 * b.x0 >= x0 + x1 + 2 * s.slidingOverlap
        if (!fitsLeft && !fitsRight) causes.push({ message: SLIDING, measured: bothMeasured })
      } else if (type === 'bifold') {
        // Two leaves fold up at each edge of the opening. A leaf is a quarter of the opening wide.
        const stack = roundHalfUp((x1 - x0) * bifoldFold / 4) + s.bifoldLeafT
        const left = !behindLeft && b.x0 < x0 + stack
        const right = !behindRight && b.x1 > x1 - stack
        if (left || right) causes.push({ message: BIFOLD, measured: bothMeasured })
      }
      // No doors, pocket, hinged and accordion doors leave the whole opening clear, so only
      // the return walls count. TODO(verify): an accordion door folds into a stack at one
      // edge of the opening, which is not modelled. Its size must come from the door maker.
    }
    const open = causes.length > 0 ? Math.max(0, Math.min(full, D - b.z1)) : full
    return { part, full, open, causes }
  })
}

// A drawer that can't be pulled all the way out, because the front wall or an open door
// is in its way. One problem for each cause. A cause that rests on a guess is a warning.
export function doorProblems(items, zone, doors, s, bifoldFold) {
  return drawerReach(items, zone, doors, s, bifoldFold).flatMap(({ part, causes }) => (
    causes.map(({ message, measured }) => (
      problem('door', measured ? 'error' : 'warning', [part], measured ? message : message + UNSURE)
    ))
  ))
}
