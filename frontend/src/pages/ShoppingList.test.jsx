// The shopping list page: it loads one design, works out its list, and offers the PDF.
// The server and the PDF code are replaced; the engine is the real one.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import * as api from '../api'
import ShoppingList from './ShoppingList.jsx'
import { theme } from '../ui/theme.jsx'
import { assemblyPlan } from '../engine'
import fixtures from '../engine/fixtures/materials.json'

vi.mock('../api')

// The engine is the real one. Its assemblyPlan is watched, so a test can read what the page
// asked it for, and give the page another plan.
vi.mock('../engine', async (importOriginal) => {
  const engine = await importOriginal()
  return { ...engine, assemblyPlan: vi.fn(engine.assemblyPlan) }
})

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
  // Back to the real engine, with nothing kept from the test before.
  assemblyPlan.mockReset()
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
    // The screws that join the boards have a row now. The wall screws have none: no stud is marked.
    expect(left).not.toContain('Screws and other fixings are not in this list yet.')
    expect(left).toContain('The screws that fix the rails to the wall studs are not in this list yet.')
    expect(screen.getByText('1 1/4 in coarse-thread washer-head pocket-hole screw')).toBeInTheDocument()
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
    expect(sheet.materials.map((row) => row.unit)).toEqual(['sheets', 'inches', 'rods', 'sockets', 'screws'])
    // The fixture's design has no tool answers yet: the basics, all not sure, and no saw.
    expect(sheet.tools.map((tool) => [tool.name, tool.status])).toEqual([['Tape measure', 'have'], ['Drill', 'unknown'], ['Level', 'unknown'], ['Stud finder', 'unknown'], ['Pocket-hole jig', 'unknown']])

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

