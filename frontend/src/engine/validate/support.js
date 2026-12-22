import { overlapsZ } from '../geometry/boxes.js'
import { name, problem } from './problem.js'

// Each end of a shelf or rod must be held by a side wall, a panel or a divider.
//
// A board (panel or divider) holds an end that meets its face, when the board covers the
// part's full height there. It also holds a shelf end that rests on its top edge.
// Shelves that meet end to end at the same height, the same depth and the same distance
// from the back wall are one board, so each holds the other's end: the halves of a split
// shelf are held at their outer ends. Halves at different heights, or of different
// depths, are two boards, and their inner ends are not held. The cut list has the same
// rule (materials/boards.js).
export function supportProblems(items, zone) {
  const boards = items.filter(({ part }) => part.type === 'panel' || part.type === 'divider')
  const shelves = items.filter(({ part }) => part.type === 'shelf')
  const problems = []

  for (const { part, box } of items) {
    if (part.type !== 'shelf' && part.type !== 'rod') continue
    const isShelf = part.type === 'shelf'

    for (const end of ['left', 'right']) {
      const left = end === 'left'
      const x = left ? box.x0 : box.x1
      const held = (left ? x === 0 : x === zone.W)
        || boards.some((board) => holds(board.box, box, x, left, isShelf))
        || (isShelf && shelves.some((other) => other.part !== part && meets(other.box, box, left)))
      if (!held) {
        const message = `The ${end} end of a ${name(part)} isn't held by a panel, a divider or a wall.`
        problems.push(problem('support', 'error', [part], message))
      }
    }
  }
  return problems
}

// Whether a board holds the end at x of a shelf or rod with box b.
export function holds(board, b, x, left, isShelf) {
  // A shelf needs some of the board behind it. A rod's whole end must land on the board.
  const deepEnough = isShelf ? overlapsZ(board, b) : board.z0 <= b.z0 && b.z1 <= board.z1
  if (!deepEnough) return false

  const onFace = (left ? board.x1 === x : board.x0 === x) && board.y0 <= b.y0 && b.y1 <= board.y1
  const onTop = isShelf && board.y1 === b.y0 && (left ? board.x0 <= x && x < board.x1 : board.x0 < x && x <= board.x1)
  return onFace || onTop
}

// Whether another shelf carries on from this end as the same board.
function meets(other, b, left) {
  return other.y1 === b.y1 && (left ? other.x1 === b.x0 : other.x0 === b.x1) && other.z0 === b.z0 && other.z1 === b.z1
}

// The ends of shelves and rods that only a side wall holds: [{ part, end }], where end is
// 'left' or 'right'. An end at a wall that a board standing there holds, such as a shelf
// lying on top of a panel, is not one. In the order of the parts, left before right.
export function wallHeldEnds(items, zone) {
  const boards = items.filter(({ part }) => part.type === 'panel' || part.type === 'divider')
  const ends = []
  for (const { part, box } of items) {
    if (part.type !== 'shelf' && part.type !== 'rod') continue
    const isShelf = part.type === 'shelf'
    for (const end of ['left', 'right']) {
      const left = end === 'left'
      const x = left ? box.x0 : box.x1
      const atWall = left ? x === 0 : x === zone.W
      if (atWall && !boards.some((board) => holds(board.box, box, x, left, isShelf))) ends.push({ part, end })
    }
  }
  return ends
}

// What the warning says, for each side wall. Fixed text: the editor tells one problem
// from another by its message.
const WALL_MESSAGES = {
  left: 'A shelf or rod end at the left wall is held only by the wall. The cut list has no board or fixings for it.',
  right: 'A shelf or rod end at the right wall is held only by the wall. The cut list has no board or fixings for it.',
}

// An end that only a side wall holds has nothing under it that goes to the floor, and the
// cut list has no board or fixing for it. One warning for each side wall that has such an
// end, naming every part with one there. A warning, not an error: the design can still be
// edited, and every design saved before the layouts stood a panel at each wall has them.
export function wallProblems(items, zone) {
  const ends = wallHeldEnds(items, zone)
  return ['left', 'right'].flatMap((end) => {
    const parts = ends.filter((each) => each.end === end).map((each) => each.part)
    return parts.length > 0 ? [problem('wall', 'warning', parts, WALL_MESSAGES[end])] : []
  })
}