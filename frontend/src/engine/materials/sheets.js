// The row types that are cut from a sheet. A rail is a board like the others: it is as
// thick as they are, so it is cut from the same sheets. A row of any other type (a rod
// today) is never put on one, whatever sizes it carries.
const SHEET_TYPES = ['panel', 'shelf', 'divider', 'kick', 'rail']

// What a strip is called: "A" to "Z", then "AA", "AB" and on. Strips are named through
// the whole plan, not sheet by sheet, so two loose strips never share a name.
function stripName(i) {
  const letter = String.fromCharCode(65 + (i % 26))
  return i < 26 ? letter : stripName(Math.floor(i / 26) - 1) + letter
}

// The side of a piece each kind of cut divides, and where along the sheet that side
// starts: a rip runs along the length and divides the width, a crosscut runs across and
// divides the length.
const DIVIDES = { rip: { at: 'y', size: 'width' }, crosscut: { at: 'x', size: 'length' } }

// A piece of a sheet, as a cut names it: see `cuts` in stripPlan. `where` is where it
// lies and its size: { x, y, length, width }.
function piece(kind, where, names = {}) {
  const { strip = null, row = null, label = null } = names
  return { kind, strip, row, label, x: where.x, y: where.y, length: where.length, width: where.width }
}

/**
 * The cuts that divide one piece into `parts` along one side, added to `cuts` in order.
 * Returns the piece each part comes out as.
 *
 * `parts` is [{ size, as }], from the piece's near edge and one saw cut apart, all inside
 * the piece and each a size above zero; `as` names a part's piece from where it lies. Each cut takes the next part off what is
 * left. The last part gets no cut of its own when it reaches the far edge, or stops less
 * than a saw cut short of it: it is what the cut before it leaves, or the piece itself
 * when it is the only part. `rest` and `offcut` name what a cut leaves when that is cut
 * again, and when nothing more comes from it.
 */
function divide(type, whole, parts, kerf, { rest, offcut }, cuts) {
  const { at, size } = DIVIDES[type]
  const end = whole[at] + whole[size]
  const takesEdge = (start, part) => end - (start + part.size) < kerf
  const out = []
  let on = whole
  parts.forEach((part, i) => {
    // Only the last part can take the edge: one after it would need room that is not there.
    if (takesEdge(on[at], part)) return out.push(on)
    const gives = part.as({ ...on, [size]: part.size })
    const start = on[at] + part.size + kerf
    const left = { ...on, [at]: start, [size]: end - start }
    const next = parts[i + 1]
    let leaves = null   // the saw cut takes all that is left
    if (next) leaves = takesEdge(start, next) ? next.as(left) : rest(left)
    else if (left[size] > 0) leaves = offcut(left)
    cuts.push({ n: cuts.length + 1, type, on: { ...on }, measure: part.size, gives, leaves })
    out.push(gives)
    on = leaves
  })
  return out
}

/**
 * The cuts for one sheet, in order: every rip, then each strip's crosscuts.
 * `strips` is [{ name, width, placed: [{ row, x }] }] in order across the sheet.
 */
function sheetCuts(strips, s) {
  const cuts = []
  // A strip that is one board from end to end comes off the sheet as that board.
  const oneBoard = (strip) => strip.placed.length === 1 && s.sheetL - strip.placed[0].row.length < s.kerf
  const board = (strip, row) => (where) => piece('board', where, { strip: strip.name, row: row.id, label: row.label })

  const sheet = piece('sheet', { x: 0, y: 0, length: s.sheetL, width: s.sheetW })
  const ripped = divide('rip', sheet, strips.map((strip) => ({
    size: strip.width,
    as: oneBoard(strip) ? board(strip, strip.placed[0].row) : (where) => piece('strip', where, { strip: strip.name }),
  })), s.kerf, { rest: (where) => piece('rest', where), offcut: (where) => piece('offcut', where) }, cuts)

  strips.forEach((strip, i) => {
    // One strip as wide as the sheet is never ripped: its crosscuts are made on the sheet.
    const on = ripped[i].kind === 'sheet' ? { ...ripped[i], strip: strip.name } : ripped[i]
    const named = { strip: strip.name }
    divide('crosscut', on, strip.placed.map(({ row }) => ({ size: row.length, as: board(strip, row) })),
      s.kerf, { rest: (where) => piece('rest', where, named), offcut: (where) => piece('offcut', where, named) }, cuts)
  })
  return cuts
}

