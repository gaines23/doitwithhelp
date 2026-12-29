// The words written here for a page of build steps. An entry that names nodes is shown
// on the step of each of them, so these words speak of one board: "this board", "this
// panel". They are fixed: no size and no count is in them. The notes of wallMount are
// carried in their own words, which can count rails and name them.
const LOOSE = 'Nothing in these steps holds this board in place. It may rest on a toe kick or sit between two drawers, but it still has to be fixed in place there.'
const ON_LOOSE = 'This board is joined to one that nothing in these steps holds. That one still has to be fixed in place.'
const NO_RAIL = 'No rail is joined to this panel. A rail is what fixes the unit to the back wall, so that it cannot tip over.'

// The cut list's entries that are carried, each with its words here: the cut list's own
// speak of "this list". Its 'rails' entry is not carried, because wallMount's 'in_way'
// note says the same.
const LEFT_OUT = {
  drawers: 'The drawer boxes and their slides are not in these steps.',
  walls: 'An end of this shelf or rod is held only by a side wall. What holds it there is not in these steps yet.',
  baseboard: 'This board is where the baseboard is. Cut it to fit over the baseboard, or take the baseboard off there.',
  fixings: 'How the boards are joined to each other, and the screws for it, are not in these steps yet.',
}

// What the build steps do not cover: a list of { what, nodes, message }.
//
// - what     which thing it is: one of the names below, or the name of a note that
//            wallMount gives later. None comes twice.
// - nodes    the ids of the nodes it is about, each once, in the nodes' order. Empty when
//            it is about the whole build, or about something that is no node, as a drawer
//            is. A screen shows an entry on the step of each of its nodes, and the entries
//            with no nodes once, above the steps.
// - message  what to tell the builder
//
// In this order, each only when it has something to say:
//   'loose'      the boards nothing holds: looseBoards' ids. It is first, because the step
//                of such a board must not be read without it, and it is the only thing
//                that marks one. A board that hangs under a held shelf is not one of
//                them: the shelf holds it, and its own step says how. See hungJoints in
//                loose.jsx.
//   'on_loose'   the boards that are held, but have a joint to a board nothing holds:
//                a rod with an end on such a divider. The step says to make that joint.
//   'no_rail'    the panels that no rail is joined to. Such a panel stands on the
//                floor, so it is not loose, but the rails are what fix the unit to the
//                back wall. Shelves may still join it to a panel that has a rail.
//   then the cut list's entries, in its order, in the words of LEFT_OUT:
//   'drawers'    the drawer boxes and their slides
//   'walls'      the shelves and rods with an end that only a side wall holds
//   'baseboard'  the boards that stand where the baseboard is
//   'fixings'    how the boards are joined to each other
//   then every note of wallMount, in their order and in their own words:
//   'settings'   a setting for the rails is not chosen
//   'no_shelf'   a section has no rail. The note names sections, not boards.
//   'studs'      no stud is found: about every rail
//   'no_stud'    the rails with no found stud a screw can go into
//   'in_way'     the rails with something in their way, and the boards that are in it
//
// `nodes` are assemblyNodes' and `joints` are all the joints of joints.jsx for them.
// `loose` are looseBoards' ids for the same two, with the joints that are made the other
// way round read that way: see hungJoints. `leftOut` is the cut list's and `notes`
// are wallMount's, for the same design with the same settings. The cut list names stored
// parts, and a node knows the stored parts it is cut for, so the two halves of a split
// shelf give its one node, once. An id that is not a node's is left out: a rail with no
// width is no node, so a note about it names no node. Nothing in the result is an object
// of what was given.
export function notCovered(nodes, joints, loose, leftOut, notes) {
  // The ids of the nodes that pass `test`, in the nodes' order.
  const where = (test) => nodes.filter(test).map((node) => node.id)
  const entries = []

  const unheld = where((node) => loose.includes(node.id))
  if (unheld.length > 0) entries.push({ what: 'loose', nodes: unheld, message: LOOSE })

  const onLoose = where((node) => !loose.includes(node.id)
    && joints.some((joint) => joint.part === node.id && loose.includes(joint.to)))
  if (onLoose.length > 0) entries.push({ what: 'on_loose', nodes: onLoose, message: ON_LOOSE })

  // The ids of the boards that a rail is joined to.
  const types = new Map(nodes.map((node) => [node.id, node.type]))
  const railed = new Set(joints.filter((joint) => types.get(joint.part) === 'rail').map((joint) => joint.to))
  const noRail = where((node) => node.type === 'panel' && !railed.has(node.id))
  if (noRail.length > 0) entries.push({ what: 'no_rail', nodes: noRail, message: NO_RAIL })

  for (const entry of leftOut) {
    if (!Object.hasOwn(LEFT_OUT, entry.what)) continue
    entries.push({
      what: entry.what,
      nodes: where((node) => node.parts.some((id) => entry.parts.includes(id))),
      message: LEFT_OUT[entry.what],
    })
  }

  // The stored parts that are in the way of a rail. wallMount's note names them only in
  // its message: their ids are in the cut list's 'rails' entry.
  const inWay = leftOut.find((entry) => entry.what === 'rails')?.parts ?? []
  for (const note of notes) {
    const about = (node) => {
      if (node.type === 'rail') return note.what === 'studs' || (note.rails ?? []).includes(node.id)
      return note.what === 'in_way' && node.parts.some((id) => inWay.includes(id))
    }
    entries.push({ what: note.what, nodes: where(about), message: note.message })
  }
  return entries
}