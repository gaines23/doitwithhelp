import { TOOLS } from '../tools/index.js'
import { toUnits } from '../schema.js'
import { jointMethods } from './methods.jsx'
import { JOINT_DEFAULTS } from './holes.jsx'
import { endRun, pocketBoard, pocketHoles } from './pockets.jsx'
import { ROD_DEFAULTS, rodSupport } from './rods.jsx'

// Every setting the joinery reads, with its starting value. See holes.jsx and rods.jsx
// for where each one is from.
export const JOINERY_DEFAULTS = { ...JOINT_DEFAULTS, ...ROD_DEFAULTS }

// What a builder is told about a board whose screws could still meet another board's
// inside the board between them, after the holes of the two have been moved apart as far
// as these steps move them. It is shown on that board's step, so it speaks of one board.
// The board between them is a panel or a divider with a board ending on each of its faces,
// or a shelf with one board standing on it and another under it, so the words name neither.
// It says what to do and owns up to what it cannot say: no source read gives how far apart
// two such holes must be.
const OPPOSED = 'The screws at an end of this board go into a board close to the screws of the board on its other side, and the two could meet inside it. These steps could not put the holes at that end clear of the others. Move them along the edge before you drill, until they are clear. How far to move them is not in these steps yet.'

// What a builder is told about a board that is not drilled where it meets another, about
// one whose holes are covered once it is in its place, about one whose screws come out
// where two boards meet, on its top or under its bottom end, and about one drilled at an
// end for a board that does not reach across that end. Each is shown on that board's
// step, so it speaks of one board, and each owns up to what the steps cannot say yet. The
// words are fixed: no name, no size and no count is in them. A place can be too small for
// a hole in two ways: it is too short for one, or the face a board ends on does not cover
// the whole of that end. See pocketHoles.
const NO_ROOM = 'The place where this board meets another board is too small for a pocket hole, so none is drilled there and no screw joins the two. How to fix it there is not in these steps yet.'
const COVERED = 'This board lies right on a board that is put up before it, and some of the pocket holes in its underside are over that board. Once this board is in its place, those holes cannot be reached to drive their screws. How to fix it there is not in these steps yet.'
const SEAM = 'Two or more boards lie on the top of this board. The screws from the pocket holes at its top come out of the middle of its top, on the line where those boards meet. How to fix them there is not in these steps yet.'
const ON_SEAM = 'This board stands on the line where two or more boards meet. The screws from the pocket holes at its bottom come out of the middle of its bottom end, on that line. How to fix them there is not in these steps yet.'
const PART_END = 'The board at an end of this board does not reach across the whole of that end. The screws from the pocket holes there come out of the middle of the end, and may miss that board or come out at its edge. How to fix them there is not in these steps yet.'

// Where each pocket hole of a joint is along its run, measured in the room: out from the
// back wall, or up from the floor.
function holesInRoom(joint, nodes) {
  const { box } = nodes.find((node) => node.id === joint.holes.board)
  const start = joint.holes.from === 'back' ? box.z0 : box.y0
  return joint.holes.at.map((along) => start + along)
}

// How the screws of a joint with pocket holes go into the board that is not drilled:
//   { into, low, across }
// - into is the id of that board: the panel or the divider a lying board ends on, or the
//   shelf a standing board stands on or is under.
// - low says which side of it they go in from: true from its left face or its underside,
//   false from its right face or its top.
// - across is the axis along which the drilled board is thin where the two meet: 'y' for
//   a shelf's end, 'z' for the end of a rail or a toe kick, 'x' for the end of a board
//   that stands.
function entry(joint) {
  if (joint.kind === 'end_on_face') return { into: joint.to, low: joint.end === 'right', across: joint.holes.from === 'back' ? 'y' : 'z' }
  return { into: joint.holes.board === joint.part ? joint.to : joint.part, low: joint.holes.end === 'top', across: 'x' }
}

// The id of the board of a joint with pocket holes that is not drilled: the one the
// screws go into.
function otherBoard(joint) {
  return joint.holes.board === joint.part ? joint.to : joint.part
}

// Where each pocket hole at the end of a lying board is on the face that end is on:
// [{ y, z }], up from the floor and out from the back wall. Along the edge its holes are
// measured from, a hole is at its own place. The other way it is at the middle of the
// board's thickness: its screw comes out of the middle of the end.
function holesOnFace(joint, nodes) {
  const { box } = nodes.find((node) => node.id === joint.holes.board)
  const middle = (axis) => box[`${axis}0`] + Math.floor((box[`${axis}1`] - box[`${axis}0`]) / 2)
  return joint.holes.from === 'back'
    ? joint.holes.at.map((along) => ({ y: middle('y'), z: box.z0 + along }))
    : joint.holes.at.map((along) => ({ y: box.y0 + along, z: middle('z') }))
}

