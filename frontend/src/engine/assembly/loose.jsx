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
// `nodes` are assemblyNodes' and `joints` are all the joints of joints.jsx made from
// them: groundJoints' and boardJoints' together, in any order.
//
// `hung` are the ids of the joints that are made the other way round, hungJoints' or none:
// in such a joint the board that lies on top holds the one under it. With them, a divider
// that hangs under a held shelf is held, and so is every board that only it holds.
export function looseBoards(nodes, joints, hung = []) {
  const held = heldBoards(joints, hung)
  return nodes.filter((node) => !held.has(node.id)).map((node) => node.id)
}

// Which board a joint holds, and what holds it: [held, holder]. The holder is null when
// the floor or a wall holds the board. A joint is read as it is written, `part` held by
// `to`, but for the ones in `hung`: there `to` hangs under `part`, so `part` holds it.
export function holdOf(joint, hung = []) {
  return hung.includes(joint.id) ? [joint.to, joint.part] : [joint.part, joint.to]
}

// The ids of the boards with a chain of joints down to the floor or a wall.
function heldBoards(joints, hung) {
  const held = new Set()
  let grew = true
  while (grew) {
    grew = false
    for (const joint of joints) {
      const [part, holder] = holdOf(joint, hung)
      if (held.has(part)) continue
      if (holder === null || held.has(holder)) {
        held.add(part)
        grew = true
      }
    }
  }
  return held
}

// Whether the board `from` waits for the board `target`: whether a chain of joints leads
// from it, through the boards that hold it, to that one.
function waitsFor(from, target, joints, hung) {
  const seen = new Set([from])
  const next = [from]
  while (next.length > 0) {
    const at = next.pop()
    for (const joint of joints) {
      const [part, holder] = holdOf(joint, hung)
      if (part !== at || holder === null || seen.has(holder)) continue
      if (holder === target) return true
      seen.add(holder)
      next.push(holder)
    }
  }
  return false
}

// Whether the board under the shelf of an 'on_top' joint is all that holds one end of that
// shelf: the end lies on its top, and nothing else holds the shelf there. The tests from
// wall to wall are the ones the support check uses for an end on a top: see `holds` in
// validate/support.js. Something else holds an end when the shelf has a joint of its own
// at that end, to a side wall or to a face that covers the whole height of the end, or
// when the end also lies on the top of another board that is held. A face that covers
// only part of the end takes no screw: see pocketHoles. `boxes` gives the box of each
// node by its id, and `held` has the ids of the boards that are held. A node with no box
// is under no end, and a face whose box or heights are not known counts as covering the end.
function carriesEnd(joint, boxes, joints, held) {
  const shelf = boxes.get(joint.part)
  const board = boxes.get(joint.to)
  if (!shelf || !board) return false
  const under = (box) => ({ left: box.x0 <= shelf.x0 && shelf.x0 < box.x1, right: box.x0 < shelf.x1 && shelf.x1 <= box.x1 })
  const covers = (id) => {
    const face = boxes.get(id)
    return !face || !(face.y0 > shelf.y0 || face.y1 < shelf.y1)
  }
  const over = under(board)
  return ['left', 'right'].some((end) => over[end] && !joints.some((each) => {
    if (each.part !== joint.part || each.id === joint.id) return false
    if (each.end === end) return each.to === null || covers(each.to)
    return each.kind === 'on_top' && each.to !== joint.to && held.has(each.to) && boxes.get(each.to) !== undefined && under(boxes.get(each.to))[end]
  }))
}

// The joints that are made the other way round: their ids, in the joints' order.
//
// A joint of kind 'on_top' says that a shelf lies on a board and is held by it. Where
// nothing holds that board, and the shelf is held without it, that is the wrong way
// round: the divider between the two halves of a split drawer has only drawers under it,
// which are not in the steps, and the shelf over the stack lies on its top. Read as it is
// written, the divider goes up first, to stand on nothing, and the shelf waits for it.
// Such a board hangs instead: it goes up after the shelf, held up under it, and the
// screws through the pocket holes at its top are driven up into the shelf at its own
// step. The joint itself stays as joints.jsx made it. Only the step it is made at, and
// which of the two boards waits for the other, are turned round: see buildOrder.
//
// One joint is turned at a time, the first in the joints' order, and the boards are then
// looked at again. So a board that two shelves lie on hangs under the first of them, and
// the second lies on it as on any held board. A board that was loose only because the
// hanging one held it is now held, and another board may hang under it in turn.
//
// A joint is left as it is when the shelf is not held either: nothing is gained by
// hanging one loose board under another. So is a joint whose shelf waits for the board
// under it by another chain of joints, as when a divider that the shelf also lies on
// stands on a shelf that ends on the face of the loose one. Turned, the two would wait
// for each other and neither would have a step. Such a board stays loose, with its own
// step in its place, and the 'loose' entry of notCovered names it.
//
// And so is a joint whose board is all that holds one end of the shelf: see carriesEnd.
// The buildability check counts that end as held only because the board is under it, so
// the shelf is not held without it. Hung, the two would hold each other up at that end,
// and no step would say so. The board stays loose, it goes up before the shelf, and the
// 'loose' and 'on_loose' entries of notCovered name the two.
//
// `nodes` and `joints` are as looseBoards takes them, and each joint has its id. A node
// has its `box` where it is known.
export function hungJoints(nodes, joints) {
  const ids = new Set(nodes.map((node) => node.id))
  const boxes = new Map(nodes.map((node) => [node.id, node.box]))
  const hung = []
  // One joint is turned in each round, so there are never more rounds than joints.
  for (let round = 0; round < joints.length; round++) {
    const held = heldBoards(joints, hung)
    const next = joints.find((joint) => joint.kind === 'on_top'
      && ids.has(joint.part) && ids.has(joint.to)
      && held.has(joint.part) && !held.has(joint.to)
      && !carriesEnd(joint, boxes, joints, held)
      && !waitsFor(joint.part, joint.to, joints, [...hung, joint.id]))
    if (next === undefined) break
    hung.push(next.id)
  }
  return joints.filter((joint) => hung.includes(joint.id)).map((joint) => joint.id)
}