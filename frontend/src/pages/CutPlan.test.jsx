// The cut list page: it loads one design, works out its cut list and sheet plan, and offers
// the PDF. The server and the PDF code are replaced; the engine is the real one.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import * as api from '../api'
import CutPlan from './CutPlan.jsx'
import { theme } from '../ui/theme.jsx'
import { lengthText } from '../engine'
import fixtures from '../engine/fixtures/materials.json'

vi.mock('../api')

// The PDF code is big and draws nothing a test can read, so the page gets a stand-in.
const downloadPdf = vi.fn()
vi.mock('./CutPlanPdf', () => ({ downloadPdf: (...args) => downloadPdf(...args) }))

const measured = (value) => ({ value, source: 'measured' })

// The engine's own Balanced closet, 72 in wide, with everything the page asks to be
// measured: the opening, the baseboard and the question of what is in the way.
const BALANCED = fixtures.cases.find((c) => c.name.startsWith('Balanced at 72 x 96 x 24 in with drawers')).design
const READY = {
  ...BALANCED,
  id: 7,
  name: 'Hall closet',
  space: 'closet',
  version: 12,
  finish: {},
  zone: {
    ...BALANCED.zone,
    opening: { left: measured(96), right: measured(96), width: measured(2112), height: measured(2560) },
    baseboard: { height: measured(0), thickness: measured(0) },
    obstacles: [],
  },
}
// The same closet before the opening is measured.
const UNMEASURED = { ...READY, zone: BALANCED.zone }

function openPage(id = '7') {
  return render(
    <MemoryRouter initialEntries={[`/designs/${id}/cut-list`]}>
      <ThemeProvider theme={theme}>
        <Routes>
          <Route path="/designs/:id/cut-list" element={<CutPlan />} />
        </Routes>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  api.getDesign.mockReset()
  downloadPdf.mockReset()
})
afterEach(cleanup)

describe('opening the page', () => {
  it('loads the design in the address and shows its cut list and its sheets', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    expect(screen.getByAltText('Loading')).toBeInTheDocument()

    expect(await screen.findByRole('heading', { level: 2, name: 'Boards and rods' })).toBeInTheDocument()
    expect(api.getDesign.mock.calls[0][0]).toBe('7')
    expect(screen.getByRole('heading', { level: 1, name: 'Cut list' })).toBeInTheDocument()
    expect(screen.getByText('Hall closet · Closet')).toBeInTheDocument()
    expect(screen.getByText(/^Revision 12 · \d\d\/\d\d\/\d{4}$/)).toBeInTheDocument()
    expect(screen.getByText('All dimensions measured')).toBeInTheDocument()

    // The table has a row for each board and rod of the engine's own list for this closet.
    const expected = fixtures.cases.find((c) => c.name.startsWith('Balanced at 72 x 96 x 24 in with drawers')).result.rows
    const rows = within(within(screen.getByRole('region', { name: 'Boards and rods' })).getByRole('table')).getAllByRole('row').slice(1)
    expect(rows.map((row) => row.children[1].textContent)).toEqual(expected.map((row) => row.label))
    // Each row shows its own length, width and thickness, in that order.
    const size = (units) => (units === null ? '' : lengthText(units))
    expect(rows.map((row) => [...row.children].slice(2).map((cell) => cell.textContent)))
      .toEqual(expected.map((row) => [size(row.length), size(row.width), size(row.thickness)]))

    // Each rail with the studs its screws go into, as the editor shows them. No stud is
    // marked in this closet, and the engine's note says so.
    const fixing = screen.getByRole('region', { name: 'Fixing to the wall' })
    expect(within(fixing).getAllByRole('row').slice(1).map((row) => [...row.children].map((cell) => cell.textContent)))
      .toEqual([['Rail 1', 'No stud found yet'], ['Rail 2', 'No stud found yet'], ['Rail 3', 'No stud found yet']])
    expect(within(fixing).getByText('No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.')).toBeInTheDocument()

    // The sheets come with it: at least one drawing with its cuts.
    expect(screen.getByRole('heading', { level: 2, name: 'Sheets' })).toBeInTheDocument()
    expect(screen.getAllByRole('img').length).toBeGreaterThan(0)
    expect(screen.getByRole('list', { name: 'Cuts for sheet 1' })).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'Back to the design' })).toHaveAttribute('href', '/designs/7')
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeEnabled()
  })

  it('shows why there is no list, and no download, for a design that is not measured', async () => {
    api.getDesign.mockResolvedValue(UNMEASURED)
    openPage()

    expect(await screen.findByText('The cut list for Hall closet is not ready yet.')).toBeInTheDocument()
    expect(screen.getByText('Measure the space with a tape first.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to the design' })).toBeInTheDocument()
  })

  it('shows the not-found page for a design that is not there', async () => {
    api.getDesign.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }))
    openPage('999')
    expect(await screen.findByText("We can't find that page")).toBeInTheDocument()
    // The page sits inside Layout's <main>, so it must not bring a second one.
    expect(document.querySelector('main')).toBeNull()
  })

  it('says so when the design can\'t be loaded', async () => {
    api.getDesign.mockRejectedValue(Object.assign(new Error('Server error'), { status: 500 }))
    openPage()
    expect(await screen.findByText("Couldn't load the design. Check your connection and reload.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()
  })
})