/**
 * The strip plan: which sheet each board of a cut list is cut from, where on it, and the
 * saw cuts that get it out. Returns { sheets, buy, leftOut, notes, kerf }.
 *
 * A sheet is ripped into strips along its length, and each strip is cut to length into
 * boards. Every board in a strip is exactly the strip's width, so a strip is one saw
 * setting, and a board is never turned: its length always runs along the sheet's length.
 *
 * - sheets: [{ n, thickness, length, width, boards, cuts, offcuts }], numbered from 1,
 *   the thickest boards' sheets first. `boards` is where each board lies:
 *   { row, label, strip, x, y, length, width }. `row` and `label` are the cut list
 *   row's id and label, so a split shelf is one board here as it is one row there. `x`
 *   runs along the sheet's length and `y` across its width, both from the same corner.
 *   `length` and `width` are the row's cut size. Boards and strips are one saw cut
 *   (`kerf`) apart.
 * - a sheet's cuts: [{ n, type, on, measure, gives, leaves }], numbered from 1 in the
 *   order to make them. Each cut goes straight through one piece, from edge to edge,
 *   and that piece is the sheet or one an earlier cut gave or left. This plan makes
 *   every rip first, then each strip's crosscuts. That order is this plan's rule and
 *   not part of the shape: read the order from `n`, never from `type`.
 *     type     'rip' runs along the sheet's length and divides the piece's width;
 *              'crosscut' runs across it and divides the piece's length
 *     on       the piece the cut is made on
 *     measure  from the near edge of `on` (its `y` for a rip, its `x` for a crosscut)
 *              to the saw cut, which takes the next `kerf` past that
 *     gives    the piece on the near side of the saw cut, `measure` wide or long
 *     leaves   the piece on the far side, or null when the saw cut takes all of it
 *   A piece is { kind, strip, row, label, x, y, length, width }, where it lies on the
 *   sheet and at the size it comes out. `kind` is:
 *     'sheet'   the whole sheet
 *     'rest'    what is left of the sheet (`strip` is null) or of a strip, to cut again
 *     'strip'   a whole strip, to cut again
 *     'board'   a board of `boards`: `row` and `label` say which
 *     'offcut'  wood no board comes from
 *   `strip` is the name of the strip the piece is, or is part of, and null for a piece
 *   that is not inside one strip. `row` and `label` are null for all but a board. A
 *   strip that is one board from end to end comes off as that board. A sheet that is
 *   one strip from side to side is never ripped, so that strip's crosscuts are made on
 *   the 'sheet' piece, which then carries the strip's name. A cut is never made on a
 *   board or an offcut. Read the other kinds from `kind`, not from the type of cut.
 *   A board that reaches the far end or side of its sheet, or stops less than a saw cut
 *   short of it, gets no cut there (see `notes`): its piece runs to the sheet's edge, so
 *   it can be longer or wider than the board in `boards`, by less than a saw cut, and so
 *   can the strip it is cut from and that strip's offcut. The size to cut a board to is
 *   the one in `boards`. A sheet that is one such board from end to end and from side to
 *   side has no cuts, and that board has no piece: it is the whole sheet.
 * - a sheet's offcuts: the 'offcut' pieces its cuts leave, in the order of the cuts. The
 *   'board' pieces of the cuts, the offcuts and the saw cuts cover the sheet exactly.
 * - buy: [{ thickness, length, width, count }]: the sheets to buy, one line for each
 *   thickness, thickest first.
 * - leftOut: the rows that are on no sheet, as [{ what, rows, message }] where `rows`
 *   holds row ids:
 *     'size'   boards longer or wider than a sheet
 *     'rods'   rods, which are not cut from a sheet
 *     'other'  rows of any other type this plan does not know as a board
 *   In that order. Every row is on exactly one sheet or in exactly one of these.
 * - notes: [{ what, rows, message }]. 'sheet_edge' names the boards that reach the far
 *   end or the far side of their sheet, or stop less than a saw cut short of it. No full
 *   saw cut sets their size there, so it depends on the size of the sheet as sold.
 *   'rails_only' names the rails on a sheet that holds nothing but rails: that sheet is
 *   bought for them alone.
 * - kerf: what one saw cut removes, in stored units.
 *
 * The order is fixed: boards go widest first, then longest, then in the order of the
 * rows. Each goes in the first strip of its own width with room for it, and each strip
 * on the first sheet with room for it. A board never shares a strip with a wider one, so
 * a board of an odd width takes a strip of its own.
 *
 * `rows` are cutList's rows. `s` holds sheetL, sheetW and kerf in stored units.
 */
