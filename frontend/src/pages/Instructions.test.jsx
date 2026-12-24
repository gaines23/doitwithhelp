// The instructions page: it loads one design, works out its assembly plan and shows the
// steps as words. The server is replaced; the engine and the sheet are the real ones.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { StrictMode } from 'react'
import { render, screen, cleanup, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import * as api from '../api'
import Instructions from './Instructions.jsx'
import App from '../App.jsx'
import { AuthProvider } from '../auth/AuthProvider.jsx'
import { theme } from '../ui/theme.jsx'
import { assemblyPlan } from '../engine'
import fixtures from '../engine/fixtures/assembly.json'

vi.mock('../api')

// The engine is the real one. Its assemblyPlan is watched, so a test can read what the page
// asked it for, and hold one answer back.
vi.mock('../engine', async (importOriginal) => {
  const engine = await importOriginal()
  return { ...engine, assemblyPlan: vi.fn(engine.assemblyPlan) }
})

// The sheet is the real one. Each object the page gives it is kept, so a test can read it.
const given = []
vi.mock('./InstructionsSheet', async (importOriginal) => {
  const { default: Sheet } = await importOriginal()
  return {
    default: (props) => {
      given.push(props.sheet)
      return <Sheet {...props} />
    },
  }
})

const measured = (value) => ({ value, source: 'measured' })
const golden = (start) => fixtures.cases.find((c) => c.name.startsWith(start))

// What the page asks to be measured besides the three sizes: the opening, the baseboard and
// the question of what is in the way.
const ROOM = {
  opening: { left: measured(96), right: measured(96), width: measured(2112), height: measured(2560) },
  baseboard: { height: measured(0), thickness: measured(0) },
  obstacles: [],
}
// Everything a closet must have measured, in the order the page asks the engine for it.
const REQUIRED = ['width', 'height', 'depth', 'opening.left', 'opening.right', 'opening.width', 'opening.height', 'baseboard.height', 'baseboard.thickness', 'obstacles']

// The engine's own Balanced closet, 72 in wide, with all of that measured.
const BALANCED = golden('Balanced at 72 x 96 x 24 in with drawers')
const READY = { ...BALANCED.design, id: 7, name: 'Hall closet', space: 'closet', version: 12, finish: {}, zone: { ...BALANCED.design.zone, ...ROOM } }
// The same closet before the opening is measured. Asked with no list of what else to
// measure, the engine calls this very design ready: see the golden plan.
const UNMEASURED = { ...READY, zone: BALANCED.design.zone }
// Another design: the engine's Hanging closet, with 9 steps.
const OTHER = { ...READY, id: 8, name: 'Bedroom closet', version: 3, parts: golden('Hanging at 72 x 96 x 24 in').design.parts }

const STEPS = [
  'Step 1: Panel 3', 'Step 2: Panel 1', 'Step 3: Rail 1', 'Step 4: Panel 2', 'Step 5: Rail 2', 'Step 6: Panel 4', 'Step 7: Rail 3',
  'Step 8: Toe kick 1', 'Step 9: Shelf 1', 'Step 10: Shelf 2', 'Step 11: Shelf 3', 'Step 12: Shelf 4', 'Step 13: Shelf 5',
  'Step 14: Rod 2', 'Step 15: Rod 3', 'Step 16: Rod 1',
]
const ABOVE = [
  'The drawer boxes and their slides are not in these steps.',
  'How the boards are joined to each other, and the screws for it, are not in these steps yet.',
]

// The page on a route of its own, with a link to the same page for design 8.
function openPage(id = '7') {
  return render(
    <MemoryRouter initialEntries={[`/designs/${id}/instructions`]}>
      <ThemeProvider theme={theme}>
        <Routes>
          <Route path="/designs/:id/instructions" element={<Instructions />} />
          <Route path="/designs/:id" element={<p>The editor</p>} />
        </Routes>
        <Link to="/designs/8/instructions">The other design</Link>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

const USER = { id: 1, email: 'me@example.com' }

// The whole app at an address, for a user who is signed in or, with null, one who is not.
function openApp(path, user = USER) {
  api.getMe.mockResolvedValue({ user, signup_enabled: false })
  api.designs.mockResolvedValue([])
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider theme={theme}>
        <AuthProvider>
          <App />
          <Link to="/designs/8/instructions">The other design</Link>
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

// The headings of the steps. The side menu has a heading of its own, so they are told by
// their words.
const stepHeadings = () => screen.queryAllByRole('heading', { level: 3, name: /^Step \d+: / }).map((heading) => heading.textContent)
// Each line of the step with this number, in the order read.
const linesOfStep = (n) => [...screen.getByRole('heading', { level: 3, name: new RegExp(`^Step ${n}:`) }).closest('ol > li').querySelectorAll('h3, p, ul > li')].map((line) => line.textContent)
const reasons = () => screen.getAllByRole('listitem').map((item) => item.textContent)

beforeEach(() => {
  api.getDesign.mockReset()
  api.getMe.mockReset()
  api.designs.mockReset()
  // Back to the real engine, with nothing kept from the test before.
  assemblyPlan.mockReset()
  given.length = 0
})
afterEach(cleanup)

describe('opening the page', () => {
  it('loads the design in the address and shows its steps', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    expect(screen.getByAltText('Loading')).toBeInTheDocument()

    expect(await screen.findByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    expect(api.getDesign.mock.calls[0][0]).toBe('7')
    expect(screen.getByText('Hall closet · Closet')).toBeInTheDocument()
    expect(screen.getByText(/^Revision 12 · \d\d\/\d\d\/\d{4}$/)).toBeInTheDocument()
    expect(screen.getByText('All dimensions measured')).toBeInTheDocument()
    expect(screen.getByText(/^These instructions match revision 12 of your design\./)).toBeInTheDocument()

    // A step for each step of the engine's own plan for this closet, in its order.
    expect(BALANCED.result.steps).toHaveLength(16)
    expect(stepHeadings()).toEqual(STEPS)
    expect(screen.queryByAltText('Loading')).not.toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'Back to the design' })).toHaveAttribute('href', '/designs/7')
    // Nothing to download: the steps have no PDF.
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Back', 'Next'])
  })

  it('shows what the steps do not cover: above the steps, and as notes on the steps of the boards', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()

    const block = await screen.findByRole('region', { name: 'Before you start' })
    expect(within(block).getAllByRole('listitem').map((item) => item.textContent)).toEqual(ABOVE)
    // No stud is marked in this closet, and the step of every rail says so.
    const note = 'Note: No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.'
    for (const n of [3, 5, 7]) expect(linesOfStep(n).at(-1)).toBe(note)
    expect(screen.getAllByText('Note:', { exact: false })).toHaveLength(3)
  })

  it('words each step with the width of the space, so a board at the right wall is said to be there', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    // The space is 72 in wide, 96 in high and 24 in deep. Panel 4 ends at 72 in.
    expect(linesOfStep(6)).toEqual([
      'Step 6: Panel 4',
      '83 1/4 in long, 14 in wide, 3/4 in thick',
      'Stand it on the floor, with its back edge against the back wall and its right face against the right wall.',
      'Check that it stands straight up.',
      'Hold it or prop it until it stands steady.',
    ])
    expect(linesOfStep(13).slice(3, 5)).toEqual(['Its left end is at the left wall.', 'Its right end is at the right wall.'])
    expect(linesOfStep(2)[2]).toBe('Stand it on the floor, with its back edge against the back wall and its left face 30 in from the left wall.')
  })

  it('gives the sheet one plain object: the header, then the plan as rows and words', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    const sheet = given.at(-1)
    expect(Object.keys(sheet)).toEqual(['design_name', 'design_kind', 'revision', 'generated_on', 'all_measured', 'not_ready', 'above', 'steps', 'stuck'])
    expect(sheet).toMatchObject({ design_name: 'Hall closet', design_kind: 'Closet', revision: 12, all_measured: true, not_ready: [], above: ABOVE, stuck: [] })
    expect(sheet.generated_on).toMatch(/^\d\d\/\d\d\/\d{4}$/)
    expect(sheet.steps.map((step) => `Step ${step.n}: ${step.title}`)).toEqual(STEPS)
    for (const step of sheet.steps) expect(Object.keys(step)).toEqual(['n', 'id', 'phase', 'title', 'size', 'caption', 'meets', 'checks', 'studs', 'notes'])
    expect(sheet.steps[2]).toEqual({
      n: 3,
      id: 'rail-1',
      phase: 'frame',
      title: 'Rail 1',
      size: '29 1/4 in long, 3 1/2 in wide, 3/4 in thick',
      caption: 'Hold it flat against the back wall, with its top edge 83 1/4 in from the floor.',
      meets: ['Its left end meets the face of Panel 3.', 'Its right end meets the face of Panel 1.'],
      checks: ['Check that it is level.'],
      studs: [],
      notes: ['No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.'],
    })
    expect(sheet.steps.map((step) => step.phase)).toEqual([...Array(7).fill('frame'), ...Array(6).fill('shelves'), ...Array(3).fill('rods')])
    // Nothing in it but words, numbers and lists: a PDF could be made from the same object.
    expect(JSON.parse(JSON.stringify(sheet))).toEqual(sheet)
  })

  it('asks the engine once, with the design and everything its space must have measured', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    expect(assemblyPlan.mock.calls).toEqual([[READY, { required: REQUIRED }]])
    expect(assemblyPlan.mock.calls[0][0]).toBe(READY)
    expect(stepHeadings()).toEqual(STEPS)
  })

  it('says there is nothing to build for a design with no parts', async () => {
    api.getDesign.mockResolvedValue({ ...READY, parts: [] })
    openPage()

    expect(await screen.findByText('Nothing to build yet.')).toBeInTheDocument()
    expect(screen.getByText('Hall closet · Closet')).toBeInTheDocument()
    expect(stepHeadings()).toEqual([])
    expect(screen.queryByAltText('Loading')).not.toBeInTheDocument()
    // The engine has a line about the sections of an empty space. The page leaves it out,
    // as the cut list page does.
    expect(given.at(-1)).toMatchObject({ not_ready: [], above: [], steps: [], stuck: [] })
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
  })

  it('shows the steps of a design whose kind of space the app has no name for', async () => {
    api.getDesign.mockResolvedValue({ ...READY, space: 'attic' })
    openPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    expect(given.at(-1).design_kind).toBe('')
    expect(stepHeadings()).toEqual(STEPS)
    // Such a space has nothing of its own to measure: the three sizes, the baseboard and what is in the way.
    expect(assemblyPlan.mock.calls[0][1]).toEqual({ required: ['width', 'height', 'depth', 'baseboard.height', 'baseboard.thickness', 'obstacles'] })
  })

  it('keeps the line about sections with no rail above the steps of a design that has parts', async () => {
    // The closet without its top shelf: no section has a rail.
    api.getDesign.mockResolvedValue({ ...READY, parts: READY.parts.filter((part) => part.id !== 'shelf-5') })
    openPage()

    const block = await screen.findByRole('region', { name: 'Before you start' })
    expect(within(block).getAllByRole('listitem').map((item) => item.textContent))
      .toEqual([...ABOVE, '3 sections have no shelf lying on the panels across the top, so no rail goes there.'])
  })

  it('keeps what is above the one step of a design with one part', async () => {
    api.getDesign.mockResolvedValue({ ...READY, parts: [{ id: 'rod-1', type: 'rod', x0: 0, x1: 2304, y: 2576, z: 352, contents: 'mixed' }] })
    openPage()

    const block = await screen.findByRole('region', { name: 'Before you start' })
    expect(within(block).getAllByRole('listitem').map((item) => item.textContent)).toContain(ABOVE[1])
    expect(stepHeadings()).toEqual(['Step 1: Rod 1'])
  })

  it('goes back to the design inside the app, with no new page load', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()

    fireEvent.click(await screen.findByRole('link', { name: 'Back to the design' }))
    expect(await screen.findByText('The editor')).toBeInTheDocument()
  })

  it('names a board the plan has no step for', async () => {
    // Made by hand: the engine expects no such board. Its own plan for this closet, with
    // the last step taken out and its board left over.
    const plan = structuredClone(BALANCED.result)
    plan.stuck = [plan.steps.pop().part]
    assemblyPlan.mockResolvedValueOnce(plan)
    api.getDesign.mockResolvedValue(READY)
    openPage()

    const line = (await screen.findByText('Not in any step:', { exact: false })).closest('p')
    expect(line).toHaveTextContent('Not in any step: Rod 1.')
    expect(stepHeadings()).toEqual(STEPS.slice(0, 15))
  })

  it('shows the not-found page for a design that is not there', async () => {
    api.getDesign.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }))
    openPage('999')
    expect(await screen.findByText("We can't find that page")).toBeInTheDocument()
    // The page sits inside Layout's <main>, so it must not bring a second one.
    expect(document.querySelector('main')).toBeNull()
    expect(assemblyPlan).not.toHaveBeenCalled()
  })

  it('says so when the design can\'t be loaded', async () => {
    api.getDesign.mockRejectedValue(Object.assign(new Error('Server error'), { status: 500 }))
    openPage()
    expect(await screen.findByText("Couldn't load the design. Check your connection and reload.")).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Instructions' })).not.toBeInTheDocument()
    expect(assemblyPlan).not.toHaveBeenCalled()
  })
})