describe('a design with no sheet to cut up', () => {
  // A room 120 in wide with one shelf from wall to wall, too long for a sheet, and a rod.
  const reading = (value, keys) => ({ value, source: 'measured', readings: Object.fromEntries(keys.map((key) => [key, value])) })
  const TOO_LONG = {
    ...READY,
    zone: {
      ...READY.zone,
      width: reading(3840, ['top', 'middle', 'bottom']),
      opening: { left: measured(96), right: measured(96), width: measured(3648), height: measured(2560) },
    },
    parts: [
      { id: 'shelf-1', type: 'shelf', x0: 0, x1: 3840, y: 2400, d: 448, z: 0, contents: 'folded' },
      { id: 'rod-1', type: 'rod', x0: 0, x1: 3840, y: 2000, z: 352, contents: 'mixed' },
    ],
  }

  it('says the board is too big for a sheet, and drops the note that rods are not cut from one', async () => {
    api.getDesign.mockResolvedValue(TOO_LONG)
    openPage()

    expect(await screen.findByRole('heading', { level: 2, name: 'Sheets' })).toBeInTheDocument()
    // The shelf, and the rail under it that runs wall to wall with it.
    expect(screen.getByText('2 boards are bigger than a sheet, so they are not in this plan.')).toBeInTheDocument()
    expect(screen.queryByText(/not cut from a sheet/)).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    // The shelf, its rail and the rod are still on the list to cut.
    expect(within(within(screen.getByRole('region', { name: 'Boards and rods' })).getByRole('table')).getAllByRole('row')).toHaveLength(4)
  })
})

describe('the Download PDF button', () => {
  it('makes the PDF from the plan, the theme\'s colours and the file name, and waits for it', async () => {
    api.getDesign.mockResolvedValue(READY)
    let finish
    downloadPdf.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    openPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Download PDF' }))
    expect(await screen.findByRole('button', { name: /^Making the PDF/ })).toBeDisabled()
    await waitFor(() => expect(downloadPdf).toHaveBeenCalledTimes(1))

    const [plan, colors, name] = downloadPdf.mock.calls[0]
    expect(name).toBe('hall-closet-cut-list-rev12.pdf')
    expect(colors).toEqual({ ink: '#1B1B19', muted: '#6E6C66', accent: '#2F6F5E', rule: '#BDB9B0', canvas: '#EFEDE8', paper: '#FFFFFF' })
    expect(plan).toMatchObject({ design_name: 'Hall closet', design_kind: 'Closet', revision: 12, all_measured: true, not_ready: [], kerf: 4 })
    // A plain row for each board and rod, and the engine's sheets with their cuts.
    expect(Object.keys(plan.rows[0]).sort()).toEqual(['id', 'label', 'length', 'thickness', 'width'])
    expect(plan.rows.length).toBeGreaterThan(5)
    expect(plan.sheets.length).toBeGreaterThan(0)
    expect(plan.sheets[0].cuts.length).toBeGreaterThan(0)
    // This closet has drawers and rods, so both lists of notes have something in them.
    expect(plan.notes.length).toBeGreaterThan(0)
    expect(plan.sheet_notes.length).toBeGreaterThan(0)
    for (const note of [...plan.notes, ...plan.sheet_notes]) expect(typeof note).toBe('string')

    finish()
    expect(await screen.findByRole('button', { name: 'Download PDF' })).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says so when the PDF can\'t be made, and can be pressed again', async () => {
    api.getDesign.mockResolvedValue(READY)
    downloadPdf.mockRejectedValueOnce(new Error('no PDF'))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    openPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Download PDF' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The PDF could not be made. Try again.')
    expect(logged).toHaveBeenCalled()
    logged.mockRestore()

    downloadPdf.mockResolvedValue(undefined)
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    await waitFor(() => expect(downloadPdf).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })
})
