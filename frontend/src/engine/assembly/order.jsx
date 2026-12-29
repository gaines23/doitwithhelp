import { holdOf } from './loose.jsx'

// Which board goes in first among the ones that are ready. Rails are before panels, so
// a rail goes in as soon as the panels at its ends stand and no panel with a rail stands
// alone for long. A rail still never goes in before those panels: it waits for them.
// A shelf that lies on the top of a panel, `top` here, is next: it is fixed by screws
// driven up through the top of each panel from inside the bays, and a shelf between the
// panels can leave too small a gap under it for a drill. So it goes in while the bays
// are still open, as soon as every board that holds it is up.
// Shelves, toe kicks and dividers share a place, so what is between the panels goes in
// from the floor up. The rods go in last.
const RANK = { rail: 0, panel: 1, top: 2, kick: 3, shelf: 3, divider: 3, rod: 4 }

// The part of the build a board belongs to. A shelf on the top of a panel is still one
// of the shelves.
const PHASE = { panel: 'frame', rail: 'frame', kick: 'shelves', shelf: 'shelves', divider: 'shelves', rod: 'rods' }

// Which of two boards that are ready goes in first: negative when `a` does, positive
// when `b` does. By `rank`, then the lower one, then the one nearer the left wall. 0 when
// all three are the same. `rank` gives the RANK of each board by its id.
const place = (rank) => (a, b) => rank.get(a.id) - rank.get(b.id) || a.box.y0 - b.box.y0 || a.box.x0 - b.box.x0

// The order to put the boards up in: { steps, stuck }.
//
// - steps: one for each board that is not stuck, in the order to build in:
//   { part, phase, joints, after }.
//     part    the id of the node
//     phase   'frame' for a panel or a rail, 'shelves' for a shelf, a toe kick or a
//             divider, 'rods' for a rod
//     joints  the ids of the joints that hold the board, in the joints' order: the ones
//             made at this step. Empty for a board with no joint. A board that hangs under
//             a shelf is held by the joint that says the shelf lies on it, so that joint
//             is here, and not in the step of the shelf: see `hung` below.
//     after   the ids of the boards that hold it, each once, in the nodes' order. Each
//             has an earlier step: these are the boards the step waited for.
// - stuck: the ids of the boards with no step, in the nodes' order. A board is stuck when
//   it waits for itself through a ring of joints, or waits for a board that is stuck.
//   The joints of joints.jsx are made so that they form no ring, and none has been seen,
//   so this should be empty for every design: it is here so that joints made wrongly end
//   in a list, and not in an error or in a loop that never stops.
//
// A board is ready when every board that holds it is up. The floor and the walls are
// always there, so a board with no joint to a board is ready from the start. Of the
// boards that are ready, the next is the one `place` puts first, and of boards it
// cannot tell apart, the first in the nodes.
//
// A shelf is one that lies on the top of a panel when it has a joint of kind 'on_top'
// to a panel. It waits for its panels, and for the rails and dividers it lies on, like
// any board, and then goes in before the toe kicks, the dividers and the shelves between
// the panels that are ready with it. A shelf that lies only on a divider or on a rail
// is not moved: it takes its place by its height.
//
// A board that nothing holds, and that a held shelf lies on, hangs under that shelf: a
// divider between the two halves of a split drawer, under the shelf over the stack. The
// joint between the two says the shelf is held by the divider, and read that way the
// divider would go up first, to stand at its height on nothing, and the shelf would wait
// for it: a top shelf would lose its place before the bays fill up. So that joint is read
// the other way round. The divider waits for the shelf and goes up after it, held up
// under it, and the joint is made at the divider's step, where the screws through the
// pocket holes at its top are driven up into the shelf. `hung` names those joints by
// their ids: hungJoints in loose.jsx finds them, and leaves out a board that is all that
// holds one end of the shelf. With none given, every joint is read as it is written.
//
// A board with no joint, and one that no board lies on, needs nothing special here: it
// waits for nothing, so it takes its place like any other. looseBoards names it.
//
// `nodes` are assemblyNodes' and `joints` are all the joints of joints.jsx for the same
// nodes, groundJoints' and boardJoints' together. The order of the joints changes the
// order of the ids in a step's `joints` and nothing else. The ids of the nodes must
// differ. A joint to a board that is not among the nodes cannot come from joints.jsx:
// it is listed in its step, but nothing waits for that board and `after` does not name
// it. Nothing in the result is an object of the nodes' or the joints'.
export function buildOrder(nodes, joints, hung = []) {
  // For each board, the ids of the boards that hold it. The holder is null when the floor
  // or a wall holds the board, and no node has that id.
  const holders = new Map(nodes.map((node) => [node.id, new Set()]))
  for (const joint of joints) {
    const [held, holder] = holdOf(joint, hung)
    if (holders.has(held) && holders.has(holder)) holders.get(held).add(holder)
  }

  // The shelves that lie on the top of a panel go in before the other shelves.
  const types = new Map(nodes.map((node) => [node.id, node.type]))
  const tops = new Set(joints.filter((joint) => joint.kind === 'on_top' && types.get(joint.to) === 'panel').map((joint) => joint.part))
  const rank = new Map(nodes.map((node) => [node.id, node.type === 'shelf' && tops.has(node.id) ? RANK.top : RANK[node.type]]))
  const first = place(rank)

  const steps = []
  const up = new Set()   // the ids of the boards that have a step
  // One board goes up in each round, so there are never more rounds than boards.
  for (let round = 0; round < nodes.length; round++) {
    const ready = nodes.filter((node) => !up.has(node.id) && [...holders.get(node.id)].every((id) => up.has(id)))
    if (ready.length === 0) break
    // The sort keeps the nodes' order among boards that `place` cannot tell apart.
    const next = ready.toSorted(first)[0]
    steps.push({
      part: next.id,
      phase: PHASE[next.type],
      joints: joints.filter((joint) => holdOf(joint, hung)[0] === next.id).map((joint) => joint.id),
      after: nodes.filter((node) => holders.get(next.id).has(node.id)).map((node) => node.id),
    })
    up.add(next.id)
  }
  return { steps, stuck: nodes.filter((node) => !up.has(node.id)).map((node) => node.id) }
}