// The stretch along which the two boards of a joint with pocket holes meet: where it
// starts, measured on the drilled board from the edge its holes are measured from, and
// how long it is, in stored units. A hole that is moved stays inside it.
function runOf(joint, nodes) {
  const nodeOf = (id) => nodes.find((node) => node.id === id)
  if (joint.kind === 'end_on_face') return endRun(nodeOf(joint.part), nodeOf(joint.to))
  const [a, b] = [nodeOf(joint.part).box, nodeOf(joint.to).box]
  const from = Math.max(a.z0, b.z0)
  return { start: from - nodeOf(joint.holes.board).box.z0, length: Math.min(a.z1, b.z1) - from }
}

// The pairs of joints whose pocket screws would meet inside the board between them:
// [[a, b]], each pair once, in the joints' order. Two boards end on the two faces of one
// panel, as a rail at each side of a middle panel does, and each is screwed to it through
// holes at the same places. Or one board stands on a shelf and another is under it at the
// same place, a divider over a divider, and each is screwed to the shelf. The screws go in
// from both sides toward one another, and a screw is longer than half the board is thick.
//
// A rail or a toe kick can end on one face of a panel and a shelf on the other. The holes
// of the first are measured up from its bottom edge and those of the shelf out from its
// back edge, so the two are not compared along one edge. Each hole is placed on the face
// both ways, see holesOnFace, and the pair counts when some hole of the one is near a
// hole of the other both up and down and from back to front.
// TODO(verify): how near two holes must be to count. Half of pocketEdge is used here, which
// is far more than a screw is thick. No source read gives a figure.
function opposedPairs(joints, nodes, settings) {
  const near = Math.floor(toUnits(settings.pocketEdge) / 2)
  const boxOf = (id) => nodes.find((node) => node.id === id).box
  const drilled = joints.filter((joint) => joint.holes !== null)
  const pairs = []
  for (const [i, a] of drilled.entries()) {
    for (const b of drilled.slice(i + 1)) {
      const [inA, inB] = [entry(a), entry(b)]
      // One board, and its two sides.
      if (a.holes.board === b.holes.board || inA.into !== inB.into || inA.low === inB.low) continue
      // The ends of two lying boards whose holes are measured from different edges: a rail
      // or a toe kick, and a shelf. They are near when they are near both ways.
      if (a.kind === 'end_on_face' && b.kind === 'end_on_face' && a.holes.from !== b.holes.from) {
        const faced = holesOnFace(b, nodes)
        if (holesOnFace(a, nodes).some((at) => faced.some((other) => Math.abs(at.y - other.y) < near && Math.abs(at.z - other.z) < near))) pairs.push([a, b])
        continue
      }
      // Any other two have their holes measured along the same edge.
      if (inA.across !== inB.across || a.holes.from !== b.holes.from) continue
      // The two drilled boards share some of that board across the edge: height for
      // boards that lie flat, depth for boards that stand on edge, and the way from wall
      // to wall for boards that stand.
      const [boxA, boxB] = [boxOf(a.holes.board), boxOf(b.holes.board)]
      if (Math.min(boxA[`${inA.across}1`], boxB[`${inA.across}1`]) <= Math.max(boxA[`${inA.across}0`], boxB[`${inA.across}0`])) continue
      const others = holesInRoom(b, nodes)
      if (holesInRoom(a, nodes).some((at) => others.some((other) => Math.abs(at - other) < near))) pairs.push([a, b])
    }
  }
  return pairs
}

