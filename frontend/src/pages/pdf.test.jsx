// @vitest-environment node
// The line above runs this file without the pretend browser: its Blob garbles a PDF's bytes,
// and these tests read them. Nothing here needs a page.
//
// The two PDFs, made for real. A test can't see a drawn page, so these prove that each file
// is built without failing, has its pages, and holds the words it should. How it looks is
// checked by eye.
import { describe, it, expect, vi } from 'vitest'
import { inflateSync } from 'node:zlib'

import { shoppingPdf } from './ShoppingPdf.jsx'
import { cutPlanPdf } from './CutPlanPdf.jsx'
import fixtures from '../engine/fixtures/sheets.json'

const COLORS = { ink: '#1B1B19', muted: '#6E6C66', accent: '#2F6F5E', rule: '#BDB9B0', canvas: '#EFEDE8', paper: '#FFFFFF' }
const HEAD = { design_name: 'Bedroom closet', design_kind: 'Closet', revision: 4, generated_on: '12/21/2026', all_measured: true, not_ready: [] }
const row = (fields) => ({ spec: null, lengths: null, total_length: null, unverified: false, links: [], ...fields })

const SHEET = {
  ...HEAD,
  materials: [
    row({ id: 'board-1', qty: 2, unit: 'sheets', name: '3/4 in board, birch', spec: '48 x 96 in each' }),
    row({ id: 'rods', qty: 3, unit: 'rods', name: 'Closet rod, metal, 1 5/16 in across', lengths: [960, 960, 696], total_length: 2616 }),
    row({ id: 'screws', qty: 1, unit: 'box', name: 'Screws', unverified: true }),
  ],
  tools: [
    { id: 'tape_measure', name: 'Tape measure', status: 'have' },
    { id: 'stud_finder', name: 'Stud finder', status: 'get' },
    { id: 'saw_guide', name: 'Saw guide', status: 'unknown' },
  ],
}

const sheetsOf = (start) => fixtures.cases.find((c) => c.name.startsWith(start)).result.sheets
const PLAN = {
  ...HEAD,
  rows: [
    { id: 'panel-1', label: 'Panel 1', length: 2664, width: 448, thickness: 24 },
    { id: 'rod-1', label: 'Rod 1', length: 960, width: null, thickness: null },
  ],
  notes: ['Screws and other fixings are not in this list yet.'],
  sheets: sheetsOf('ten boards on two sheets'),
  kerf: 4,
  sheet_notes: ['3 rods are not cut from a sheet.'],
}

const squash = (text) => text.replace(/[\s\u00a0]+/g, '')

// What a PDF file is, read from its bytes: that it is one, how many pages it has, and the
// words drawn on them. Each page's drawing is a compressed stream, and each run of text in
// it is written as hex between < and >.
async function read(blob) {
  const bytes = Buffer.from(await blob.arrayBuffer())
  const file = bytes.toString('latin1')
  const words = []
  for (const start of file.matchAll(/stream\r?\n/g)) {
    if (file.slice(start.index - 3, start.index) === 'end') continue
    const from = start.index + start[0].length
    let drawing
    try { drawing = inflateSync(bytes.subarray(from, file.indexOf('endstream', from))).toString('latin1') } catch { continue }
    for (const run of drawing.matchAll(/\[((?:<[0-9a-fA-F]+>|-?[\d.]+|\s)+)\]\s*TJ/g)) {
      words.push([...run[1].matchAll(/<([0-9a-fA-F]+)>/g)].map((hex) => Buffer.from(hex[1], 'hex').toString('latin1')).join(''))
    }
  }
  return {
    isPdf: file.startsWith('%PDF-'),
    pages: (file.match(/\/Type\s*\/Page[^s]/g) ?? []).length,
    type: blob.type,
    // A line of text is drawn in pieces, and a long one is broken where it wraps, so the
    // words are kept with every space taken out. `squash` does the same to what a test
    // looks for.
    words: squash(words.join('')),
  }
}

