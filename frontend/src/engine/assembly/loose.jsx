// The boards nothing holds: the ids of the nodes with no chain of joints down to the
// floor or a wall, in the order of the nodes.
//
// A board is held when one of its joints is to the floor or a wall, or to a board that
// is itself held. So a board with no joint is loose, and so is a board whose joints are
// all to loose boards: a loose board can still be the `to` of a joint. Boards that hold
// only each other are loose too.
//
// Held is not the same as steady. Any of the floor and the three walls counts, so a
// panel that stands on the floor alone is held, and so is a shelf whose ends are on two
// bare walls. An end on a bare wall is named elsewhere: by the wall warning of the
// buildability check and by the 'walls' entry of the cut list's leftOut. A panel that no
// rail is joined to is named by the 'no_rail' entry of notCovered.

//
// `nodes` are assemblyNodes' and `joints` are all the joints of joints.jsx made from
// them: groundJoints' and boardJoints' together, in any order.
export function looseBoards(nodes, joints) {
  const held = new Set()
  let grew = true
  while (grew) {
    grew = false
    for (const joint of joints) {
      if (held.has(joint.part)) continue
      // `to` is null when the floor or a wall holds the board.
      if (joint.to === null || held.has(joint.to)) {
        held.add(joint.part)
        grew = true
      }
    }
  }
  return nodes.filter((node) => !held.has(node.id)).map((node) => node.id)
}