// The joints with the holes that face another board's through the board between them
// moved apart, in the order given. Published guidance says to offset such holes so that
// the screws do not collide: see pocketStagger in holes.jsx. For each pair of
// opposedPairs, the holes of the board on the left face of a panel, or under a shelf, are
// moved toward the edge they are measured from by pocketStagger, and the holes of the
// board on the other side are moved away from that edge by as much. So the two end up
// twice pocketStagger further apart, and a board between two panels can be drilled
// differently at its two ends. An end that faces no other board is not moved. A rail or a
// toe kick that faces a shelf is moved along its own edge, up or down, and the shelf along
// its own, toward the back or away from it.
//
// Two ends that were a little apart already can be moved onto each other that way. A
// pair that is still found by opposedPairs after the move is moved the other way round
// instead, each of the two away from where it started in the other direction, when that
// puts both clear of every other board's holes. Otherwise it is left as the first move
// put it, and the plan says so.
//
// A hole is never moved to less than half of pocketEdge from either end of the place where
// the two boards meet: where a move would put one nearer, the holes of that end are left
// as they were.
//
// Nor is a hole at the top end of a standing board moved to a place that a board on the
// drilled face covers. A rail ends on the face of its panel right under the top shelf, and
// goes up before that shelf: a hole at or behind its front face cannot be reached to drive
// its screw. Such a board touches the drilled face, its top is at the top of the drilled
// board, and the place of the hole is within its depth. Where a move would put a hole
// there, the holes of that end are left as they were too. The pair is then still found,
// and is tried the other way round like any other.
//
// `joints` have their holes as pocketHoles gives them, never moved before.
function staggered(joints, nodes, settings) {
  const move = toUnits(settings.pocketStagger)
  const least = Math.floor(toUnits(settings.pocketEdge) / 2)
  // Whether one of these places at the top end of a standing board is covered by a board
  // that touches the face the holes are drilled in, at that top.
  const hidden = (joint, at) => {
    if (joint.holes.end !== 'top') return false
    const board = nodes.find((node) => node.id === joint.holes.board)
    const touches = (box) => (joint.holes.face === 'left' ? box.x1 === board.box.x0 : box.x0 === board.box.x1)
    return nodes.some((node) => node.id !== board.id && touches(node.box) && node.box.y1 === board.box.y1
      && at.some((along) => node.box.z0 <= board.box.z0 + along && board.box.z0 + along <= node.box.z1))
  }
  // A joint with its holes moved by so much, or as it was where they would not fit, or
  // where one of them would be covered.
  const moved = (joint, by) => {
    if (by === 0) return joint
    const { start, length } = runOf(joint, nodes)
    const at = joint.holes.at.map((along) => along + by)
    const fits = at.every((along) => along - start >= least && start + length - along >= least)
    return fits && !hidden(joint, at) ? { ...joint, holes: { ...joint.holes, at } } : joint
  }
  // Which way each end that faces another is moved: -1 toward its edge, 1 away from it.
  const apply = (ways) => joints.map((joint) => moved(joint, (ways.get(joint.id) ?? 0) * move))
  let ways = new Map(opposedPairs(joints, nodes, settings).flat().map((joint) => [joint.id, entry(joint).low ? -1 : 1]))
  let result = apply(ways)
  for (const [a, b] of opposedPairs(result, nodes, settings)) {
    const turned = new Map(ways).set(a.id, -(ways.get(a.id) ?? 0)).set(b.id, -(ways.get(b.id) ?? 0))
    const tried = apply(turned)
    const still = new Set(opposedPairs(tried, nodes, settings).flat().map((joint) => joint.id))
    if (!still.has(a.id) && !still.has(b.id)) [ways, result] = [turned, tried]
  }
  return result
}

// The boards whose pocket screws could still meet another board's inside the board
// between them: their ids, in the nodes' order. `joints` are staggered's, so these are the
// pairs that moving the holes did not put clear of each other. Of each such pair, the
// drilled board that goes up later is the one named: its holes are the ones that can still
// be moved when the builder reads its step.
function opposedBoards(joints, nodes, steps, settings) {
  const stepOf = (id) => steps.findIndex((step) => step.part === id)
  const later = new Set(opposedPairs(joints, nodes, settings).map(([a, b]) => (stepOf(a.holes.board) > stepOf(b.holes.board) ? a.holes.board : b.holes.board)))
  return nodes.filter((node) => later.has(node.id)).map((node) => node.id)
}

// The boards that are not drilled at a place where pocket-hole screws should join them
// to another board, because the place is too small for a hole: their ids, in the nodes'
// order. See holePositions for how short a place has no hole, and pocketHoles for the end
// of a lying board that the face it ends on does not cover. The board named is the one
// that would have been drilled.
function noRoomBoards(joints, nodes) {
  const short = new Set(joints.filter((joint) => joint.method === 'pocket_screws' && joint.holes === null).map(pocketBoard))
  return nodes.filter((node) => short.has(node.id)).map((node) => node.id)
}

