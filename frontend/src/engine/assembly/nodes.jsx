import { box } from '../geometry/boxes.js'

// The boards and rods to put up, as the nodes of the assembly graph: one for each row of
// the cut list, in the rows' order: { id, type, label, parts, box }.
//
// - id, type, label and parts are the row's, so a node is named as its board is in the
//   cut list. `parts` holds the ids of the stored parts the board is cut for: one id,
//   two or more for a split shelf, whose halves are one board, and none for a rail.
// - box is the space the board fills, in stored units: { x0, x1, y0, y1, z0, z1 }. A
//   split shelf's runs from its first half's left end to its last half's right end. A
//   rail's lies flat against the back wall, its top edge at the underside of the shelf it
//   sits under, between the panel faces, or side walls, it fits between.
//
// A drawer is no row of the cut list, so it is no node. A rail's id is its place from the
// left wall, so it can change when the design does, as its label can: nothing kept for
// later may be keyed on it.
//
// `rows` are the rows of a cut list that is ready, `parts` the stored parts of the same
// design, and `rails` wallMount's rails for it with the same settings. `s` holds boardT
// and rodR in stored units. None of this is checked: a row with no rail or no stored part
// throws, and a rail with no width gives a box with no height. Nothing in the result is
// an object of the rows', the parts' or the rails'.
export function assemblyNodes(rows, parts, rails, s) {
  const partsById = new Map(parts.map((part) => [part.id, part]))
  const railsById = new Map(rails.map((rail) => [rail.id, rail]))

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    label: row.label,
    parts: [...row.parts],
    box: row.type === 'rail' ? railBox(railsById.get(row.id)) : boardBox(row.parts.map((id) => partsById.get(id)), s),
  }))
}

// The box of a board cut for these stored parts, which run left to right.
function boardBox(halves, s) {
  return { ...box(halves[0], s), x1: box(halves[halves.length - 1], s).x1 }
}

function railBox(rail) {
  return { x0: rail.x0, x1: rail.x1, y0: rail.y - rail.width, y1: rail.y, z0: 0, z1: rail.thickness }
}