describe('a design that is not ready', () => {
  it('shows why there are no steps for a design that is not measured, though the engine would call it ready with no list', async () => {
    // The golden plan is the engine's answer for this zone and these parts with no list.
    expect(BALANCED.result.ready).toBe(true)
    expect(UNMEASURED.zone).toBe(BALANCED.design.zone)
    expect(UNMEASURED.parts).toBe(BALANCED.design.parts)
    api.getDesign.mockResolvedValue(UNMEASURED)
    openPage()

    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(reasons()).toEqual(['Measure the space with a tape first.'])
    expect(stepHeadings()).toEqual([])
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(screen.queryByAltText('Loading')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to the design' })).toHaveAttribute('href', '/designs/7')
    expect(given.at(-1)).toMatchObject({ all_measured: false, not_ready: ['Measure the space with a tape first.'], above: [], steps: [], stuck: [] })
  })

  it('asks for what the design\'s own space must have measured: a door opening for a closet, none for a garage', async () => {
    // Everything measured but the door opening.
    const NO_OPENING = { ...READY, zone: { ...BALANCED.design.zone, baseboard: ROOM.baseboard, obstacles: [] } }
    api.getDesign.mockResolvedValue(NO_OPENING)
    openPage()
    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(reasons()).toEqual(['Measure the space with a tape first.'])

    cleanup()
    api.getDesign.mockResolvedValue({ ...NO_OPENING, space: 'garage' })
    openPage()
    expect(await screen.findByText('Hall closet · Garage')).toBeInTheDocument()
    expect(stepHeadings()).toEqual(STEPS)
    expect(assemblyPlan.mock.calls.at(-1)[1]).toEqual({ required: ['width', 'height', 'depth', 'baseboard.height', 'baseboard.thickness', 'obstacles'] })
  })

  it('shows every reason, in the engine\'s order, and calls the design measured only when the tape is not one', async () => {
    // Not measured, and a shelf that runs past the right wall.
    const shelf = { id: 'shelf-9', type: 'shelf', x0: 0, x1: 3000, y: 1000, z: 0, d: 448, contents: 'folded' }
    api.getDesign.mockResolvedValue({ ...UNMEASURED, parts: [...UNMEASURED.parts, shelf] })
    openPage()

    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(reasons()).toEqual(['Measure the space with a tape first.', 'Fix the problems in the design first.'])
    expect(given.at(-1).all_measured).toBe(false)

    // Measured, with the same shelf: one reason, and it is not the tape.
    cleanup()
    api.getDesign.mockResolvedValue({ ...READY, parts: [...READY.parts, shelf] })
    openPage()
    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(reasons()).toEqual(['Fix the problems in the design first.'])
    expect(given.at(-1).all_measured).toBe(true)
  })

  it('shows the engine\'s own reason for a design in which two boards have one id', async () => {
    api.getDesign.mockResolvedValue({ ...READY, parts: golden('Hanging with a rod stored as').design.parts })
    openPage()

    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(reasons()).toEqual(['Two boards of this design have the same id, so no steps can be made from it.'])
    expect(stepHeadings()).toEqual([])
  })

  it('shows the engine\'s reason for a part that can\'t be read, before the tape', async () => {
    api.getDesign.mockResolvedValue({ ...UNMEASURED, parts: [{ id: 'panel-1', type: 'panel' }] })
    openPage()

    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(reasons()).toEqual(["Some parts of this design can't be read, so no list can be made from it.", 'Measure the space with a tape first.'])
    expect(given.at(-1).all_measured).toBe(false)
  })

  it('shows the reasons for a design with no width yet: a plan that is not ready has no step to word', async () => {
    for (const zone of [{}, { ...READY.zone, width: { value: null, source: null } }, undefined]) {
      api.getDesign.mockResolvedValue({ ...READY, zone })
      openPage()
      expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
      expect(reasons()).toEqual(['Measure the space with a tape first.', 'Fix the problems in the design first.'])
      expect(given.at(-1).steps).toEqual([])
      cleanup()
    }
  })
})

describe('a plan that arrives late', () => {
  it('is dropped when another design has loaded since it was asked for', async () => {
    // The plan for design 7 is held back until design 8 is on the page.
    const { assemblyPlan: real } = await vi.importActual('../engine')
    let release
    const held = new Promise((resolve) => { release = resolve })
    assemblyPlan.mockImplementationOnce((...args) => held.then(() => real(...args)))
    api.getDesign.mockImplementation(async (id) => (id === '7' ? READY : OTHER))
    openPage()
    await waitFor(() => expect(assemblyPlan).toHaveBeenCalledTimes(1))
    expect(screen.getByAltText('Loading')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'The other design' }))
    expect(await screen.findByText('Bedroom closet · Closet')).toBeInTheDocument()
    expect(stepHeadings()).toHaveLength(9)
    expect(assemblyPlan.mock.calls.map(([design]) => design.id)).toEqual([7, 8])

    await act(async () => {
      release()
      await assemblyPlan.mock.results[0].value
    })
    expect((await assemblyPlan.mock.results[0].value).steps).toHaveLength(16)
    expect(stepHeadings()).toHaveLength(9)
    expect(screen.getByText('Bedroom closet · Closet')).toBeInTheDocument()
  })
})

