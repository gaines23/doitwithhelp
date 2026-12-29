import { boxesTouch } from '../geometry/boxes.js'
import { holds } from '../validate/support.js'

// The joints of the assembly graph: its edges. A joint says that one board is held by
// another, or by the floor or a wall:
//   { id, kind, part, to, ground, end, method, tools }
//
// - part is the id of the node that is held. Exactly one of `to` and `ground` says what
//   holds it: `to` is the id of another node, and `ground` is 'floor', 'back_wall',
//   'left_wall' or 'right_wall'. The other one is null.
// - kind is how the two meet, and `end` is the end of `part` that the joint is at, 'left'
//   or 'right', or null for a kind that is not at an end.
// - id reads as what is joined to what: "shelf-1.left>panel-1", "shelf-5>panel-1". It is
//   a name, not something to keep: it is made of node ids, and a rail's id, like the id
//   of a split shelf, can change when the design does.
// - method and tools say how the joint is made. They are null and [] here: methods.jsx
//   chooses them, and joinery.jsx adds where the holes and the supports go.

// The boards and rods that run from side to side, and the boards that stand.
const LYING = ['shelf', 'rod', 'rail', 'kick']
const STANDING = ['panel', 'divider']

// The joints between boards, one for each pair of nodes that touch in a way that holds
// one to the other:
//   'end_on_face'  the end of a shelf, a rod, a rail or a toe kick on the face of a panel
//                  or a divider. `end` says which end.
//   'on_top'       a shelf lying on the top of a panel, a divider or a rail, at its end
//                  or anywhere along it. The shelf is the one held. Where nothing holds
//                  the board under it, the joint is still made this way round here, and
//                  the plan may then read it the other way: see hungJoints in loose.jsx.
//   'stands_on'    a divider standing on a shelf
// Boards that touch in any other way are not joined: a rod against a shelf, a shelf on
// a shelf or on a toe kick, shelves that meet end to end, a divider on a divider or on
// the edge of a toe kick.
//
// In the order of the nodes: by the board that is held, then by the board that holds it.
// `nodes` are assemblyNodes', and their ids must differ: a joint names its boards by id.
// The design must have no support error: an end that only partly meets a face, and a
// shelf that only partly covers a top, are joints here.
export function boardJoints(nodes) {
  const joints = []
  for (const part of nodes) {
    for (const to of nodes) {
      const touch = part === to ? null : boxesTouch(part.box, to.box)
      const kind = touch === null ? null : kindOf(part, to, touch)
      if (kind !== null) joints.push(joint(kind, part, to, null, kind === 'end_on_face' ? touch.side : null))
    }
  }
  return joints
}

// The kind of joint that holds `part` to `to`, or null when the way they touch is no
// joint. `touch` is boxesTouch(part.box, to.box): the side of `part` that `to` is on.
function kindOf(part, to, touch) {
  if (touch.axis === 'x') return LYING.includes(part.type) && STANDING.includes(to.type) ? 'end_on_face' : null
  if (touch.axis !== 'y' || touch.side !== 'below') return null
  if (part.type === 'shelf' && (STANDING.includes(to.type) || to.type === 'rail')) return 'on_top'
  if (part.type === 'divider' && to.type === 'shelf') return 'stands_on'
  return null
}

// One joint. `to` is the node that holds `part`, or null when `ground` does.
function joint(kind, part, to, ground, end) {
  return {
    id: `${part.id}${end === null ? '' : `.${end}`}>${to === null ? ground : to.id}`,
    kind,
    part: part.id,
    to: to === null ? null : to.id,
    ground,
    end,
    method: null,
    tools: [],
  }
}

// The joints to the floor and the walls:
//   'on_floor'      a panel, a divider or a toe kick standing on the floor
//   'at_back_wall'  a rail: it is fixed to the back wall, whether or not a stud is marked
//                   behind it
//   'end_at_wall'   the end of a shelf or a rod at a side wall, with no panel or divider
//                   there that holds it: only the wall does. `end` says which end, and
//                   `ground` is 'left_wall' or 'right_wall'.
// A board that only touches a wall is not joined to it. Most boards stand against the
// back wall, and the end of a shelf that lies on a panel standing at a side wall is held
// by the panel. The end of a rail or of a toe kick at a side wall is no joint either.
//
// In the order of the nodes, and for one shelf or rod the left end before the right.
// `W` is the width of the space in stored units. The ends are the ones the cut list
// names as held only by a wall, by the same rule: see wallEnds in materials/boards.js.
export function groundJoints(nodes, W) {
  const standing = nodes.filter((node) => STANDING.includes(node.type))
  const joints = []
  for (const node of nodes) {
    const b = node.box
    const stands = STANDING.includes(node.type) || node.type === 'kick'
    if (stands && b.y0 === 0) joints.push(joint('on_floor', node, null, 'floor', null))
    if (node.type === 'rail') joints.push(joint('at_back_wall', node, null, 'back_wall', null))
    if (node.type !== 'shelf' && node.type !== 'rod') continue

    for (const end of ['left', 'right']) {
      const left = end === 'left'
      const x = left ? b.x0 : b.x1
      const atWall = left ? x === 0 : x === W
      const held = standing.some((board) => holds(board.box, b, x, left, node.type === 'shelf'))
      if (atWall && !held) joints.push(joint('end_at_wall', node, null, `${end}_wall`, end))
    }
  }
  return joints
}