// The boards with pocket holes that cannot be reached once they are in their place:
// their ids, in the nodes' order. Such a board has holes in its underside, and it lies
// right on a board that went up at an earlier step: a shelf moved down onto another one.
// A hole counts when that board is under the end the hole is at, and under the hole's
// place from the back. So a shelf that lies on a divider at the middle of its length is
// not named, nor one on a rail whose front face is nearer the back wall than its first hole.
function coveredBoards(joints, nodes, steps) {
  const stepOf = (id) => steps.findIndex((step) => step.part === id)
  const covered = new Set()
  for (const joint of joints) {
    if (joint.holes === null || joint.holes.face !== 'under') continue
    const { id, box } = nodes.find((node) => node.id === joint.holes.board)
    const left = joint.holes.end === 'left'
    for (const other of nodes) {
      const under = other.box
      // Its top is at this board's underside, and it is under this end of the board.
      if (other.id === id || under.y1 !== box.y0) continue
      if (left ? !(under.x0 <= box.x0 && box.x0 < under.x1) : !(under.x0 < box.x1 && box.x1 <= under.x1)) continue
      // A board put up later is not in the way yet when the screws are driven.
      if (stepOf(other.id) === -1 || stepOf(other.id) >= stepOf(id)) continue
      if (joint.holes.at.some((along) => box.z0 + along >= under.z0 && box.z0 + along <= under.z1)) covered.add(id)
    }
  }
  return nodes.filter((node) => covered.has(node.id)).map((node) => node.id)
}

// The boards that stand with two or more boards side by side at one of their ends: their
// ids, in the nodes' order. `end` says which end.
//
// At the 'top', two or more boards lie side by side on the top of the board. A top shelf
// cut in two halves that meet over a panel is the usual one. The panel is drilled at its
// top for each of them, and a screw from a hole in its face comes out of the middle of its
// top, which is where the two meet.
//
// At the 'bottom', the board stands on two or more boards that lie side by side: a divider
// on the line where the two halves of such a shelf meet. It is drilled at its bottom end
// once for each of them, and every one of those screws comes out of the middle of its
// bottom end, on that line.
//
// Two boards that lie one behind the other share no depth: each then has its own holes,
// and the board on or under them is not named.
function seamBoards(joints, nodes, end) {
  const boxOf = (id) => nodes.find((node) => node.id === id).box
  const ends = joints.filter((joint) => joint.holes !== null && joint.holes.end === end)
  const seamed = new Set()
  for (const a of ends) {
    for (const b of ends) {
      if (a.holes.board !== b.holes.board || otherBoard(a) === otherBoard(b)) continue
      const [boxA, boxB] = [boxOf(otherBoard(a)), boxOf(otherBoard(b))]
      if (Math.min(boxA.z1, boxB.z1) > Math.max(boxA.z0, boxB.z0)) seamed.add(a.holes.board)
    }
  }
  return nodes.filter((node) => seamed.has(node.id)).map((node) => node.id)
}

// The boards that stand and are drilled at an end for a board that does not reach across
// the whole of that end: their ids, in the nodes' order. A top shelf that stops halfway
// over the top of a panel is one such: the panel is drilled at its top for it, and a screw
// from a hole in its face comes out of the middle of its top, which may be beside the
// shelf or at its end edge. The same holds for the bottom end of a board that stands on
// the end of a shelf. The two boards then share less of the way from wall to wall than
// the standing board is thick. `named` are the ids of the boards that 'seam' or 'on_seam'
// names: such a board has a note about those screws already, and is not named again.
function partEndBoards(joints, nodes, named) {
  const boxOf = (id) => nodes.find((node) => node.id === id).box
  const part = new Set()
  for (const joint of joints) {
    if (joint.holes === null || !['top', 'bottom'].includes(joint.holes.end)) continue
    const [standing, lying] = [boxOf(joint.holes.board), boxOf(otherBoard(joint))]
    if (Math.min(standing.x1, lying.x1) - Math.max(standing.x0, lying.x0) < standing.x1 - standing.x0) part.add(joint.holes.board)
  }
  return nodes.filter((node) => part.has(node.id) && !named.includes(node.id)).map((node) => node.id)
}