describe('the route in the app', () => {
  it('shows the page inside the layout for a user who is signed in', async () => {
    api.getDesign.mockResolvedValue(READY)
    openApp('/designs/7/instructions')

    expect(await screen.findByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    expect(api.getDesign.mock.calls[0][0]).toBe('7')
    expect(stepHeadings()).toEqual(STEPS)
    // Inside Layout: the side menu is there, and the page is in its one <main>.
    expect(screen.getByRole('navigation')).toBeInTheDocument()
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(screen.getByRole('main')).toContainElement(screen.getByRole('heading', { level: 1, name: 'Instructions' }))
  })

  it('sends a user who is not signed in to /login, and loads no design', async () => {
    api.getDesign.mockResolvedValue(READY)
    openApp('/designs/7/instructions', null)

    expect(await screen.findByRole('heading', { name: /log in/i })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Instructions' })).not.toBeInTheDocument()
    expect(api.getDesign).not.toHaveBeenCalled()
  })

  it('starts again for another design: its steps, never the last design\'s while it loads', async () => {
    let answer
    api.getDesign.mockImplementation((id) => (id === '7' ? Promise.resolve(READY) : new Promise((resolve) => { answer = resolve })))
    openApp('/designs/7/instructions')
    expect(await screen.findByText('Hall closet · Closet')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'The other design' }))
    await waitFor(() => expect(api.getDesign.mock.calls.at(-1)[0]).toBe('8'))
    expect(screen.queryByText('Hall closet · Closet')).not.toBeInTheDocument()
    expect(stepHeadings()).toEqual([])
    expect(screen.getByAltText('Loading')).toBeInTheDocument()

    await act(async () => answer(OTHER))
    expect(await screen.findByText('Bedroom closet · Closet')).toBeInTheDocument()
    expect(stepHeadings()).toHaveLength(9)
    expect(screen.getByRole('link', { name: 'Back to the design' })).toHaveAttribute('href', '/designs/8')
  })

  it('leaves the cut list and the shopping list of a design at their own addresses', async () => {
    api.getDesign.mockResolvedValue(READY)
    openApp('/designs/7/cut-list')
    expect(await screen.findByRole('heading', { level: 1, name: 'Cut list' })).toBeInTheDocument()

    cleanup()
    openApp('/designs/7/shopping-list')
    expect(await screen.findByRole('heading', { level: 1, name: 'Shopping list' })).toBeInTheDocument()
  })

  it('shows the not-found page for an address under a design that is no page, and loads no design', async () => {
    for (const path of ['/designs/7/nothing', '/designs/7/instructions/more']) {
      api.getDesign.mockResolvedValue(READY)
      openApp(path)
      expect(await screen.findByText("We can't find that page")).toBeInTheDocument()
      expect(api.getDesign).not.toHaveBeenCalled()
      cleanup()
    }
  })

  it('shows the not-found page inside the layout, with one <main>, for a design that is not there', async () => {
    api.getDesign.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }))
    openApp('/designs/999/instructions')

    expect(await screen.findByText("We can't find that page")).toBeInTheDocument()
    expect(screen.getByRole('navigation')).toBeInTheDocument()
    expect(document.querySelectorAll('main')).toHaveLength(1)
  })
})