export function stripPlan(rows, s) {
  const onSheet = rows.filter((row) => SHEET_TYPES.includes(row.type))
  const fits = (row) => row.length <= s.sheetL && row.width <= s.sheetW
  const ids = (list) => list.map((row) => row.id)

  const leftOut = []
  // First, because a count of sheets must not be read without it.
  const big = onSheet.filter((row) => !fits(row))
  if (big.length > 0) {
    const message = big.length === 1
      ? '1 board is bigger than a sheet, so it is not in this plan.'
      : `${big.length} boards are bigger than a sheet, so they are not in this plan.`
    leftOut.push({ what: 'size', rows: ids(big), message })
  }
  const rods = rows.filter((row) => row.type === 'rod')
  if (rods.length > 0) {
    const message = rods.length === 1 ? '1 rod is not cut from a sheet.' : `${rods.length} rods are not cut from a sheet.`
    leftOut.push({ what: 'rods', rows: ids(rods), message })
  }
  const other = rows.filter((row) => row.type !== 'rod' && !SHEET_TYPES.includes(row.type))
  if (other.length > 0) {
    const message = other.length === 1 ? '1 part is not cut from a sheet.' : `${other.length} parts are not cut from a sheet.`
    leftOut.push({ what: 'other', rows: ids(other), message })
  }

  const sheets = []
  const buy = []
  let named = 0   // the strips named so far
  const thicknesses = [...new Set(onSheet.filter(fits).map((row) => row.thickness))].sort((a, b) => b - a)
  for (const thickness of thicknesses) {
    const inOrder = onSheet
      .filter((row) => row.thickness === thickness && fits(row))
      .sort((a, b) => b.width - a.width || b.length - a.length || rows.indexOf(a) - rows.indexOf(b))

    // Each board goes in the first strip of its own width with room for it. `next` is
    // where the strip's next board would start: one saw cut past the last one.
    const strips = []   // { width, placed: [{ row, x }], next }
    for (const row of inOrder) {
      let strip = strips.find((each) => each.width === row.width && each.next + row.length <= s.sheetL)
      if (!strip) strips.push(strip = { width: row.width, placed: [], next: 0 })
      strip.placed.push({ row, x: strip.next })
      strip.next += row.length + s.kerf
    }

    // Each strip goes on the first sheet with room for it across the width.
    const piles = []    // { laid: [{ strip, y }], next }
    for (const strip of strips) {
      let pile = piles.find((each) => each.next + strip.width <= s.sheetW)
      if (!pile) piles.push(pile = { laid: [], next: 0 })
      pile.laid.push({ strip, y: pile.next })
      pile.next += strip.width + s.kerf
    }

    for (const pile of piles) {
      const laid = pile.laid.map(({ strip, y }) => ({ ...strip, y, name: stripName(named++) }))
      const boards = laid.flatMap((strip) => strip.placed.map(({ row, x }) => (
        { row: row.id, label: row.label, strip: strip.name, x, y: strip.y, length: row.length, width: row.width }
      )))
      const cuts = sheetCuts(laid, s)
      const offcuts = cuts.filter((cut) => cut.leaves?.kind === 'offcut').map((cut) => ({ ...cut.leaves }))
      sheets.push({ n: sheets.length + 1, thickness, length: s.sheetL, width: s.sheetW, boards, cuts, offcuts })
    }
    buy.push({ thickness, length: s.sheetL, width: s.sheetW, count: piles.length })
  }

  // A board with less than a saw cut between it and the far end or side of its sheet.
  const atEdge = sheets.flatMap((sheet) => sheet.boards
    .filter((board) => s.sheetL - (board.x + board.length) < s.kerf || s.sheetW - (board.y + board.width) < s.kerf)
    .map((board) => board.row))
  const notes = []
  if (atEdge.length > 0) {
    const message = atEdge.length === 1
      ? '1 board reaches the far end or side of its sheet, or stops less than a saw cut short of it. Check the size of the sheet before you cut.'
      : `${atEdge.length} boards reach the far end or side of their sheet, or stop less than a saw cut short of it. Check the size of the sheet before you cut.`
    notes.push({ what: 'sheet_edge', rows: atEdge, message })
  }

  // A sheet that holds nothing but rails is bought for them alone. Say so, and which.
  const typeOf = new Map(rows.map((row) => [row.id, row.type]))
  const forRails = sheets.filter((sheet) => sheet.boards.every((board) => typeOf.get(board.row) === 'rail'))
  if (forRails.length > 0) {
    const names = (sheet) => {
      const labels = sheet.boards.map((board) => board.label)
      return labels.length < 2 ? labels.join('') : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
    }
    const message = forRails.map((sheet) => `Sheet ${sheet.n} is bought only for ${names(sheet)}.`).join(' ')
    notes.push({ what: 'rails_only', rows: forRails.flatMap((sheet) => sheet.boards.map((board) => board.row)), message })
  }

  return { sheets, buy, leftOut, notes, kerf: s.kerf }
}