/**
 * An assembly plan with how each joint is made filled in. assemblyPlan calls it on the
 * plan it has worked out, so the plan it resolves to has been through here already. It
 * takes a plan and gives back a new one. Three things differ:
 *
 * - joints: each has its method and its tools (see methods.jsx), and two more fields:
 *     holes    for a joint made with pocket-hole screws, where its holes are drilled:
 *              pocketHoles' { board, end, face, from, at }, with one more field, `screw`:
 *              what the screw is called. null for every other joint, and for a joint
 *              made with pocket-hole screws at a place too small for a hole. Where the
 *              screws of two boards go into one board from its two sides at the same
 *              places, the holes of those two are moved apart along the edge, so `at`
 *              is not pocketHoles' there. See staggered.
 *     support  for the end of a rod, the support it hangs in: rodSupport's
 *              { board, face, support, screws, up, out }, with one more field, `screw`:
 *              what its screws are called. A rod with one support has the words for
 *              one, supportScrewOne, and a rod with two the words for the pair,
 *              supportScrew. null for every other joint.
 *   Everything else about a joint is kept, with the wall screws of a rail among it.
 * - tools: every tool the joints take, each once, in the order the tool questions list
 *   them. It is a new field.
 * - notCovered: the plan's, without its 'fixings' entry. That entry says how the boards
 *   are joined is not in the steps, and now it is. An end that only a side wall holds
 *   still has no method, and the 'walls' entry still says so. Six entries may be added
 *   at the end, in this order, each only when it names a board, and each shown on the
 *   step of every board it names:
 *     'opposed'  the boards whose pocket screws could still meet another board's
 *                inside the board between them, after their holes were moved apart.
 *                See opposedBoards.
 *     'no_room'  the boards that are not drilled where they meet another board, because
 *                the place is too small for a pocket hole. See noRoomBoards.
 *     'covered'  the boards with pocket holes in their underside that lie right on a
 *                board put up before them, so the holes cannot be reached. See
 *                coveredBoards.
 *     'seam'     the boards that stand with two or more boards lying on their top, so
 *                their screws come out where those boards meet. See seamBoards.
 *     'on_seam'  the boards that stand on two or more boards lying side by side, so
 *                the screws at their bottom come out where those boards meet. See
 *                seamBoards.
 *     'part_end' the boards that stand and are drilled at an end for a board that does
 *                not reach across the whole of that end, but for the boards that 'seam'
 *                or 'on_seam' names. See partEndBoards.
 *
 * A plan that has been through here already comes back the same: every joint is worked
 * out again from its kind and its boards, so no hole is moved a second time, and an entry
 * of those six that the plan has is replaced, not added to. Its other fields are kept as they are, the `hardware` and the
 * `toolList` of assemblyPlan among them: those are for the settings that plan was made
 * with.
 *
 * A plan that is not ready has no joints, so it comes back with no tools and is
 * otherwise the same. The nodes and the steps are the plan's own lists, not copies.
 * The settings are in inches, and every length in the result is in stored units.
 */
export function joinery(plan, settings = JOINERY_DEFAULTS) {
  // Every hole is at its place before any is moved, whatever the plan had: the holes that
  // face each other are then moved apart from there, once.
  const made = jointMethods(plan.joints, plan.nodes)
  // A rod with an end at a bare side wall hangs in one support, and its screws are named
  // for one. Settings from before those words existed name them as the pair's.
  const alone = (joint) => made.filter((each) => each.part === joint.part && each.method === 'rod_supports').length === 1
  const drilled = made.map((joint) => {
    const holes = pocketHoles(joint, plan.nodes, settings)
    const support = rodSupport(joint, plan.nodes, settings)
    const screw = alone(joint) ? settings.supportScrewOne ?? settings.supportScrew : settings.supportScrew
    return {
      ...joint,
      holes: holes === null ? null : { ...holes, screw: settings.pocketScrew },
      support: support === null ? null : { ...support, screw },
    }
  })
  const joints = staggered(drilled, plan.nodes, settings)
  const used = new Set(joints.flatMap((joint) => joint.tools))
  // What the joinery itself cannot cover, in the order it is listed in.
  const seam = seamBoards(joints, plan.nodes, 'top')
  const onSeam = seamBoards(joints, plan.nodes, 'bottom')
  const own = [
    { what: 'opposed', nodes: opposedBoards(joints, plan.nodes, plan.steps, settings), message: OPPOSED },
    { what: 'no_room', nodes: noRoomBoards(joints, plan.nodes), message: NO_ROOM },
    { what: 'covered', nodes: coveredBoards(joints, plan.nodes, plan.steps), message: COVERED },
    { what: 'seam', nodes: seam, message: SEAM },
    { what: 'on_seam', nodes: onSeam, message: ON_SEAM },
    { what: 'part_end', nodes: partEndBoards(joints, plan.nodes, [...seam, ...onSeam]), message: PART_END },
  ]
  const whats = ['fixings', ...own.map((entry) => entry.what)]
  return {
    ...plan,
    joints,
    tools: TOOLS.filter((tool) => used.has(tool)),
    notCovered: [
      ...plan.notCovered.filter((entry) => !whats.includes(entry.what)),
      ...own.filter((entry) => entry.nodes.length > 0),
    ],
  }
}