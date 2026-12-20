// The row types that are cut from a sheet. A row of any other type (a rod today) is
// never put on one, whatever sizes it carries.
const SHEET_TYPES = ['panel', 'shelf', 'divider', 'kick']

// What a strip is called: "A" to "Z", then "AA", "AB" and on. Strips are named through
// the whole plan, not sheet by sheet, so two loose strips never share a name.
function stripName(i) {
  const letter = String.fromCharCode(65 + (i % 26))
  return i < 26 ? letter : stripName(Math.floor(i / 26) - 1) + letter
}

/**
 * The strip plan: which sheet each board of a cut list is cut from, and where on it.
 * Returns { sheets, buy, leftOut, notes, kerf }.
 *
 * A sheet is ripped into strips along its length, and each strip is cut to length into
 * boards. Every board in a strip is exactly the strip's width, so a strip is one saw
 * setting, and a board is never turned: its length always runs along the sheet's length.
 *
 * - sheets: [{ n, thickness, length, width, boards }], numbered from 1, the thickest
 *   boards' sheets first. `boards` is where each board lies:
 *   { row, label, strip, x, y, length, width }. `row` and `label` are the cut list
 *   row's id and label, so a split shelf is one board here as it is one row there. `x`
 *   runs along the sheet's length and `y` across its width, both from the same corner.
 *   `length` and `width` are the row's cut size. Boards and strips are one saw cut
 *   (`kerf`) apart.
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
      const boards = pile.laid.flatMap(({ strip, y }) => {
        const name = stripName(named++)
        return strip.placed.map(({ row, x }) => (
          { row: row.id, label: row.label, strip: name, x, y, length: row.length, width: row.width }
        ))
      })
      sheets.push({ n: sheets.length + 1, thickness, length: s.sheetL, width: s.sheetW, boards })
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

  return { sheets, buy, leftOut, notes, kerf: s.kerf }
}
