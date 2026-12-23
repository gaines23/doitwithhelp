// Which board goes in first among the ones that are ready. Rails are before panels, so
// a rail goes in as soon as the panels at its ends stand and no panel with a rail stands
// alone for long. A rail still never goes in before those panels: it waits for them.
// Shelves, toe kicks and dividers share a place, so what is between the panels goes in
// from the floor up. The rods go in last.
const RANK = { rail: 0, panel: 1, kick: 2, shelf: 2, divider: 2, rod: 3 }

// The part of the build a board belongs to.
const PHASE = { panel: 'frame', rail: 'frame', kick: 'shelves', shelf: 'shelves', divider: 'shelves', rod: 'rods' }

// Which of two boards that are ready goes in first: negative when `a` does, positive
// when `b` does. By RANK, then the lower one, then the one nearer the left wall. 0 when
// all three are the same.
const place = (a, b) => RANK[a.type] - RANK[b.type] || a.box.y0 - b.box.y0 || a.box.x0 - b.box.x0

// The order to put the boards up in: { steps, stuck }.
//
// - steps: one for each board that is not stuck, in the order to build in:
//   { part, phase, joints, after }.
//     part    the id of the node
//     phase   'frame' for a panel or a rail, 'shelves' for a shelf, a toe kick or a
//             divider, 'rods' for a rod
//     joints  the ids of the joints that hold the board, in the joints' order: the ones
//             made at this step. Empty for a board with no joint.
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
// A board with no joint needs nothing special here: it waits for nothing, so it takes
// its place like any other, and a board that lies on it comes after it. looseBoards
// names it.
//
// `nodes` are assemblyNodes' and `joints` are all the joints of joints.jsx for the same
// nodes, groundJoints' and boardJoints' together. The order of the joints changes the
// order of the ids in a step's `joints` and nothing else. The ids of the nodes must
// differ. A joint to a board that is not among the nodes cannot come from joints.jsx:
// it is listed in its step, but nothing waits for that board and `after` does not name
// it. Nothing in the result is an object of the nodes' or the joints'.
export function buildOrder(nodes, joints) {
  // For each board, the ids of the boards that hold it. `to` is null when the floor or a
  // wall holds the board, and no node has that id.
  const holders = new Map(nodes.map((node) => [node.id, new Set()]))
  for (const joint of joints) {
    if (holders.has(joint.part) && holders.has(joint.to)) holders.get(joint.part).add(joint.to)
  }

  const steps = []
  const up = new Set()   // the ids of the boards that have a step
  // One board goes up in each round, so there are never more rounds than boards.
  for (let round = 0; round < nodes.length; round++) {
    const ready = nodes.filter((node) => !up.has(node.id) && [...holders.get(node.id)].every((id) => up.has(id)))
    if (ready.length === 0) break
    // The sort keeps the nodes' order among boards that `place` cannot tell apart.
    const next = ready.toSorted(place)[0]
    steps.push({
      part: next.id,
      phase: PHASE[next.type],
      joints: joints.filter((joint) => joint.part === next.id).map((joint) => joint.id),
      after: nodes.filter((node) => holders.get(next.id).has(node.id)).map((node) => node.id),
    })
    up.add(next.id)
  }
  return { steps, stuck: nodes.filter((node) => !up.has(node.id)).map((node) => node.id) }
}