describe('the joinery in the list', () => {
  const SCREW = '1 1/4 in coarse-thread washer-head pocket-hole screw'
  const WALL = 'The screws that fix the rails to the wall studs are not in this list yet.'
  // The same closet with a stud marked as found behind each of its three rails.
  const STUDS = { ...READY, zone: { ...READY.zone, studs: { back: [256, 768, 1280, 1792].map((x, i) => ({ id: `stud-${i + 1}`, x, source: 'measured' })) } } }
  const withTools = (tools) => ({ ...READY, tool_profile: { tools, cutting: 'store', experience: 'none' } })

  // The text of each row of the materials, each line of what is not in the list, and each tool.
  const rows = () => within(screen.getByRole('region', { name: 'Materials' })).getAllByRole('listitem').map((row) => row.textContent)
  const left = () => within(screen.getByRole('region', { name: 'Not in this list' })).getAllByRole('listitem').map((item) => item.textContent)
  const tools = () => within(screen.getByRole('region', { name: 'Tools for this build' })).getAllByRole('listitem').map((item) => item.textContent)
  async function opened(design) {
    api.getDesign.mockResolvedValue(design)
    openPage()
    await screen.findByRole('heading', { level: 2, name: 'Materials' })
  }

  it('lists the pocket-hole screws last, with how many and what they are for', async () => {
    await opened(READY)
    // This closet has 42 pocket holes: five of its ends are held only by a wall.
    expect(rows().at(-1)).toMatch(new RegExp(`^42screws${SCREW}To join the boards to each other`))
    expect(rows().filter((row) => row.includes(SCREW))).toHaveLength(1)
  })

  it('says the wall screws are not in the list while no stud is marked, and nothing about other screws', async () => {
    await opened(READY)
    expect(left()).toContain(WALL)
    expect(left().filter((line) => /screw|fixings that join/i.test(line))).toEqual([WALL])
  })

  it('says nothing about screws once the wall screws have a row too', async () => {
    await opened(STUDS)
    expect(rows().some((row) => row.includes('To fix the rails to the wall studs'))).toBe(true)
    expect(rows().at(-1)).toContain(SCREW)
    expect(left().filter((line) => /screw/i.test(line))).toEqual([])
    // What else is not in the list is still said.
    expect(left().length).toBeGreaterThan(0)
  })

  it('lists a pocket-hole jig to buy or borrow when the tool answers have none', async () => {
    await opened(withTools(['drill', 'level', 'stud_finder']))
    expect(tools()).toContain('Pocket-hole jigBuy or borrow')
    expect(tools().filter((tool) => tool.startsWith('Pocket-hole jig'))).toHaveLength(1)
  })

  it('says the builder has the jig when the tool answers list one, and is not sure with no answers', async () => {
    await opened(withTools(['drill', 'level', 'stud_finder', 'pocket_hole_jig']))
    expect(tools()).toContain('Pocket-hole jigYou have it')
    cleanup()
    await opened(READY)
    expect(tools()).toContain('Pocket-hole jigNot sure yet, check')
  })

  it('adds nothing for a design that is not ready', async () => {
    api.getDesign.mockResolvedValue(UNMEASURED)
    openPage()
    expect(await screen.findByText('The shopping list for Hall closet is not ready yet.')).toBeInTheDocument()
    expect(screen.queryByText(SCREW)).not.toBeInTheDocument()
    expect(screen.queryByText('Pocket-hole jig')).not.toBeInTheDocument()
  })

  it('asks the engine for the plan once, with the design and everything its space must have measured', async () => {
    await opened(READY)
    expect(assemblyPlan).toHaveBeenCalledTimes(1)
    expect(assemblyPlan.mock.calls[0][0]).toBe(READY)
    expect(assemblyPlan.mock.calls[0][1].required).toContain('opening.width')
    // The plan it is given has the joinery in it, with what to buy and the tools.
    const plan = await assemblyPlan.mock.results[0].value
    expect(plan.hardware).toEqual([{ id: 'pocket_screws', what: 'pocket_screws', count: 42, name: SCREW }])
    expect(plan.toolList).toEqual([{ tool: 'pocket_hole_jig', status: 'unknown' }])
  })

  it('takes the screws and the tools of the joinery from the plan as the engine gives it, and works neither out again', async () => {
    // The engine's plan, with other screws to buy and another tool: made by hand, so that
    // what the page shows can only have come from the plan.
    const { assemblyPlan: real } = await vi.importActual('../engine')
    assemblyPlan.mockImplementationOnce(async (...args) => ({
      ...(await real(...args)),
      hardware: [{ id: 'pocket_screws', what: 'pocket_screws', count: 7, name: 'a screw of the plan' }],
      toolList: [{ tool: 'router', status: 'get' }],
    }))
    await opened(withTools(['drill', 'level', 'stud_finder']))
    expect(rows().at(-1)).toMatch(/^7screwsa screw of the planTo join the boards to each other/)
    expect(rows().filter((row) => row.includes(SCREW))).toEqual([])
    expect(tools().at(-1)).toBe('RouterBuy or borrow')
    expect(tools().filter((tool) => tool.startsWith('Pocket-hole jig'))).toEqual([])
  })

  it('adds no row and no tool when the plan has none', async () => {
    const { assemblyPlan: real } = await vi.importActual('../engine')
    assemblyPlan.mockImplementationOnce(async (...args) => ({ ...(await real(...args)), hardware: [], toolList: [] }))
    await opened(READY)
    expect(rows().filter((row) => /To join the boards/.test(row))).toEqual([])
    expect(tools().filter((tool) => tool.startsWith('Pocket-hole jig'))).toEqual([])
  })

  it('gives the PDF the same rows, notes and tools as the page', async () => {
    await opened(STUDS)
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    await waitFor(() => expect(downloadPdf).toHaveBeenCalledTimes(1))
    const [sheet] = downloadPdf.mock.calls[0]
    expect(sheet.materials.map((row) => row.id)).toEqual(['sheets-24', 'edge_banding-24', 'rods', 'rod_sockets', 'wall_screws', 'pocket_screws'])
    expect(sheet.materials.at(-1)).toMatchObject({ qty: 42, unit: 'screws', name: SCREW })
    expect(sheet.notes.some((note) => /screw/i.test(note))).toBe(false)
    expect(sheet.tools.at(-1)).toEqual({ id: 'pocket_hole_jig', name: 'Pocket-hole jig', status: 'unknown' })
    // Nothing in it but words, numbers and lists.
    expect(JSON.parse(JSON.stringify(sheet))).toEqual(sheet)
  })
})