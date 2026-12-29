// The rows that get edge banding: the boards whose front edge shows. A toe kick shows its
// face, not an edge, a rail sits at the back under the top shelf, and a rod is not a board.
const BANDED = ['panel', 'divider', 'shelf']

// What a finish with no choice stored counts as: the editor shows these as chosen and the
// 3D view draws them. Kept in step by hand with pages/Editor/Panels/ClosetPanel.jsx,
// scene/Scene.jsx and backend/designs/finish.py.
const FINISH_DEFAULTS = { color: 'birch', rod: 'metal' }

/**
 * The lines of a shopping list, for the rows of a cut list and their sheet plan:
 *
 * - { id, what: 'sheets', count, thickness, length, width, color }: one line for each
 *   thickness the plan buys, thickest first. `length` and `width` are one sheet's, the
 *   length being the longer side as in the plan.
 * - { id, what: 'edge_banding', length, thickness, color, rows }: one line for each
 *   thickness of board, thickest first. `length` is how much to buy: the front edges
 *   added up, which is the height of each panel and divider and the span of each shelf,
 *   at their cut sizes. Nothing is added for trimming or waste. `thickness` is the
 *   board's, which the banding has to cover. `rows` holds the ids of the rows it is for,
 *   in the rows' order.
 * - { id, what: 'rods', count, lengths, length, diameter, material, rows }: one line for
 *   all the rods together. `lengths` is each rod's cut length and `rows` its row's id,
 *   both in the rows' order. `length` is the sum of `lengths`, not one rod's. A cut
 *   length is the row's, so it is already short of the space the rod hangs in by what its
 *   sockets take: see rodSocketGap in index.js.
 * - { id, what: 'rod_sockets', count, diameter }: two for each rod, one at each end.
 * - { id, what: 'wall_screws', count, name }: the screws that fix the rails to the wall
 *   studs, from `screws`. `name` is what the screw is called, as text.
 *
 * The lines come in that order, and a line with nothing to buy is left out. `id` is
 * unique in the list. Lengths are in stored units. `color` and `material` are the
 * finish's `color` and `rod`; one that is missing or empty counts as birch or metal, as
 * it does in the editor. `diameter` is twice `s.rodR`, the radius the checks and the 3D
 * view use, already in whole units: it can be 1/32 in off the setting doubled.
 * TODO(verify): that radius is the prototype's, not yet checked against rods and sockets
 * as sold.
 *
 * `rows` are cutList's rows, `plan` is their sheet plan and `s` holds rodR in stored
 * units. `screws` is cutList's: { name, count }, or null when no wall screw is counted.
 */
export function shoppingLines(rows, plan, finish, s, screws = null) {
  const color = finish?.color || FINISH_DEFAULTS.color
  const material = finish?.rod || FINISH_DEFAULTS.rod
  const diameter = 2 * s.rodR
  const sum = (lengths) => lengths.reduce((total, length) => total + length, 0)
  const lines = []

  for (const line of plan.buy) {
    lines.push({ id: `sheets-${line.thickness}`, what: 'sheets', count: line.count, thickness: line.thickness, length: line.length, width: line.width, color })
  }

  const banded = rows.filter((row) => BANDED.includes(row.type))
  const thicknesses = [...new Set(banded.map((row) => row.thickness))].sort((a, b) => b - a)
  for (const thickness of thicknesses) {
    const edges = banded.filter((row) => row.thickness === thickness)
    lines.push({
      id: `edge_banding-${thickness}`,
      what: 'edge_banding',
      length: sum(edges.map((row) => row.length)),
      thickness,
      color,
      rows: edges.map((row) => row.id),
    })
  }

  const rods = rows.filter((row) => row.type === 'rod')
  if (rods.length > 0) {
    const lengths = rods.map((row) => row.length)
    lines.push({ id: 'rods', what: 'rods', count: rods.length, lengths, length: sum(lengths), diameter, material, rows: rods.map((row) => row.id) })
    lines.push({ id: 'rod_sockets', what: 'rod_sockets', count: 2 * rods.length, diameter })
  }

  if (screws && screws.count > 0) {
    lines.push({ id: 'wall_screws', what: 'wall_screws', count: screws.count, name: screws.name })
  }
  return lines
}

/**
 * What the sheet plan put on no sheet, said for a shopping list: [{ what, rows, message }]
 * with `rows` the ids of the rows it is about.
 *
 *   'size'   boards bigger than a sheet. No line of sheets counts them, so the sheets
 *            line must not be read without this entry.
 *   'other'  rows that are neither a board nor a rod
 *
 * The plan's 'rods' entry has no place here: the rods have a line.
 */
export function offSheet(plan) {
  const entries = []
  for (const entry of plan.leftOut) {
    const n = entry.rows.length
    if (entry.what === 'size') {
      const message = n === 1
        ? '1 board is bigger than a sheet, so no sheet is bought for it.'
        : `${n} boards are bigger than a sheet, so no sheet is bought for them.`
      entries.push({ what: 'size', rows: [...entry.rows], message })
    }
    if (entry.what === 'other') {
      const message = n === 1
        ? '1 part is not cut from a sheet, so nothing in this list is for it.'
        : `${n} parts are not cut from a sheet, so nothing in this list is for them.`
      entries.push({ what: 'other', rows: [...entry.rows], message })
    }
  }
  return entries
}