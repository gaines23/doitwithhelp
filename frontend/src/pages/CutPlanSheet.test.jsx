// The cut list sheet shows the plain object it is given and works nothing out.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import CutPlanSheet from './CutPlanSheet.jsx'
import { theme } from '../ui/theme.jsx'
import fixtures from '../engine/fixtures/sheets.json'

// The engine's own plan for a closet: ten boards on two sheets.
const SHEETS = fixtures.cases.find((c) => c.name.startsWith('ten boards on two sheets')).result.sheets

const PLAN = {
  design_name: 'Bedroom closet',
  design_kind: 'Closet',
  revision: 4,
  generated_on: '12/21/2026',
  all_measured: true,
  not_ready: [],
  rows: [
    { id: 'panel-1', label: 'Panel 1', length: 2664, width: 448, thickness: 24 },
    { id: 'kick-1', label: 'Toe kick 1', length: 600, width: 112, thickness: 24 },
    { id: 'rod-1', label: 'Rod 1', length: 960, width: null, thickness: null },
  ],
  notes: ['Screws and other fixings are not in this list yet.'],
  sheets: SHEETS,
  kerf: 4,
  sheet_notes: ['3 rods are not cut from a sheet.'],
}

function renderSheet(plan) {
  return render(
    <ThemeProvider theme={theme}>
      <CutPlanSheet plan={plan} />
    </ThemeProvider>,
  )
}

const region = (name) => screen.getByRole('region', { name })

afterEach(cleanup)

