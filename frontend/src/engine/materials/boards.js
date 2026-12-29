import { box } from '../geometry/boxes.js'
import { holds } from '../validate/support.js'

// What a part is called in a label. The same words as the editor's part panel.
const NAMES = { panel: 'Panel', shelf: 'Shelf', divider: 'Divider', kick: 'Toe kick', rod: 'Rod', drawer: 'Drawer' }

// The order of the rows: by type, then by the number in the label.
const ORDER = ['panel', 'shelf', 'divider', 'kick', 'rod']

// The number in an id such as "shelf-3", as text. Null for an id of any other form.
function numberIn(part) {
  const prefix = `${part.type}-`
  const rest = part.id.slice(prefix.length)
  return part.id.startsWith(prefix) && /^[0-9]+$/.test(rest) ? rest : null
}

// "Shelf 3" for the part with the id "shelf-3". An id of another form is used whole.
// It comes from the id, which never changes, so a label written on a board stays right
// when other parts are added or removed.
export function partLabel(part) {
  return `${NAMES[part.type]} ${numberIn(part) ?? part.id}`
}

// The number in the label, for sorting. An id of another form sorts last.
function numberOf(part) {
  const number = numberIn(part)
  return number === null ? Infinity : Number(number)
}

// The boards and rods to cut, one row for each:
//   { id, label, type, parts, length, width, thickness, nominal, allowances }
//
// - `parts` holds the ids of the stored parts the row is cut for. It is one id except
//   for a split shelf, whose halves are one board. `id` and `label` are those of the
//   half stored first.
// - `length` is a panel's or a divider's height, and the span from side to side of a
//   shelf or a toe kick. A rod's is the length to cut it at, which is less than its span
//   when it hangs in sockets: see socketed. `width` is the board's other side: its
//   depth, or the height of a toe kick. A rod has no width or thickness (null).
// - `nominal` is { length, width } as the design stores them, and `allowances` is a
//   list of { name, on, amount } where `on` is 'length' or 'width'. Each cut size is
//   its nominal size less the allowances on it. The one allowance there is so far is a
//   rod's 'rod_sockets': every board has an empty list, and its two sizes are the same.
//
// Rows are in the order of ORDER, then of the number in the label. Drawers are not
// rows. `s` holds boardT, rodR and rodSocketGap in stored units, and `W` is the width of
// the space, which says when an end is at a side wall. The parts must have passed
// validateParts.
export function boardRows(parts, s, W) {
  const found = []   // { first, row }: `first` is the stored part the row is named after
  const add = (type, group, length, width) => {
    const first = group.reduce((a, b) => (parts.indexOf(b) < parts.indexOf(a) ? b : a))
    found.push({
      first,
      row: {
        id: first.id,
        label: partLabel(first),
        type,
        parts: group.map((part) => part.id),
        length,
        width,
        thickness: width === null ? null : s.boardT,
        nominal: { length, width },
        allowances: [],
      },
    })
  }

  for (const part of parts) {
    if (part.type === 'panel' || part.type === 'divider') add(part.type, [part], part.h, part.d)
    if (part.type === 'kick') add('kick', [part], part.x1 - part.x0, part.h)
    if (part.type === 'rod') add('rod', [part], part.x1 - part.x0, null)
  }
  for (const board of shelfBoards(parts)) add('shelf', board.halves, board.x1 - board.x0, board.d)

  // Ids are unique, so two rows never tie on all three.
  const byPlace = (a, b) => ORDER.indexOf(a.row.type) - ORDER.indexOf(b.row.type)
    || compare(numberOf(a.first), numberOf(b.first))
    || parts.indexOf(a.first) - parts.indexOf(b.first)
  const rows = found.sort(byPlace).map(({ row }) => row)
  const walls = wallEnds(parts, rows, W, s)
  return rows.map((row) => (row.type === 'rod' ? socketed(row, walls, s.rodSocketGap) : row))
}

