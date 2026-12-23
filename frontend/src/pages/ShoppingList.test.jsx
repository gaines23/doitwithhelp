// The shopping list page: it loads one design, works out its list, and offers the PDF.
// The server and the PDF code are replaced; the engine is the real one.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import * as api from '../api'
import ShoppingList from './ShoppingList.jsx'
import { theme } from '../ui/theme.jsx'
import fixtures from '../engine/fixtures/materials.json'

vi.mock('../api')

// The PDF code is big and draws nothing a test can read, so the page gets a stand-in.
const downloadPdf = vi.fn()
vi.mock('./ShoppingPdf', () => ({ downloadPdf: (...args) => downloadPdf(...args) }))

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
    <MemoryRouter initialEntries={[`/designs/${id}/shopping-list`]}>
      <ThemeProvider theme={theme}>
        <Routes>
          <Route path="/designs/:id/shopping-list" element={<ShoppingList />} />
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
  it('loads the design in the address and shows its list', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    expect(screen.getByAltText('Loading')).toBeInTheDocument()

    expect(await screen.findByRole('heading', { level: 2, name: 'Materials' })).toBeInTheDocument()
    expect(api.getDesign.mock.calls[0][0]).toBe('7')
    expect(screen.getByText('Hall closet · Closet')).toBeInTheDocument()
    expect(screen.getByText(/^Revision 12 · \d\d\/\d\d\/\d{4}$/)).toBeInTheDocument()
    expect(screen.getByText('All dimensions measured')).toBeInTheDocument()
    expect(screen.getByText('3/4 in board, birch')).toBeInTheDocument()
    expect(screen.getByText('Rod sockets')).toBeInTheDocument()
    // What the engine's list leaves out is said on the page, under the materials.
    const left = within(screen.getByRole('region', { name: 'Not in this list' })).getAllByRole('listitem').map((item) => item.textContent)
    expect(left).toContain('Screws and other fixings are not in this list yet.')
    expect(screen.getByRole('link', { name: 'Back to the design' })).toHaveAttribute('href', '/designs/7')
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeEnabled()
  })

  it('shows why there is no list, and no download, for a design that is not measured', async () => {
    api.getDesign.mockResolvedValue(UNMEASURED)
    openPage()

    expect(await screen.findByText('The shopping list for Hall closet is not ready yet.')).toBeInTheDocument()
    expect(screen.getByText('Measure the space with a tape first.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: 'Materials' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to the design' })).toBeInTheDocument()
  })

  it('shows the not-found page for a design that is not there', async () => {
    api.getDesign.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }))
    openPage('999')
    expect(await screen.findByText("We can't find that page")).toBeInTheDocument()
  })

  it('says so when the design can\'t be loaded', async () => {
    api.getDesign.mockRejectedValue(Object.assign(new Error('Server error'), { status: 500 }))
    openPage()
    expect(await screen.findByText("Couldn't load the design. Check your connection and reload.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()
  })
})

describe('the Download PDF button', () => {
  it('makes the PDF from the sheet, the theme\'s colours and the file name, and waits for it', async () => {
    api.getDesign.mockResolvedValue(READY)
    let finish
    downloadPdf.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    openPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Download PDF' }))
    expect(await screen.findByRole('button', { name: /^Making the PDF/ })).toBeDisabled()
    await waitFor(() => expect(downloadPdf).toHaveBeenCalledTimes(1))

    const [sheet, colors, name] = downloadPdf.mock.calls[0]
    expect(name).toBe('hall-closet-shopping-list-rev12.pdf')
    expect(colors).toEqual({ ink: '#1B1B19', muted: '#6E6C66', accent: '#2F6F5E', rule: '#BDB9B0' })
    expect(sheet).toMatchObject({ design_name: 'Hall closet', design_kind: 'Closet', revision: 12, all_measured: true, not_ready: [] })
    expect(sheet.materials.map((row) => row.unit)).toEqual(['sheets', 'inches', 'rods', 'sockets'])
    // The fixture's design has no tool answers yet: the basics, all not sure, and no saw.
    expect(sheet.tools.map((tool) => [tool.name, tool.status])).toEqual([['Tape measure', 'have'], ['Drill', 'unknown'], ['Level', 'unknown'], ['Stud finder', 'unknown']])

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