describe('the current step', () => {
  // The sheet as a page that keeps a current step gives it.
  const withCurrent = (sheet, current) => (
    <ThemeProvider theme={theme}>
      <InstructionsSheet sheet={sheet} current={current} />
    </ThemeProvider>
  )
  // What is marked: each thing with aria-current, as its tag, the value and its heading.
  const marked = () => [...document.querySelectorAll('[aria-current]')].map((each) => `${each.tagName} ${each.getAttribute('aria-current')} ${each.querySelector('h3')?.textContent}`)
  const heading = (n) => screen.getByRole('heading', { level: 3, name: new RegExp(`^Step ${n}:`) })

  // jsdom has no scrollIntoView. Each thing the sheet scrolls is kept, with how.
  const scrolled = []
  let focus
  beforeEach(() => {
    scrolled.length = 0
    Element.prototype.scrollIntoView = function scrollIntoView(how) { scrolled.push([this.textContent, how]) }
    focus = vi.spyOn(HTMLElement.prototype, 'focus')
  })
  afterEach(() => {
    delete Element.prototype.scrollIntoView
    vi.restoreAllMocks()
  })

  it('marks the current step, and no other, with aria-current and the words Current step', () => {
    render(withCurrent(SHEET, 2))
    expect(marked()).toEqual(['LI step Step 2: Board 2'])
    expect(stepItem(2)).toHaveAttribute('aria-current', 'step')
    expect(within(stepItem(2)).getByText('Current step')).toBeInTheDocument()
    expect(screen.getAllByText('Current step')).toHaveLength(1)
    // Every step is still there.
    expect(stepHeadings()).toEqual(['Step 1: Board 1', 'Step 2: Board 2', 'Step 3: Board 3', 'Step 4: Board 4'])
  })

  it('marks it with words in a border, under its heading, and leaves the words of the step as they were', () => {
    render(withCurrent(SHEET, 2))
    const mark = screen.getByText('Current step')
    expect([...stepItem(2).children].slice(0, 3).map((each) => each.textContent)).toEqual(['Step 2: Board 2', 'Current step', '2 in long'])
    // A border and the words mark it, so it is not told from the others by a colour alone.
    expect(mark.className).toMatch(/\bborder-accent\b/)
    expect(mark.closest('[aria-hidden], [hidden]')).toBeNull()
    // Not for paper.
    expect(mark.className).toMatch(/\bprint:hidden\b/)
    expect(heading(2).textContent).toBe('Step 2: Board 2')
    expect(linesIn(stepItem(2))).toEqual([
      'Step 2: Board 2', '2 in long', 'Put board 2 up.',
      'It meets board 1.', 'Check board 2.', 'Screw it to the wall.',
      'Note: First note.', 'Note: Second note.',
    ])
  })

  it('lets the heading of the current step take the focus, and puts nothing in the order of the Tab key', () => {
    render(withCurrent(SHEET, 2))
    expect([...document.querySelectorAll('[tabindex]')].map((each) => [each.tagName, each.tabIndex, each.textContent])).toEqual([['H3', -1, 'Step 2: Board 2']])
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(document.querySelector('a, input, select, textarea')).toBeNull()
  })

  it('takes no focus and scrolls nothing when it first shows with its first step current', () => {
    render(withCurrent(SHEET, 1))
    expect(marked()).toEqual(['LI step Step 1: Board 1'])
    expect(focus).not.toHaveBeenCalled()
    expect(scrolled).toEqual([])
    expect(document.activeElement).toBe(document.body)
  })

  it('goes to a later step that is current when it first shows', () => {
    render(withCurrent(SHEET, 3))
    expect(marked()).toEqual(['LI step Step 3: Board 3'])
    expect(document.activeElement).toBe(heading(3))
    expect(scrolled).toEqual([['Step 3: Board 3', { block: 'start' }]])
  })

  it('moves the focus to the heading of the step that becomes current, and puts it at the top of the screen', () => {
    const { rerender } = render(withCurrent(SHEET, 1))
    rerender(withCurrent(SHEET, 2))
    expect(marked()).toEqual(['LI step Step 2: Board 2'])
    expect(document.activeElement).toBe(heading(2))
    // The sheet scrolls it itself, to the top, so the focus does not scroll it too.
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]])
    expect(focus.mock.contexts).toEqual([heading(2)])
    expect(scrolled).toEqual([['Step 2: Board 2', { block: 'start' }]])
    // Room above it, for the bar across the top of a phone.
    expect(heading(2).className).toMatch(/\bscroll-mt-18\b/)

    // On to a step in another part of the build, and back to the first.
    rerender(withCurrent(SHEET, 4))
    expect(document.activeElement).toBe(heading(4))
    rerender(withCurrent(SHEET, 1))
    expect(document.activeElement).toBe(heading(1))
    expect(marked()).toEqual(['LI step Step 1: Board 1'])
    expect(scrolled.map(([text]) => text)).toEqual(['Step 2: Board 2', 'Step 4: Board 4', 'Step 1: Board 1'])
    expect(focus).toHaveBeenCalledTimes(3)
    expect([...document.querySelectorAll('[tabindex]')]).toEqual([heading(1)])
  })

  it('does not take the focus again while the current step stays the same', () => {
    const { rerender } = render(withCurrent(SHEET, 1))
    rerender(withCurrent(SHEET, 2))
    heading(2).blur()
    expect(document.activeElement).toBe(document.body)
    // The same step in a sheet made again, as a page makes it each time it draws.
    rerender(withCurrent(structuredClone(SHEET), 2))
    rerender(withCurrent({ ...SHEET, revision: 5 }, 2))
    expect(document.activeElement).toBe(document.body)
    expect(focus).toHaveBeenCalledTimes(1)
    expect(scrolled).toHaveLength(1)
  })

  it('still moves the focus where there is no scrollIntoView, as in jsdom', () => {
    delete Element.prototype.scrollIntoView
    const { rerender } = render(withCurrent(SHEET, 1))
    rerender(withCurrent(SHEET, 2))
    expect(document.activeElement).toBe(heading(2))
    expect(marked()).toEqual(['LI step Step 2: Board 2'])
  })

  it('goes to a step once, and to none when it first shows, where React runs each effect twice', () => {
    const strict = (current) => <StrictMode>{withCurrent(SHEET, current)}</StrictMode>
    const { rerender } = render(strict(1))
    expect(focus).not.toHaveBeenCalled()
    expect(scrolled).toEqual([])
    rerender(strict(2))
    expect(document.activeElement).toBe(heading(2))
    expect(focus).toHaveBeenCalledTimes(1)
    expect(scrolled).toHaveLength(1)

    cleanup()
    scrolled.length = 0
    focus.mockClear()
    render(strict(3))
    expect(document.activeElement).toBe(heading(3))
    expect(focus).toHaveBeenCalledTimes(1)
    expect(scrolled).toEqual([['Step 3: Board 3', { block: 'start' }]])
  })

  it('marks the step with that number, wherever it is in the order', () => {
    render(withCurrent({ ...SHEET, above: [], steps: [step(9, 'frame'), step(7, 'frame')] }, 7))
    expect(marked()).toEqual(['LI step Step 7: Board 7'])
    // The golden plan: each of its 16 steps in turn, and one mark each time.
    cleanup()
    const sheet = sheetOf(BALANCED)
    const { rerender, container } = render(withCurrent(sheet, 1))
    expect(marked()).toEqual(['LI step Step 1: Panel 3'])
    for (const each of sheet.steps.slice(1)) {
      rerender(withCurrent(sheet, each.n))
      expect(marked()).toEqual([`LI step Step ${each.n}: ${each.title}`])
      expect(document.activeElement).toBe(heading(each.n))
    }
    expect(stepHeadings()).toHaveLength(16)
    // Nothing is kept from a screen reader but the tick drawn in the header.
    expect([...container.querySelectorAll('[aria-hidden], [hidden]')].map((each) => each.tagName)).toEqual(['svg'])
  })

  it('marks nothing, and does not fail, for a number that is no step\'s', () => {
    for (const current of [0, 5, -1, 2.5, null]) {
      render(withCurrent(SHEET, current))
      expect(marked(), String(current)).toEqual([])
      expect(screen.queryByText('Current step'), String(current)).not.toBeInTheDocument()
      expect(document.querySelector('[tabindex]'), String(current)).toBeNull()
      expect(stepHeadings(), String(current)).toHaveLength(4)
      cleanup()
    }
    // From a step to no step, and on to one.
    const { rerender } = render(withCurrent(SHEET, 1))
    rerender(withCurrent(SHEET, 99))
    expect(marked()).toEqual([])
    expect(focus).not.toHaveBeenCalled()
    rerender(withCurrent(SHEET, 3))
    expect(document.activeElement).toBe(heading(3))
  })

  it('takes the mark away when it is given no current step again', () => {
    const { rerender } = render(withCurrent(SHEET, 1))
    expect(marked()).toEqual(['LI step Step 1: Board 1'])
    rerender(withCurrent(SHEET, undefined))
    expect(marked()).toEqual([])
    expect(screen.queryByText('Current step')).not.toBeInTheDocument()
    expect(document.querySelector('a, input, select, textarea, [tabindex]')).toBeNull()
    expect(focus).not.toHaveBeenCalled()
    expect(scrolled).toEqual([])
  })

  it('shows no mark on instructions that are not ready, whatever step is current', () => {
    const notReady = { ...SHEET, not_ready: ['Fix the problems in the design first.'] }
    const { rerender } = render(withCurrent(notReady, 1))
    rerender(withCurrent(notReady, 2))
    expect(marked()).toEqual([])
    expect(screen.queryByText('Current step')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Fix the problems in the design first.'])
    expect(document.activeElement).toBe(document.body)
    expect(scrolled).toEqual([])
    // The same sheet once it is ready: its steps, with the current one marked.
    rerender(withCurrent(SHEET, 2))
    expect(marked()).toEqual(['LI step Step 2: Board 2'])
    expect(stepHeadings()).toHaveLength(4)
  })

  it('changes nothing in the object it is given', () => {
    const sheet = freeze(sheetOf(STUDS))
    const was = JSON.stringify(sheet)
    const { rerender } = render(withCurrent(sheet, 1))
    rerender(withCurrent(sheet, 9))
    expect(marked()).toEqual(['LI step Step 9: Rod 1'])
    expect(JSON.stringify(sheet)).toBe(was)
  })
})