// A rod's row with the rod cut to hang in its sockets. The back of a socket takes up some
// of the space between the two faces, so a rod as long as that space does not drop in:
// `gap` is taken off its length for each of its ends that hangs in a socket. See
// rodSocketGap in index.js for where the figure is from. An end hangs in a socket when a
// panel or a divider holds it, and not when only a side wall does: `walls` are wallEnds'
// for the same rows, the ends the 'walls' entry of the cut list names, and the steps give
// those ends no socket by the same rule (groundJoints in assembly/joints.jsx). So a rod
// between two boards is cut twice `gap` short of its span, a rod with one end at a bare
// wall once, and a rod from wall to wall not at all.
//
// A `gap` that is not a number above zero takes nothing off, and neither does one that
// would leave the rod no length: a length of zero or less must never reach a list.
function socketed(row, walls, gap) {
  const sockets = ['left', 'right'].filter((end) => !walls.some((wall) => wall.row === row.id && wall.end === end)).length
  const amount = sockets * gap
  if (!(amount > 0) || amount >= row.length) return row
  return { ...row, length: row.length - amount, allowances: [{ name: 'rod_sockets', on: 'length', amount }] }
}

// Infinity - Infinity is not a number, so the two are compared, not subtracted.
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

// The shelf boards: { x0, x1, y, z, d, halves }. Shelves that meet end to end at the
// same height are one board when they are also the same depth, the same distance from
// the back wall. Halves of different depths are two boards. `halves` runs left to right.
function shelfBoards(parts) {
  const shelves = parts.filter((part) => part.type === 'shelf').sort((a, b) => a.x0 - b.x0)
  const boards = []
  for (const shelf of shelves) {
    const board = boards.find((b) => b.y === shelf.y && b.z === shelf.z && b.d === shelf.d && b.x1 === shelf.x0)
    if (board) {
      board.x1 = shelf.x1
      board.halves.push(shelf)
    } else {
      boards.push({ x0: shelf.x0, x1: shelf.x1, y: shelf.y, z: shelf.z, d: shelf.d, halves: [shelf] })
    }
  }
  return boards
}

// The rails to cut, one row for each rail that has a width, in the rails' order. `rails`
// are wallMount's: see mount/index.jsx. A row has the shape of boardRows' rows. A rail is
// not a stored part, so `parts` is empty, and its id and label come from its place: "Rail 1"
// is the rail nearest the left wall. So a rail's label, unlike a part's, can change when the
// design does. A rail fits between the faces it is fixed to, so its length is that span
// with nothing taken off, as a shelf's is.
export function railRows(rails) {
  return rails.filter((rail) => rail.width !== null).map((rail) => ({
    id: rail.id,
    label: `Rail ${rail.id.slice('rail-'.length)}`,
    type: 'rail',
    parts: [],
    length: rail.length,
    width: rail.width,
    thickness: rail.thickness,
    nominal: { length: rail.length, width: rail.width },
    allowances: [],
  }))
}

// The ends of shelf boards and rods that only a side wall holds: [{ row, end }], where
// `row` is the id of the board's or rod's row and `end` is 'left' or 'right'. An end at
// a wall that also rests on the top of a panel standing there is held by the panel, and
// is not listed. In row order, left before right. `W` is the width of the space.
export function wallEnds(parts, rows, W, s) {
  const boards = parts
    .filter((part) => part.type === 'panel' || part.type === 'divider')
    .map((part) => box(part, s))
  const byId = new Map(parts.map((part) => [part.id, part]))

  const ends = []
  for (const row of rows) {
    if (row.type !== 'shelf' && row.type !== 'rod') continue
    const isShelf = row.type === 'shelf'
    const halves = row.parts.map((id) => byId.get(id))
    // The box of the whole board: from the first half's left end to the last one's right.
    const b = { ...box(halves[0], s), x1: box(halves[halves.length - 1], s).x1 }

    for (const end of ['left', 'right']) {
      const left = end === 'left'
      const x = left ? b.x0 : b.x1
      const atWall = left ? x === 0 : x === W
      if (atWall && !boards.some((board) => holds(board, b, x, left, isShelf))) ends.push({ row: row.id, end })
    }
  }
  return ends
}
