import { holePositions, JOINT_DEFAULTS } from './holes.jsx'

// What a lying board's holes are in, by its type: the face that is seen least. A rail's
// back is on the wall, so its holes are in its front.
const LYING_FACE = { shelf: 'under', rail: 'front', kick: 'back' }

// Which edge of a lying board its holes are measured from, by its type. A shelf lies flat:
// its holes are in its underside, which runs from its back edge to its front. A rail and a
// toe kick stand on edge: theirs are in a face that runs up from its bottom edge. It goes
// by the type, not by whether the two boards share more depth or more height: a shelf
// that is less deep than it is thick still has no bottom edge on its underside.
const LYING_FROM = { shelf: 'back', rail: 'bottom', kick: 'bottom' }

// How much of one axis two boxes share: where the shared part starts, and how long it is.
function shared(a, b, axis) {
  const from = Math.max(a[`${axis}0`], b[`${axis}0`])
  return { from, length: Math.min(a[`${axis}1`], b[`${axis}1`]) - from }
}

// The stretch along which the end of a lying board meets the face it ends on: where it
// starts, measured on that board from the edge its holes are measured from, and how long
// it is, in stored units. The holes at that end are spread along it, and joinery.jsx keeps
// a hole it moves inside it. `part` is the node of the lying board and `to` the node of
// the board it ends on.
export function endRun(part, to) {
  const from = LYING_FROM[part.type]
  const run = shared(part.box, to.box, from === 'back' ? 'z' : 'y')
  return { start: run.from - (from === 'back' ? part.box.z0 : part.box.y0), length: run.length }
}

// The id of the board that a joint made with pocket-hole screws is drilled in: the one
// whose end meets the other's face. A shelf that lies on the top of a board is not the one:
// the board under it is.
export function pocketBoard(joint) {
  return joint.kind === 'on_top' ? joint.to : joint.part
}

// Where the pocket holes of one joint are drilled, or null for a joint that is made another
// way, and for one at a place too small for a hole:
//   { board, end, face, from, at }
//
// - board is the id of the board that is drilled: pocketBoard's. It is the one whose end
//   meets the other's face: a shelf, a rail or a toe kick at a panel, a divider on a shelf,
//   and the panel or divider under a shelf that lies on its top.
// - end says which end of that board the holes are at: 'left' or 'right' for a board that
//   lies, 'top' or 'bottom' for one that stands.
// - face says which of its faces they are drilled in: 'under', 'front' or 'back' for a
//   board that lies, 'left' or 'right' for one that stands. A board that stands is drilled
//   in its left face, unless that face is against the left wall.
// - from says where the places in `at` are measured from on that board: its 'back' edge,
//   toward the front, or its 'bottom' edge, upward. A shelf's and a standing board's are
//   always from the back edge, and a rail's and a toe kick's always from the bottom edge.
// - at is how far along each hole is, in stored units: holePositions' for the length the
//   two boards share along that edge. It is never empty. These are the places before any
//   hole is moved clear of the screws of another board: joinery.jsx does that.
//
// Where the two boards share less than twice pocketEdge there is no room for a hole, and
// the joint has none: null. Nor has the end of a lying board that the face it ends on does
// not cover across its whole thickness: the height of a shelf, the depth of a rail or a toe
// kick. A screw comes out of the middle of the end, and there it may miss the face or come
// out at its edge. That is a yes or no: no source read says how much of an end a face must
// cover. The method of such a joint is still 'pocket_screws', and joinery says on the step
// of pocketBoard's board that the place is too small.
//
// `joint` is one of jointMethods', and `nodes` are assemblyNodes'.
// TODO(verify): which board and which face. Kreg's instructions drill the board whose end
// or edge meets the other's face, and put a shelf's holes on its underside for looks. No
// source says which face of an upright under a top shelf to drill.
export function pocketHoles(joint, nodes, settings = JOINT_DEFAULTS) {
  if (joint.method !== 'pocket_screws') return null
  const part = nodes.find((node) => node.id === joint.part)
  const to = nodes.find((node) => node.id === joint.to)
  // The holes of a joint, or null when the place has room for none.
  const holes = (fields, at) => (at.length === 0 ? null : { ...fields, at })

  // The end of a board that lies, on the face of one that stands. The holes run from the
  // back for a shelf, and up from the bottom for a rail or a toe kick, which stand on edge.
  if (joint.kind === 'end_on_face') {
    // Across that run the board is thin, and the face must cover all of it.
    const across = LYING_FROM[part.type] === 'back' ? 'y' : 'z'
    if (shared(part.box, to.box, across).length < part.box[`${across}1`] - part.box[`${across}0`]) return null
    const { start, length } = endRun(part, to)
    return holes(
      { board: part.id, end: joint.end, face: LYING_FACE[part.type], from: LYING_FROM[part.type] },
      holePositions(length, settings).map((along) => start + along),
    )
  }

  // The end of a board that stands, on the face of a shelf: its bottom end where it stands
  // on the shelf, its top end where the shelf lies on it. A board at the right wall is
  // drilled in its left face too: that is its open one.
  const standing = joint.kind === 'stands_on' ? part : to
  const lying = joint.kind === 'stands_on' ? to : part
  const run = shared(standing.box, lying.box, 'z')
  return holes(
    { board: standing.id, end: joint.kind === 'stands_on' ? 'bottom' : 'top', face: standing.box.x0 === 0 ? 'right' : 'left', from: 'back' },
    holePositions(run.length, settings).map((along) => run.from - standing.box.z0 + along),
  )
}