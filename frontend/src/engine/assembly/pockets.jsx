import { holePositions, JOINT_DEFAULTS } from './holes.jsx'

// What a lying board's holes are in, by its type: the face that is seen least. A rail's
// back is on the wall, so its holes are in its front.
const LYING_FACE = { shelf: 'under', rail: 'front', kick: 'back' }

// How much of one axis two boxes share: where the shared part starts, and how long it is.
function shared(a, b, axis) {
  const from = Math.max(a[`${axis}0`], b[`${axis}0`])
  return { from, length: Math.min(a[`${axis}1`], b[`${axis}1`]) - from }
}

// Where the pocket holes of one joint are drilled, or null for a joint that is made another
// way:
//   { board, end, face, from, at }
//
// - board is the id of the board that is drilled. It is the one whose end meets the
//   other's face: a shelf, a rail or a toe kick at a panel, a divider on a shelf, and the
//   panel or divider under a shelf that lies on its top.
// - end says which end of that board the holes are at: 'left' or 'right' for a board that
//   lies, 'top' or 'bottom' for one that stands.
// - face says which of its faces they are drilled in: 'under', 'front' or 'back' for a
//   board that lies, 'left' or 'right' for one that stands. A board that stands is drilled
//   in its left face, unless that face is against the left wall.
// - from says where the places in `at` are measured from on that board: its 'back' edge,
//   toward the front, or its 'bottom' edge, upward. They run along the longer side of
//   the place where the two boards meet.
// - at is how far along each hole is, in stored units: holePositions' for the length the
//   two boards share.
//
// `joint` is one of jointMethods', and `nodes` are assemblyNodes'.
// TODO(verify): which board and which face. Kreg's instructions drill the board whose end
// or edge meets the other's face, and put a shelf's holes on its underside for looks. No
// source says which face of an upright under a top shelf to drill.
export function pocketHoles(joint, nodes, settings = JOINT_DEFAULTS) {
  if (joint.method !== 'pocket_screws') return null
  const part = nodes.find((node) => node.id === joint.part)
  const to = nodes.find((node) => node.id === joint.to)

  // The end of a board that lies, on the face of one that stands. The holes run from the
  // back for a shelf, and up from the bottom for a rail or a toe kick, which stand on edge.
  if (joint.kind === 'end_on_face') {
    const deep = shared(part.box, to.box, 'z')
    const high = shared(part.box, to.box, 'y')
    const flat = deep.length >= high.length
    const run = flat ? deep : high
    const start = run.from - (flat ? part.box.z0 : part.box.y0)
    return {
      board: part.id,
      end: joint.end,
      face: LYING_FACE[part.type],
      from: flat ? 'back' : 'bottom',
      at: holePositions(run.length, settings).map((along) => start + along),
    }
  }

  // The end of a board that stands, on the face of a shelf: its bottom end where it stands
  // on the shelf, its top end where the shelf lies on it. A board at the right wall is
  // drilled in its left face too: that is its open one.
  const standing = joint.kind === 'stands_on' ? part : to
  const lying = joint.kind === 'stands_on' ? to : part
  const run = shared(standing.box, lying.box, 'z')
  return {
    board: standing.id,
    end: joint.kind === 'stands_on' ? 'bottom' : 'top',
    face: standing.box.x0 === 0 ? 'right' : 'left',
    from: 'back',
    at: holePositions(run.length, settings).map((along) => run.from - standing.box.z0 + along),
  }
}