describe('the shopping list PDF', () => {
  it('is one page for a closet\'s list, with tools and an unverified row', async () => {
    const made = await read(await shoppingPdf(SHEET, COLORS))
    expect(made).toMatchObject({ isPdf: true, pages: 1, type: 'application/pdf' })
    for (const words of ['Shopping list', 'Bedroom closet', 'All dimensions measured', '3/4 in board, birch', '21 3/4 in', 'Unverified', 'Tools for this build', 'Buy or borrow', 'Not sure yet, check', 'You have it', 'page 1']) {
      expect(made.words, words).toContain(squash(words))
    }
  })

  it('says what has to be bought that no row covers', async () => {
    const made = await read(await shoppingPdf({ ...SHEET, notes: ['1 board is bigger than a sheet, so no sheet is bought for it.'] }, COLORS))
    expect(made).toMatchObject({ isPdf: true, pages: 1 })
    for (const words of ['Not in this list', '1 board is bigger than a sheet, so no sheet is bought for it.', '81 3/4 in altogether']) {
      expect(made.words, words).toContain(squash(words))
    }
    expect((await read(await shoppingPdf(SHEET, COLORS))).words).not.toContain(squash('Not in this list'))
  })

  it('is built with no tools and no materials too', async () => {
    expect(await read(await shoppingPdf({ ...SHEET, materials: [], tools: [] }, COLORS))).toMatchObject({ isPdf: true, pages: 1 })
  })
})

describe('the cut list PDF', () => {
  it('gives the table a page and each of the two sheets a page of its own', async () => {
    const made = await read(await cutPlanPdf(PLAN, COLORS))
    expect(made).toMatchObject({ isPdf: true, pages: 3, type: 'application/pdf' })
    for (const words of ['Cut list', 'Boards and rods', 'Panel 1', '83 1/4 in', 'Sheets', 'The plan allows 1/8 in for each saw cut.', '3 rods are not cut from a sheet.', 'Rip the sheet at 14 in: strip A.', 'Crosscut strip F at 18 3/4 in: Shelf 4.', 'Left over: 2 x 96 in', 'Also needed', 'Screws and other fixings are not in this list yet.', 'page 3']) {
      expect(made.words, words).toContain(squash(words))
    }
  })

  it('lists each rail with the studs its screws go into', async () => {
    const fixing = [{ id: 'rail-1', label: 'Rail 1', studs: [512, 656] }, { id: 'rail-2', label: 'Rail 2', studs: [] }]
    const made = await read(await cutPlanPdf({ ...PLAN, fixing, fixing_notes: ['1 rail has no found stud a screw can go into.'] }, COLORS))
    expect(made.isPdf).toBe(true)
    for (const words of ['Fixing to the wall', 'Screw into the stud at', 'Rail 1', '16 in, 20 1/2 in', 'No stud found yet', '1 rail has no found stud a screw can go into.']) {
      expect(made.words, words).toContain(squash(words))
    }
    expect((await read(await cutPlanPdf(PLAN, COLORS))).words).not.toContain(squash('Fixing to the wall'))
  })

  it('is built for a plan with no sheet but a note, and for a sheet that is one board', async () => {
    const noSheet = { ...PLAN, sheets: [], sheet_notes: ['1 board is bigger than a sheet, so it is not in this plan.'] }
    const bare = await read(await cutPlanPdf(noSheet, COLORS))
    expect(bare).toMatchObject({ isPdf: true, pages: 1 })
    expect(bare.words).toContain(squash('1 board is bigger than a sheet, so it is not in this plan.'))
    expect(bare.words).not.toContain(squash('Measure each rip'))

    const whole = sheetsOf('a board as wide and as long as the sheet')
    const oneBoard = await read(await cutPlanPdf({ ...PLAN, sheets: whole, sheet_notes: [] }, COLORS))
    expect(oneBoard.isPdf).toBe(true)
    expect(oneBoard.words).toContain(squash(`No cuts: the whole sheet is ${whole[0].boards[0].label}.`))
  })

  it('lets a sheet with many cuts run onto another page, so no cut is lost off the paper', async () => {
    // One sheet's cuts, five times over: far more lines than fit under a drawing.
    const [first] = sheetsOf('ten boards on two sheets')
    const long = { ...first, cuts: Array.from({ length: 5 }, () => first.cuts).flat().map((cut, index) => ({ ...cut, n: index + 1 })) }
    // The renderer warns when a block that may not be split is taller than a page: it then
    // draws the block past the bottom of the paper.
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const made = await read(await cutPlanPdf({ ...PLAN, rows: [], notes: [], sheets: [long] }, COLORS))
    const tooTall = warned.mock.calls.filter((call) => /can't wrap between pages/.test(String(call[0])))
    warned.mockRestore()
    expect(made.isPdf).toBe(true)
    expect(made.pages).toBeGreaterThan(1)
    expect(tooTall).toEqual([])
    // Every one of the 45 cuts is there, the last as well as the first.
    expect(made.words).toContain(squash('1. Rip the sheet at 14 in: strip A.'))
    expect(made.words).toContain(squash('45. Crosscut strip D at 18 3/4 in: Toe kick 1.'))
  })
})