describe('a cut list that is ready', () => {
  it('shows the header: the title, the design, the measured mark and the revision', () => {
    renderSheet(PLAN)
    expect(screen.getByRole('heading', { level: 1, name: 'Cut list' })).toBeInTheDocument()
    expect(screen.getByText('Bedroom closet · Closet')).toBeInTheDocument()
    expect(screen.getByText('All dimensions measured')).toBeInTheDocument()
    expect(screen.getByText('Revision 4 · 12/21/2026')).toBeInTheDocument()
  })

  it('lists each board and rod with its sizes, and leaves a rod\'s width and thickness empty', () => {
    renderSheet(PLAN)
    const table = within(region('Boards and rods')).getByRole('table')
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Cut', 'Part', 'Length', 'Width', 'Thickness'])
    const rows = within(table).getAllByRole('row').slice(1)
    // The first cell of a row is its tick box.
    expect(rows.map((row) => [...row.children].slice(1).map((cell) => cell.textContent))).toEqual([
      ['Panel 1', '83 1/4 in', '14 in', '3/4 in'],
      ['Toe kick 1', '18 3/4 in', '3 1/2 in', '3/4 in'],
      ['Rod 1', '30 in', '', ''],
    ])
    expect(screen.getByText(/^3 to cut/)).toBeInTheDocument()
  })

  it('keeps the table a table: only its head and body, with the sheets after it', () => {
    const { container } = renderSheet(PLAN)
    const table = container.querySelector('table')
    expect([...table.children].map((child) => child.tagName)).toEqual(['THEAD', 'TBODY'])
    expect(region('Sheets').closest('table')).toBeNull()
    expect([...container.querySelectorAll('article > section')].map((section) => section.getAttribute('aria-label'))).toEqual(['Boards and rods', 'Sheets', 'Also needed'])
  })

  it('says how to measure, with the saw cut the plan allows', () => {
    renderSheet(PLAN)
    const sheets = region('Sheets')
    expect(within(sheets).getByText(/^Measure each rip from the top edge of its piece in the drawing/)).toHaveTextContent('The plan allows 1/8 in for each saw cut.')
    expect(within(sheets).getByText('3 rods are not cut from a sheet.')).toBeInTheDocument()
    expect(within(sheets).getByText('2 to cut up')).toBeInTheDocument()
  })

  it('shows each sheet with its size, its drawing, its cuts and what is left over', () => {
    renderSheet(PLAN)
    const sheets = region('Sheets')
    expect(within(sheets).getAllByRole('img').map((drawing) => drawing.getAttribute('aria-label'))).toEqual(['Drawing of sheet 1', 'Drawing of sheet 2'])
    expect(within(sheets).getAllByText(/3\/4 in board, 48 x 96 in/)).toHaveLength(2)

    const cuts = within(sheets).getByRole('list', { name: 'Cuts for sheet 1' })
    const items = within(cuts).getAllByRole('listitem')
    expect(items).toHaveLength(9)
    expect(items[0]).toHaveTextContent('Rip the sheet at 14 in: strip A.')
    expect(items[8]).toHaveTextContent('Crosscut strip D at 18 3/4 in: Toe kick 1.')
    expect(within(within(sheets).getByRole('list', { name: 'Cuts for sheet 2' })).getAllByRole('listitem')).toHaveLength(7)

    const leftOver = within(sheets).getAllByText(/^Left over:/)
    expect(leftOver).toHaveLength(2)
    expect(leftOver[0]).toHaveTextContent('Left over: 2 x 96 in, 14 x 12 5/8 in, 14 x 12 5/8 in, 14 x 2 in, 3 1/2 x 77 1/8 in')
  })

  it('draws the sheets as pictures: no board can be clicked', () => {
    const { container } = renderSheet(PLAN)
    expect(container.querySelectorAll('svg rect').length).toBeGreaterThan(10)
    expect(container.querySelector('.cursor-pointer')).toBeNull()
  })

  it('lists each rail with the studs its screws go into, then what the engine says about them', () => {
    const fixing = [{ id: 'rail-1', label: 'Rail 1', studs: [512, 656] }, { id: 'rail-2', label: 'Rail 2', studs: [] }]
    renderSheet({ ...PLAN, fixing, fixing_notes: ['1 rail has no found stud a screw can go into.'] })
    const section = region('Fixing to the wall')
    expect(within(section).getAllByRole('row').map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
      ['Rail', 'Screw into the stud at'],
      ['Rail 1', '16 in, 20 1/2 in'],
      ['Rail 2', 'No stud found yet'],
    ])
    expect(within(section).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['1 rail has no found stud a screw can go into.'])
    // After the sheets and before what else is needed.
    expect(region('Sheets').compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(section.compareDocumentPosition(region('Also needed')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('says why there is no rail when the design has none: the note, and no table', () => {
    const note = '3 sections have no shelf lying on the panels across the top, so no rail goes there.'
    renderSheet({ ...PLAN, fixing: [], fixing_notes: [note] })
    const section = region('Fixing to the wall')
    expect(within(section).queryByRole('table')).not.toBeInTheDocument()
    expect(within(section).getAllByRole('listitem').map((item) => item.textContent)).toEqual([note])
  })

  it('has no fixing section when there is no rail and nothing to say, or the plan was made before it had one', () => {
    renderSheet({ ...PLAN, fixing: [], fixing_notes: [] })
    expect(screen.queryByRole('region', { name: 'Fixing to the wall' })).not.toBeInTheDocument()
    cleanup()
    renderSheet(PLAN)
    expect(screen.queryByRole('region', { name: 'Fixing to the wall' })).not.toBeInTheDocument()
  })

  it('says there is nothing to cut for a design with no parts, and shows no empty table', () => {
    renderSheet({ ...PLAN, rows: [], sheets: [], kerf: null, sheet_notes: [], notes: [] })
    expect(screen.getByText('Nothing to cut yet: this design has no parts.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows no sheets section when no sheet is cut up', () => {
    renderSheet({ ...PLAN, sheets: [], kerf: null, sheet_notes: [] })
    expect(screen.queryByRole('region', { name: 'Sheets' })).not.toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('still says a board is too big for a sheet when no sheet is cut up', () => {
    const note = '1 board is bigger than a sheet, so it is not in this plan.'
    renderSheet({ ...PLAN, sheets: [], kerf: 4, sheet_notes: [note] })
    const sheets = region('Sheets')
    expect(within(sheets).getByText(note)).toBeInTheDocument()
    expect(within(sheets).getByText('0 to cut up')).toBeInTheDocument()
    // With nothing to cut there is nothing to measure, and no drawing.
    expect(within(sheets).queryByText(/^Measure each rip/)).not.toBeInTheDocument()
    expect(within(sheets).queryByRole('img')).not.toBeInTheDocument()
  })

  it('names the board in words on a sheet that is one board with no cuts', () => {
    const whole = fixtures.cases.find((c) => c.name.startsWith('a board as wide and as long as the sheet')).result.sheets
    renderSheet({ ...PLAN, sheets: whole })
    const label = whole[0].boards[0].label
    expect(within(region('Sheets')).getByText(`No cuts: the whole sheet is ${label}.`)).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Cuts for sheet 1' })).not.toBeInTheDocument()
    cleanup()
    // A sheet with cuts has no such line: its cuts name its boards.
    renderSheet(PLAN)
    expect(screen.queryByText(/^No cuts:/)).not.toBeInTheDocument()
  })

  it('shows what else is needed, and no such section when nothing is', () => {
    renderSheet(PLAN)
    expect(within(region('Also needed')).getAllByRole('listitem').map((item) => item.textContent)).toEqual(PLAN.notes)
    cleanup()
    renderSheet({ ...PLAN, notes: [] })
    expect(screen.queryByRole('region', { name: 'Also needed' })).not.toBeInTheDocument()
  })

  it('says which revision the list matches', () => {
    renderSheet(PLAN)
    expect(screen.getByText(/^This list matches revision 4 of your design\./)).toBeInTheDocument()
  })

  it('shows no measured mark when the plan does not say every size is measured', () => {
    renderSheet({ ...PLAN, all_measured: false })
    expect(screen.queryByText('All dimensions measured')).not.toBeInTheDocument()
  })
})

describe('a cut list that is not ready', () => {
  const NOT_READY = { ...PLAN, all_measured: false, not_ready: ['Measure the space with a tape first.', 'Fix the problems in the design first.'], rows: [], notes: [], sheets: [], kerf: null, sheet_notes: [] }

  it('says so, with each reason, and shows nothing else', () => {
    renderSheet(NOT_READY)
    expect(screen.getByRole('heading', { level: 1, name: 'Cut list' })).toBeInTheDocument()
    expect(screen.getByText('The cut list for Bedroom closet is not ready yet.')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(NOT_READY.not_ready)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Revision/)).not.toBeInTheDocument()
  })

  it('shows no rows or sheets even when it is given some', () => {
    renderSheet({ ...PLAN, not_ready: ['Fix the problems in the design first.'] })
    expect(screen.queryByText('Panel 1')).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