describe('moving through the steps', () => {
  // What the address bar would say, and the browser's Back button.
  function Browser() {
    const { pathname, search } = useLocation()
    const navigate = useNavigate()
    return (
      <>
        <p id="address">{pathname + search}</p>
        <button type="button" onClick={() => navigate(-1)}>Browser back</button>
      </>
    )
  }
  // The page at an address, reached from another page of the app.
  function openAt(path) {
    return render(
      <MemoryRouter initialEntries={['/before', path]}>
        <ThemeProvider theme={theme}>
          <Routes>
            <Route path="/designs/:id/instructions" element={<Instructions />} />
            <Route path="*" element={<p>Another page</p>} />
          </Routes>
          <Browser />
          <Link to="/designs/8/instructions">The other design</Link>
        </ThemeProvider>
      </MemoryRouter>,
    )
  }
  const address = () => document.getElementById('address').textContent

  const bar = () => screen.getByRole('group', { name: 'Steps' })
  const back = () => within(bar()).getByRole('button', { name: 'Back' })
  const next = () => within(bar()).getByRole('button', { name: 'Next' })
  const count = () => bar().querySelector('p').textContent
  // The steps marked as the current one, as their headings.
  const marked = () => [...document.querySelectorAll('ol > li[aria-current="step"]')].map((item) => item.querySelector('h3').textContent)
  const heading = (n) => screen.getByRole('heading', { level: 3, name: new RegExp(`^Step ${n}:`) })
  // Presses a button of the bar and waits until the count says step `n`.
  async function press(button, n) {
    fireEvent.click(button)
    await waitFor(() => expect(count()).toMatch(new RegExp(`^Step ${n} of `)))
  }
  // The page with the Balanced closet, once its steps are there.
  async function opened(path = '/designs/7/instructions') {
    api.getDesign.mockImplementation(async (id) => (id === '7' ? READY : OTHER))
    const view = openAt(path)
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    return view
  }

  // jsdom has no scrollIntoView. Each thing the page scrolls is kept, with how.
  const scrolled = []
  beforeEach(() => {
    scrolled.length = 0
    Element.prototype.scrollIntoView = function scrollIntoView(how) { scrolled.push([this.textContent, how]) }
  })
  afterEach(() => {
    delete Element.prototype.scrollIntoView
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('opens at step 1: it is marked, Back is off, and nothing takes the focus until a move', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    await opened()
    expect(marked()).toEqual(['Step 1: Panel 3'])
    expect(count()).toBe('Step 1 of 16')
    expect(back()).toBeDisabled()
    expect(next()).toBeEnabled()
    expect(within(bar()).getAllByRole('button').map((button) => button.textContent)).toEqual(['Back', 'Next'])
    // Opening the page writes nothing into the address.
    expect(address()).toBe('/designs/7/instructions')
    // And it moves nothing. The sheet's effect can run a moment after the steps are drawn,
    // so this is read after one move: that move is the first to take the focus and to scroll.
    await press(next(), 2)
    expect(focus).toHaveBeenCalledTimes(1)
    expect(focus.mock.contexts[0]).toBe(heading(2))
    expect(scrolled).toEqual([['Step 2: Panel 1', { block: 'start' }]])
  })

  it('goes on a step with Next and back a step with Back, and says which step it is at', async () => {
    await opened()
    await press(next(), 2)
    expect(count()).toBe('Step 2 of 16')
    expect(marked()).toEqual(['Step 2: Panel 1'])
    expect(back()).toBeEnabled()
    await press(next(), 3)
    expect(marked()).toEqual(['Step 3: Rail 1'])
    await press(back(), 2)
    expect(count()).toBe('Step 2 of 16')
    expect(marked()).toEqual(['Step 2: Panel 1'])
    await press(back(), 1)
    expect(marked()).toEqual(['Step 1: Panel 3'])
    expect(back()).toBeDisabled()
  })

  it('moves the focus to the heading of the new step and puts it at the top of the screen', async () => {
    await opened()
    await press(next(), 2)
    expect(document.activeElement).toBe(heading(2))
    expect(scrolled).toEqual([['Step 2: Panel 1', { block: 'start' }]])
    await press(next(), 3)
    expect(document.activeElement).toBe(heading(3))
    await press(back(), 2)
    expect(document.activeElement).toBe(heading(2))
    expect(scrolled.map(([text]) => text)).toEqual(['Step 2: Panel 1', 'Step 3: Rail 1', 'Step 2: Panel 1'])
    // The step says what it is: a screen reader reads the heading that has the focus.
    expect(document.activeElement).toHaveAccessibleName('Step 2: Panel 1')
    // No part of the page is read out on top of that.
    expect(bar().querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull()
  })

  it('keeps every step on the page, whichever is the current one', async () => {
    await opened()
    for (const n of [2, 3, 4, 5, 6, 7, 8]) await press(next(), n)
    expect(marked()).toEqual(['Step 8: Toe kick 1'])
    expect(stepHeadings()).toEqual(STEPS)
    expect(document.querySelectorAll('ol > li')).toHaveLength(16)
    expect(screen.getByRole('region', { name: 'Before you start' })).toBeInTheDocument()
    expect(linesOfStep(8)[0]).toBe('Step 8: Toe kick 1')
    expect(document.querySelector('ol > li [hidden], ol > li[hidden], details')).toBeNull()
  })

  it('turns Next off at the last step, and Back off at the first', async () => {
    await opened('/designs/7/instructions?step=15')
    expect(next()).toBeEnabled()
    await press(next(), 16)
    expect(count()).toBe('Step 16 of 16')
    expect(marked()).toEqual(['Step 16: Rod 1'])
    expect(next()).toBeDisabled()
    expect(back()).toBeEnabled()
    // The focus is on the step, not left on a button that is off.
    expect(document.activeElement).toBe(heading(16))
    // A press on a button that is off moves nothing.
    fireEvent.click(next())
    expect(address()).toBe('/designs/7/instructions?step=16')
    await press(back(), 15)
    expect(next()).toBeEnabled()
  })

  it('keeps the current step in the address, so the browser\'s Back button goes back a step', async () => {
    await opened()
    await press(next(), 2)
    expect(address()).toBe('/designs/7/instructions?step=2')
    await press(next(), 3)
    expect(address()).toBe('/designs/7/instructions?step=3')
    await press(back(), 2)
    expect(address()).toBe('/designs/7/instructions?step=2')

    // Three moves were made, so the browser goes back through three: 3, 2, then the page as it opened.
    const browserBack = screen.getByRole('button', { name: 'Browser back' })
    await press(browserBack, 3)
    expect(marked()).toEqual(['Step 3: Rail 1'])
    expect(document.activeElement).toBe(heading(3))
    await press(browserBack, 2)
    await press(browserBack, 1)
    expect(address()).toBe('/designs/7/instructions')
    expect(marked()).toEqual(['Step 1: Panel 3'])
    expect(document.activeElement).toBe(heading(1))
    // Once more leaves the page for the one before it.
    fireEvent.click(browserBack)
    expect(await screen.findByText('Another page')).toBeInTheDocument()
    expect(address()).toBe('/before')
  })

  it('opens at the step in the address, and goes to it', async () => {
    await opened('/designs/7/instructions?step=9')
    expect(count()).toBe('Step 9 of 16')
    expect(marked()).toEqual(['Step 9: Shelf 1'])
    expect(back()).toBeEnabled()
    expect(next()).toBeEnabled()
    // The sheet goes there in an effect, which can run a moment after the steps are drawn.
    await waitFor(() => expect(document.activeElement).toBe(heading(9)))
    expect(scrolled).toEqual([['Step 9: Shelf 1', { block: 'start' }]])
    expect(address()).toBe('/designs/7/instructions?step=9')
    await press(next(), 10)
    expect(address()).toBe('/designs/7/instructions?step=10')

    // The first and the last step.
    cleanup()
    await opened('/designs/7/instructions?step=1')
    expect(marked()).toEqual(['Step 1: Panel 3'])
    expect(back()).toBeDisabled()
    cleanup()
    await opened('/designs/7/instructions?step=16')
    expect(marked()).toEqual(['Step 16: Rod 1'])
    expect(next()).toBeDisabled()
    // A number written with a zero in front is that number.
    cleanup()
    await opened('/designs/7/instructions?step=03')
    expect(marked()).toEqual(['Step 3: Rail 1'])
  })

  it('opens at step 1, with no error, when the address names no step of the design', async () => {
    const errors = vi.spyOn(console, 'error')
    const wrong = ['abc', '0', '17', '-3', '2.5', '', '1e1', '3x', '%203', 'Infinity', 'NaN', '99999999999999999999999', '0x3', '٣']
    for (const text of wrong) {
      const path = `/designs/7/instructions?step=${text}`
      await opened(path)
      expect(count(), text).toBe('Step 1 of 16')
      expect(marked(), text).toEqual(['Step 1: Panel 3'])
      expect(back(), text).toBeDisabled()
      expect(stepHeadings(), text).toEqual(STEPS)
      // The address is left as it was written.
      expect(address(), text).toBe(path)
      cleanup()
    }
    // Something else in the address is no step.
    await opened('/designs/7/instructions?page=4')
    expect(count()).toBe('Step 1 of 16')
    // Next goes on from step 1.
    cleanup()
    await opened('/designs/7/instructions?step=abc')
    await press(next(), 2)
    expect(address()).toBe('/designs/7/instructions?step=2')
    expect(errors).not.toHaveBeenCalled()
  })

  it('counts the steps of the design that is open: a number past its last step is step 1', async () => {
    // The Hanging closet has 9 steps.
    await opened('/designs/8/instructions?step=9')
    expect(count()).toBe('Step 9 of 9')
    expect(next()).toBeDisabled()
    cleanup()
    await opened('/designs/8/instructions?step=12')
    expect(count()).toBe('Step 1 of 9')
    expect(back()).toBeDisabled()
  })

  it('starts at step 1 of another design', async () => {
    await opened('/designs/7/instructions?step=12')
    fireEvent.click(screen.getByRole('link', { name: 'The other design' }))
    expect(await screen.findByText('Bedroom closet · Closet')).toBeInTheDocument()
    expect(address()).toBe('/designs/8/instructions')
    // Once the plan of that design is there. This route has no key for each design, as the app's has.
    await waitFor(() => expect(count()).toBe('Step 1 of 9'))
    expect(marked()).toHaveLength(1)
    expect(marked()[0]).toMatch(/^Step 1: /)
  })

  it('asks the server and the engine for nothing more, and stores nothing', async () => {
    vi.stubGlobal('fetch', vi.fn())
    const was = JSON.stringify(READY)
    await opened()
    const first = given.at(-1)
    for (const n of [2, 3, 4]) await press(next(), n)
    await press(back(), 3)

    // One design loaded, one plan asked for, and no other call to the server.
    expect(api.getDesign).toHaveBeenCalledTimes(1)
    expect(assemblyPlan).toHaveBeenCalledTimes(1)
    for (const [name, call] of Object.entries(api)) {
      if (vi.isMockFunction(call) && name !== 'getDesign') expect(call, name).not.toHaveBeenCalled()
    }
    expect(fetch).not.toHaveBeenCalled()
    // The design is as it was, and so is what the sheet is given: the step is not in it.
    expect(JSON.stringify(READY)).toBe(was)
    expect(given.at(-1)).toEqual(first)
    expect(Object.keys(given.at(-1))).toEqual(['design_name', 'design_kind', 'revision', 'generated_on', 'all_measured', 'not_ready', 'above', 'steps', 'stuck'])
    expect(screen.getByText(/^Revision 12 · /)).toBeInTheDocument()
  })

  it('has the buttons under the sheet and outside it, at the bottom of the screen', async () => {
    await opened()
    const sheet = document.querySelector('article')
    expect(sheet).not.toContainElement(bar())
    expect(sheet.compareDocumentPosition(bar()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(bar().className).toMatch(/\bsticky\b/)
    expect(bar().className).toMatch(/\bbottom-0\b/)
    // Not for paper.
    expect(bar().className).toMatch(/\bprint:hidden\b/)
    // Back, the count, then Next.
    expect([...bar().children].map((each) => each.textContent)).toEqual(['Back', 'Step 1 of 16', 'Next'])
    // The link back to the design is still the only link of the page itself.
    expect(screen.getByRole('link', { name: 'Back to the design' })).toHaveAttribute('href', '/designs/7')
  })

  it('shows no buttons and no count where there are no steps', async () => {
    api.getDesign.mockResolvedValue(UNMEASURED)
    openAt('/designs/7/instructions?step=2')
    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Steps' })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Step \d+ of/)).not.toBeInTheDocument()
    expect(marked()).toEqual([])

    cleanup()
    api.getDesign.mockResolvedValue({ ...READY, parts: [] })
    openAt('/designs/7/instructions')
    expect(await screen.findByText('Nothing to build yet.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Steps' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Browser back'])
  })

  it('shows both buttons off for a design with one step', async () => {
    api.getDesign.mockResolvedValue({ ...READY, parts: [{ id: 'rod-1', type: 'rod', x0: 0, x1: 2304, y: 2576, z: 352, contents: 'mixed' }] })
    openAt('/designs/7/instructions')
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    expect(count()).toBe('Step 1 of 1')
    expect(marked()).toEqual(['Step 1: Rod 1'])
    expect(back()).toBeDisabled()
    expect(next()).toBeDisabled()
  })

  it('works at its address in the app, inside the layout', async () => {
    api.getDesign.mockImplementation(async (id) => (id === '7' ? READY : OTHER))
    openApp('/designs/7/instructions?step=4')
    expect(await screen.findByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    expect(count()).toBe('Step 4 of 16')
    expect(marked()).toEqual(['Step 4: Panel 2'])
    await press(next(), 5)
    expect(marked()).toEqual(['Step 5: Rail 2'])
    expect(document.activeElement).toBe(heading(5))
    // Still one side menu and one <main>, with the buttons inside it.
    expect(screen.getByRole('navigation')).toBeInTheDocument()
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(screen.getByRole('main')).toContainElement(bar())
    expect(api.getDesign).toHaveBeenCalledTimes(1)

    // Another design starts at its own step 1.
    fireEvent.click(screen.getByRole('link', { name: 'The other design' }))
    expect(await screen.findByText('Bedroom closet · Closet')).toBeInTheDocument()
    expect(count()).toBe('Step 1 of 9')
  })
})