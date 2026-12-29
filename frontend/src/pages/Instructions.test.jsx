// The instructions page: it loads one design, works out its assembly plan and shows the
// steps as words. The server is replaced; the engine and the sheet are the real ones.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react'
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


// The 3D view needs WebGL, which jsdom doesn't have. What the page gives it is kept.
const scenes = []
vi.mock('../scene/StepScene.jsx', () => ({
  default: (props) => {
    scenes.push(props)
    return <p>The 3D view</p>
  },
}))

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
  'Step 8: Shelf 5', 'Step 9: Toe kick 1', 'Step 10: Shelf 1', 'Step 11: Shelf 2', 'Step 12: Shelf 3', 'Step 13: Shelf 4',
  'Step 14: Rod 2', 'Step 15: Rod 3', 'Step 16: Rod 1',
]
const JIG = 'These steps join the boards with pocket-hole screws. You need a pocket-hole jig for them, and your tool answers do not list one.'
const ABOVE = [JIG, 'The drawer boxes and their slides are not in these steps.']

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

// The ticks the server holds for each design, by its id, and what it does with a change:
// the whole list, or keys taken out and keys added at the end, each key once.
const progress = new Map()
const changedBy = (keys, change) => (change.ticks ? [...new Set(change.ticks)] : [...new Set([...keys.filter((key) => !(change.remove ?? []).includes(key)), ...(change.add ?? [])])])
function serveProgress() {
  api.getProgress.mockImplementation(async (id) => [...(progress.get(String(Number(id))) ?? [])])
  api.updateProgress.mockImplementation(async (id, change) => {
    const design = String(Number(id))
    progress.set(design, changedBy(progress.get(design) ?? [], change))
    return [...progress.get(design)]
  })
}

beforeEach(() => {
  api.getDesign.mockReset()
  api.getMe.mockReset()
  api.designs.mockReset()
  // The server keeps no tick from the test before.
  api.getProgress.mockReset()
  api.updateProgress.mockReset()
  progress.clear()
  serveProgress()
  // Back to the real engine, with nothing kept from the test before.
  assemblyPlan.mockReset()
  given.length = 0
  scenes.length = 0
  // Nothing is kept in the browser from the test before.
  localStorage.clear()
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
    // Nothing to download: the steps have no PDF. One button shows the piece drawings, and
    // the others move through the steps: one at the end of the current step, and the bar.
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Show the piece drawings', 'Next step', 'Back', 'Next'])
  })

  it('shows what the steps do not cover: above the steps, and as notes on the steps of the boards', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()

    const block = await screen.findByRole('region', { name: 'Before you start' })
    expect(within(block).getAllByRole('listitem').map((item) => item.textContent)).toEqual(ABOVE)
    // No stud is marked in this closet, and the step of every rail says so.
    const note = 'Note: No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.'
    for (const n of [3, 5, 7]) expect(linesOfStep(n).at(-1)).toBe(note)
    // Two rails end on the two faces of each middle panel. The engine moves their holes
    // apart, so no step is told that its screws would meet another board's: the places
    // in its own lines already differ.
    expect(screen.queryByText(/inside the panel/)).not.toBeInTheDocument()
    expect(screen.getAllByText('Note:', { exact: false })).toHaveLength(3)
    expect(linesOfStep(3)).toContain('Before it goes up, drill 2 pocket holes in its front face at its right end, 3/4 in and 2 1/4 in from its bottom edge, for the screws into Panel 1.')
    expect(linesOfStep(5).slice(2, 4)).toEqual([
      'Before it goes up, drill 2 pocket holes in its front face at its left end, 1 1/4 in and 2 3/4 in from its bottom edge, for the screws into Panel 1.',
      'Before it goes up, drill 2 pocket holes in its front face at its right end, 3/4 in and 2 1/4 in from its bottom edge, for the screws into Panel 2.',
    ])
  })

  it('words each step with the width of the space, so a board at the right wall is said to be there', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    // The space is 72 in wide, 96 in high and 24 in deep. Panel 4 ends at 72 in.
    expect(linesOfStep(6)).toEqual([
      'Step 6: Panel 4',
            '83 1/4 in long, 14 in wide, 3/4 in thick',
      'Before it goes up, drill 3 pocket holes in its left face at its top end, 1 in, 7 in and 13 in from its back edge, for the screws into Shelf 5.',
      'Stand it on the floor, with its back edge against the back wall and its right face against the right wall.',
      'Check that it stands straight up.',
      'Hold it or prop it until it stands steady.',
    ])
    // The top shelf, at step 8, runs from wall to wall.
    expect(linesOfStep(8).slice(3, 5)).toEqual(['Its left end is at the left wall.', 'Its right end is at the right wall.'])
    expect(linesOfStep(2)[3]).toBe('Stand it on the floor, with its back edge against the back wall and its left face 30 in from the left wall.')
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
    for (const step of sheet.steps) expect(Object.keys(step)).toEqual(['n', 'id', 'phase', 'title', 'size', 'caption', 'meets', 'checks', 'studs', 'before', 'how', 'fix', 'about', 'info', 'place', 'views', 'notes'])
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
      // Its right end faces Rail 2 through Panel 1, so the holes there are 1/4 in lower.
      before: [
        'Before it goes up, drill 2 pocket holes in its front face at its left end, 1 in and 2 1/2 in from its bottom edge, for the screws into Panel 3.',
        'Before it goes up, drill 2 pocket holes in its front face at its right end, 3/4 in and 2 1/4 in from its bottom edge, for the screws into Panel 1.',
      ],
      how: [],
      fix: [
        'Drive 2 screws through the pocket holes at its left end into Panel 3.',
        'Drive 2 screws through the pocket holes at its right end into Panel 1.',
        'Use this screw in the pocket holes: 1 1/4 in coarse-thread washer-head pocket-hole screw.',
      ],
      about: [
        { name: 'This piece', text: 'Rail 1, a rail on the back wall' },
        { name: 'Held by', text: 'Panel 3 (at its left end) and Panel 1 (at its right end)' },
        { name: 'Tools', text: 'a tape measure, a drill, a level and a pocket-hole jig' },
        { name: 'Have ready', text: '4 pocket-hole screws' },
      ],
      info: ['Use this screw in the pocket holes: 1 1/4 in coarse-thread washer-head pocket-hole screw.'],
      // Where the rail is, in stored units: from and to across the wall, up from the floor and out from the back wall.
      place: '24,960,2552,2664,0,24',
      // One drawing: its front face, with the two holes at each end.
      views: [expect.objectContaining({ title: 'Rail 1, seen at its front face' })],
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
    expect(within(block).getAllByRole('listitem')).toHaveLength(1)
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
    expect(marked()).toEqual(['Step 8: Shelf 5'])
    expect(stepHeadings()).toEqual(STEPS)
    expect(document.querySelectorAll('ol > li')).toHaveLength(16)
    expect(screen.getByRole('region', { name: 'Before you start' })).toBeInTheDocument()
    expect(linesOfStep(8)[0]).toBe('Step 8: Shelf 5')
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
    expect(marked()).toEqual(['Step 9: Toe kick 1'])
    expect(back()).toBeEnabled()
    expect(next()).toBeEnabled()
    // The sheet goes there in an effect, which can run a moment after the steps are drawn.
    await waitFor(() => expect(document.activeElement).toBe(heading(9)))
    expect(scrolled).toEqual([['Step 9: Toe kick 1', { block: 'start' }]])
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

    // One design loaded with the boxes ticked on it, one plan asked for, and no other call to the server.
    expect(api.getDesign).toHaveBeenCalledTimes(1)
    expect(api.getProgress).toHaveBeenCalledTimes(1)
    expect(assemblyPlan).toHaveBeenCalledTimes(1)
    for (const [name, call] of Object.entries(api)) {
      if (vi.isMockFunction(call) && name !== 'getDesign' && name !== 'getProgress') expect(call, name).not.toHaveBeenCalled()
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

  // The button at the end of the current step. The heading of a step takes the focus, and
  // the bar comes after every step, so this is the way on that the Tab key reaches first.
  describe('the button at the end of the current step', () => {
    const onward = () => screen.getByRole('button', { name: 'Next step' })
    const item = (n) => heading(n).closest('ol > li')

    it('is at the end of the current step, in the sheet, and the bar is as it was', async () => {
      await opened()
      expect(screen.getAllByRole('button', { name: 'Next step' })).toHaveLength(1)
      expect(item(1).lastElementChild).toBe(onward())
      expect(document.querySelector('article')).toContainElement(onward())
      expect(bar()).not.toContainElement(onward())
      expect([...bar().children].map((each) => each.textContent)).toEqual(['Back', 'Step 1 of 16', 'Next'])
      // Not for paper.
      expect(onward().className).toMatch(/\bprint:hidden\b/)
    })

    it('goes on a step as Next does: the current step, the count, the address and the focus', async () => {
      await opened()
      await press(onward(), 2)
      expect(marked()).toEqual(['Step 2: Panel 1'])
      expect(count()).toBe('Step 2 of 16')
      expect(address()).toBe('/designs/7/instructions?step=2')
      expect(document.activeElement).toBe(heading(2))
      expect(scrolled).toEqual([['Step 2: Panel 1', { block: 'start' }]])
      expect(back()).toBeEnabled()
      // It went with the current step, and goes on from there.
      expect(item(2).lastElementChild).toBe(onward())
      expect(within(item(1)).queryByRole('button')).toBeNull()
      await press(onward(), 3)
      expect(address()).toBe('/designs/7/instructions?step=3')
      expect(document.activeElement).toBe(heading(3))
      expect(scrolled.map(([text]) => text)).toEqual(['Step 2: Panel 1', 'Step 3: Rail 1'])
    })

    it('comes after the boxes of its step and before the boxes of the step after it', async () => {
      await opened('/designs/7/instructions?step=10')
      const own = within(item(10)).getAllByRole('checkbox')
      expect(own).toHaveLength(6)
      for (const box of own) expect(box.compareDocumentPosition(onward()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      for (const box of within(item(11)).getAllByRole('checkbox')) expect(onward().compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(onward().compareDocumentPosition(bar()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('mixes with the bar and the browser\'s Back button: each move is one step in the address', async () => {
      await opened()
      await press(onward(), 2)
      await press(next(), 3)
      await press(onward(), 4)
      expect(address()).toBe('/designs/7/instructions?step=4')
      await press(back(), 3)
      expect(item(3).lastElementChild).toBe(onward())
      const browserBack = screen.getByRole('button', { name: 'Browser back' })
      await press(browserBack, 4)
      await press(browserBack, 3)
      await press(browserBack, 2)
      expect(marked()).toEqual(['Step 2: Panel 1'])
      expect(item(2).lastElementChild).toBe(onward())
    })

    it('is gone at the last step, where the focus is on the step', async () => {
      await opened('/designs/7/instructions?step=15')
      await press(onward(), 16)
      expect(marked()).toEqual(['Step 16: Rod 1'])
      expect(address()).toBe('/designs/7/instructions?step=16')
      expect(screen.queryByRole('button', { name: 'Next step' })).toBeNull()
      expect(next()).toBeDisabled()
      expect(document.activeElement).toBe(heading(16))
      // Back from there it is on the step again.
      await press(back(), 15)
      expect(item(15).lastElementChild).toBe(onward())
    })

    it('is not there for a design with one step, or where there are no steps', async () => {
      api.getDesign.mockResolvedValue({ ...READY, parts: [{ id: 'rod-1', type: 'rod', x0: 0, x1: 2304, y: 2576, z: 352, contents: 'mixed' }] })
      openAt('/designs/7/instructions')
      await screen.findByRole('heading', { level: 1, name: 'Instructions' })
      expect(count()).toBe('Step 1 of 1')
      expect(screen.queryByRole('button', { name: 'Next step' })).toBeNull()

      cleanup()
      api.getDesign.mockResolvedValue(UNMEASURED)
      openAt('/designs/7/instructions')
      expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Next step' })).toBeNull()
    })

    it('asks the server and the engine for nothing more, and ticks nothing', async () => {
      await opened()
      await press(onward(), 2)
      await press(onward(), 3)
      expect(api.getDesign).toHaveBeenCalledTimes(1)
      expect(api.getProgress).toHaveBeenCalledTimes(1)
      expect(api.updateProgress).not.toHaveBeenCalled()
      expect(assemblyPlan).toHaveBeenCalledTimes(1)
      expect(screen.getAllByRole('checkbox').filter((each) => each.checked)).toEqual([])
    })

    it('works at its address in the app, inside the layout', async () => {
      api.getDesign.mockResolvedValue(READY)
      openApp('/designs/7/instructions?step=4')
      expect(await screen.findByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
      await press(onward(), 5)
      expect(marked()).toEqual(['Step 5: Rail 2'])
      expect(document.activeElement).toBe(heading(5))
      expect(screen.getByRole('main')).toContainElement(onward())
    })
  })
})


describe('the 3D view', () => {
  const view = () => screen.getByRole('region', { name: '3D view' })

  it('shows the build above the steps, and gives it the space, the finish, the steps and the current step', async () => {
    const design = { ...READY, finish: { color: 'white', rod: 'wood' } }
    api.getDesign.mockResolvedValue(design)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    expect(within(view()).getByText('The 3D view')).toBeInTheDocument()
    const props = scenes.at(-1)
    expect(Object.keys(props).sort()).toEqual(['at', 'finish', 'joined', 'marks', 'onStep', 'steps', 'zone'])
    expect(props.zone).toBe(design.zone)
    expect(props.finish).toBe(design.finish)
    expect(props.at).toBe(1)
    // The rows of the plan, each with the box of its board. The words of the sheet have none.
    expect(props.steps.map((step) => `Step ${step.n}: ${step.label}`)).toEqual(STEPS)
    expect(props.steps[2]).toMatchObject({ n: 3, id: 'rail-1', type: 'rail', box: { x0: 24, x1: 960, y0: 2552, y1: 2664, z0: 0, z1: 24 } })
    expect(given.at(-1).steps[2]).not.toHaveProperty('box')
  })

  it('has the view above the sheet, in a part of the page with a name, and leaves it off paper', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    const sheet = document.querySelector('article')
    expect(sheet).not.toContainElement(view())
    expect(view().compareDocumentPosition(sheet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(view().className).toMatch(/\bprint:hidden\b/)
    // It has a height of its own: a canvas is as high as what it is in.
    expect(view().className).toMatch(/\bh-\[38dvh\]/)
    expect(screen.getAllByText('The 3D view')).toHaveLength(1)
  })

  it('follows the current step, with the same space and the same steps', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    const first = scenes.at(-1)
    expect(first.at).toBe(1)

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(2))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(3))
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(2))

    expect(scenes.at(-1).zone).toBe(first.zone)
    expect(scenes.at(-1).steps).toEqual(first.steps)
    // No more is asked of the engine for it.
    expect(assemblyPlan).toHaveBeenCalledTimes(1)
  })

  it('shows no 3D view where there are no steps', async () => {
    api.getDesign.mockResolvedValue(UNMEASURED)
    openPage()
    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '3D view' })).not.toBeInTheDocument()

    cleanup()
    api.getDesign.mockResolvedValue({ ...READY, parts: [] })
    openPage()
    expect(await screen.findByText('Nothing to build yet.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '3D view' })).not.toBeInTheDocument()
    expect(scenes).toEqual([])
  })

  it('shows the view at its address in the app', async () => {
    api.getDesign.mockResolvedValue(READY)
    openApp('/designs/7/instructions?step=4')
    expect(await screen.findByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toContainElement(view())
    expect(scenes.at(-1).at).toBe(4)
  })
})


describe('the layout of the page', () => {
  // What scrolls: the thing the sheet is in.
  const pane = () => document.querySelector('article').parentElement
  const view = () => screen.getByRole('region', { name: '3D view' })
  const bar = () => screen.getByRole('group', { name: 'Steps' })

  it('is a column as high as the screen, less the padding around it and the bar across the top of a phone', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    const column = pane().parentElement
    expect(column.className).toMatch(/\bflex\b/)
    expect(column.className).toMatch(/\bflex-col\b/)
    expect(column.className).toContain('h-[calc(100dvh-5.5rem)]')
    expect(column.className).toContain('md:h-[calc(100dvh-2rem)]')
    // Still no wider than a Letter page.
    expect(column.className).toMatch(/\bmax-w-204\b/)
    // The link back, the 3D view, then what scrolls.
    expect([...column.children]).toEqual([screen.getByRole('link', { name: 'Back to the design' }).parentElement, view(), pane()])
  })

  it('keeps the 3D view at its height and lets the words scroll under it, on their own', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    expect(view().className).toMatch(/\bshrink-0\b/)
    expect(view().className).toMatch(/\bh-\[38dvh\]/)
    expect(pane().className).toMatch(/\boverflow-y-auto\b/)
    expect(pane().className).toMatch(/\bflex-1\b/)
    // Without this a column lets what is in it grow past its height, and nothing scrolls.
    expect(pane().className).toMatch(/\bmin-h-0\b/)
    expect(pane()).not.toContainElement(view())
    expect(pane()).not.toContainElement(screen.getByRole('link', { name: 'Back to the design' }))
  })

  it('has the buttons in what scrolls, after the sheet, stuck to the bottom of it', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    expect([...pane().children]).toEqual([document.querySelector('article'), bar()])
    expect(bar().className).toMatch(/\bsticky\b/)
    expect(bar().className).toMatch(/\bbottom-0\b/)
  })

  it('is as long as its words on paper, with nothing cut off', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    const column = pane().parentElement
    expect(column.className).toMatch(/\bprint:h-auto\b/)
    expect(column.className).toMatch(/\bprint:block\b/)
    expect(pane().className).toMatch(/\bprint:overflow-visible\b/)
    // The link back to the design is for the screen only.
    expect(screen.getByRole('link', { name: 'Back to the design' }).closest('.print\\:hidden')).not.toBeNull()
  })

  it('prints with no menu beside it: in the app, the side menu and the top bar of a phone are left off paper', async () => {
    api.getDesign.mockResolvedValue(READY)
    openApp('/designs/7/instructions')
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    // The menu on a wide screen, and the bar with the Menu button on a phone.
    expect(screen.getByRole('navigation').closest('.print\\:hidden')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Menu' }).closest('.print\\:hidden')).not.toBeNull()
    // The sheet itself is not inside anything that is left off paper.
    expect(document.querySelector('article').closest('.print\\:hidden')).toBeNull()
  })

  it('has the same column, with only the words in it, where there are no steps', async () => {
    api.getDesign.mockResolvedValue(UNMEASURED)
    openPage()
    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()

    expect(pane().className).toMatch(/\boverflow-y-auto\b/)
    expect([...pane().children]).toEqual([document.querySelector('article')])
    expect([...pane().parentElement.children]).toEqual([screen.getByRole('link', { name: 'Back to the design' }).parentElement, pane()])
  })
})

describe('a click on a board in the 3D view', () => {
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
  // The page with the Balanced closet, reached from another page of the app.
  async function opened(path = '/designs/7/instructions') {
    api.getDesign.mockResolvedValue(READY)
    render(
      <MemoryRouter initialEntries={['/before', path]}>
        <ThemeProvider theme={theme}>
          <Routes>
            <Route path="/designs/:id/instructions" element={<Instructions />} />
            <Route path="*" element={<p>Another page</p>} />
          </Routes>
          <Browser />
        </ThemeProvider>
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
  }
  const address = () => document.getElementById('address').textContent
  const count = () => screen.getByRole('group', { name: 'Steps' }).querySelector('p').textContent
  const marked = () => [...document.querySelectorAll('ol > li[aria-current="step"]')].map((item) => item.querySelector('h3').textContent)
  // What the view does when a board is clicked: it calls onStep with the number of its step.
  async function click(n) {
    act(() => scenes.at(-1).onStep(n))
    await waitFor(() => expect(count()).toMatch(new RegExp(`^Step ${n} of `)))
  }

  it('goes to the step that puts the board up: the words, the count, the address and the view', async () => {
    await opened('/designs/7/instructions?step=9')
    await click(4)
    expect(count()).toBe('Step 4 of 16')
    expect(marked()).toEqual(['Step 4: Panel 2'])
    expect(address()).toBe('/designs/7/instructions?step=4')
    expect(scenes.at(-1).at).toBe(4)
    // The words go there as they do for Back and Next: the heading of the step has the focus.
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 3, name: /^Step 4:/ }))
  })

  it('goes on to a later step as well as back to an earlier one', async () => {
    await opened()
    await click(16)
    expect(marked()).toEqual(['Step 16: Rod 1'])
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await click(2)
    expect(marked()).toEqual(['Step 2: Panel 1'])
  })

  it('changes nothing for a click on the board of the current step', async () => {
    await opened()
    act(() => scenes.at(-1).onStep(1))
    // The address is as it was: no ?step=1 is written into it.
    expect(address()).toBe('/designs/7/instructions')
    expect(count()).toBe('Step 1 of 16')

    await click(3)
    act(() => scenes.at(-1).onStep(3))
    act(() => scenes.at(-1).onStep(3))
    expect(address()).toBe('/designs/7/instructions?step=3')
    // One move was made, so one press of the browser's Back button undoes it, and the next leaves the page.
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }))
    await waitFor(() => expect(count()).toBe('Step 1 of 16'))
    expect(address()).toBe('/designs/7/instructions')
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }))
    expect(await screen.findByText('Another page')).toBeInTheDocument()
  })

  it('asks the server and the engine for nothing more', async () => {
    await opened()
    await click(5)
    await click(2)
    expect(api.getDesign).toHaveBeenCalledTimes(1)
    expect(assemblyPlan).toHaveBeenCalledTimes(1)
  })
})

describe('how the boards are joined', () => {
  const POCKET = 'Use this screw in the pocket holes: 1 1/4 in coarse-thread washer-head pocket-hole screw.'
  const above = () => within(screen.getByRole('region', { name: 'Before you start' })).getAllByRole('listitem').map((item) => item.textContent)
  // The closet with these tool answers.
  const withTools = (tools) => ({ ...READY, tool_profile: { tools, cutting: 'store', experience: 'none' } })

  it('says on the step of a shelf which holes to drill before it goes up, and which screws fix it', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    expect(linesOfStep(10)).toEqual([
      'Step 10: Shelf 1',
      '17 1/2 in long, 14 in wide, 3/4 in thick',
      'Before it goes up, drill 3 pocket holes in its underside at each end, 1 in, 7 in and 13 in from its back edge, for the screws into Panel 1 and Panel 2.',
      'Set it flat, with its top 36 in from the floor and its back edge against the back wall.',
      'Its left end meets the face of Panel 1.',
      'Its right end meets the face of Panel 2.',
      'Keep it at that height while its screws go in: clamp it to the boards its ends meet, or rest it on two scraps cut to the same length, one under each end.',
      'Check that it is level.',
      'Drive 3 screws through the pocket holes at its left end into Panel 1.',
      'Drive 3 screws through the pocket holes at its right end into Panel 2.',
      POCKET,
    ])
  })

  it('fixes the top shelf through the holes drilled in the panels at their own steps', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    // Panel 3 is step 1 and the top shelf is step 8.
    expect(linesOfStep(1)[2]).toBe('Before it goes up, drill 3 pocket holes in its right face at its top end, 1 in, 7 in and 13 in from its back edge, for the screws into Shelf 5.')
    expect(linesOfStep(8).slice(-2)).toEqual(['Drive screws up into it through the pocket holes at the top of Panel 1, Panel 2, Panel 3 and Panel 4: 3 at each.', POCKET])
  })

  it('says on the step of a rod where its two supports go and how it is hung', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    expect(linesOfStep(16)).toEqual([
      'Step 16: Rod 1',
      // 1/4 in shorter than the 29 1/4 in between the two faces: a socket at each end.
      '29 in long',
      'Before it is hung, check that the screws packed with the sockets are shorter than the panel is thick.',
      'Before the sockets go on, hold it between the right face of Panel 3 and the left face of Panel 1, where it will hang: it should be a little shorter than the space, and if it is not, trim it.',
      'Screw the closed rod socket to the right face of Panel 3 and the open one, with its opening up, to the left face of Panel 1, each with 3 of those screws and with its middle 80 1/2 in from the floor and 11 in from the back wall.',
      'Hang it with its center 80 1/2 in from the floor and 11 in from the back wall.',
      'Push one end into the closed socket, then lower the other end into the open one.',
      'Its left end meets the face of Panel 3.',
      'Its right end meets the face of Panel 1.',
      'Check that it is level.',
    ])
    // How the rod goes in reaches the sheet in a list of its own, on the rods only, and has
    // a box directly after the box of where it is hung.
    const push = 'Push one end into the closed socket, then lower the other end into the open one.'
    expect(given.at(-1).steps.map((step) => step.how)).toEqual([...Array(13).fill([]), [push], [push], [push]])
    expect(given.at(-1).steps[15].fix).toEqual([])
    const stepOf = (n) => screen.getByRole('heading', { level: 3, name: new RegExp(`^Step ${n}:`) }).closest('ol > li')
    expect(within(stepOf(16)).getAllByRole('checkbox').map((each) => each.closest('li').textContent)).toEqual([
      'Before it is hung, check that the screws packed with the sockets are shorter than the panel is thick.',
      'Before the sockets go on, hold it between the right face of Panel 3 and the left face of Panel 1, where it will hang: it should be a little shorter than the space, and if it is not, trim it.',
      'Screw the closed rod socket to the right face of Panel 3 and the open one, with its opening up, to the left face of Panel 1, each with 3 of those screws and with its middle 80 1/2 in from the floor and 11 in from the back wall.',
      'Hang it with its center 80 1/2 in from the floor and 11 in from the back wall.',
      push,
      'Check that it is level.',
    ])
  })

  it('no longer says that the joinery is not in the steps', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    expect(screen.queryByText(/How the boards are joined/)).not.toBeInTheDocument()
    expect(above()).toEqual(ABOVE)
  })

  it('says a pocket-hole jig is needed, first of all, when the tool answers of the design have none', async () => {
    for (const design of [READY, withTools(['drill', 'level', 'stud_finder', 'table_saw']), withTools('unknown'), withTools([]), { ...READY, tool_profile: {} }]) {
      api.getDesign.mockResolvedValue(design)
      openPage()
      await screen.findByRole('heading', { level: 1, name: 'Instructions' })
      expect(above()[0]).toBe(JIG)
      expect(given.at(-1).above).toEqual(ABOVE)
      cleanup()
    }
  })

  it('does not say so when the tool answers have a pocket-hole jig', async () => {
    api.getDesign.mockResolvedValue(withTools(['drill', 'pocket_hole_jig']))
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    expect(above()).toEqual(['The drawer boxes and their slides are not in these steps.'])
    expect(screen.queryByText(JIG)).not.toBeInTheDocument()
    // The steps are the same with it or without it.
    expect(linesOfStep(10)).toHaveLength(11)
  })

  it('asks for no jig for a design with no joint that takes one', async () => {
    // One rod from wall to wall: nothing in the plan holds its ends.
    api.getDesign.mockResolvedValue({ ...READY, parts: [{ id: 'rod-1', type: 'rod', x0: 0, x1: 2304, y: 2576, z: 352, contents: 'mixed' }] })
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    expect(screen.queryByText(JIG)).not.toBeInTheDocument()
    expect(given.at(-1).steps[0]).toMatchObject({ before: [], fix: [] })
  })

  it('says nothing of a jig for a design that is not ready, or one with no parts', async () => {
    api.getDesign.mockResolvedValue(UNMEASURED)
    openPage()
    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(screen.queryByText(JIG)).not.toBeInTheDocument()
    expect(given.at(-1).above).toEqual([])

    cleanup()
    api.getDesign.mockResolvedValue({ ...READY, parts: [] })
    openPage()
    expect(await screen.findByText('Nothing to build yet.')).toBeInTheDocument()
    expect(given.at(-1).above).toEqual([])
  })

  it('takes the joinery from the plan as the engine gives it, and works none of it out again', async () => {
    // The engine's plan with another screw in its pocket holes: made by hand, so that the
    // words on the page can only have come from the plan.
    const { assemblyPlan: real } = await vi.importActual('../engine')
    assemblyPlan.mockImplementationOnce(async (...args) => {
      const plan = await real(...args)
      return { ...plan, joints: plan.joints.map((joint) => (joint.holes === null ? joint : { ...joint, holes: { ...joint.holes, screw: 'a screw of the plan' } })) }
    })
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    expect(linesOfStep(10).at(-1)).toBe('Use this screw in the pocket holes: a screw of the plan.')
    expect(screen.queryByText(POCKET)).not.toBeInTheDocument()
    // The plan the page shows is the engine's own, with its joinery: it has a tool list too.
    const plan = await assemblyPlan.mock.results[0].value
    expect(plan.tools).toEqual(['drill', 'pocket_hole_jig'])
  })

  it('works the joinery out once, with the plan, however often the page draws', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    const first = given.at(-1)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(2))
    expect(given.at(-1)).toEqual(first)
    expect(assemblyPlan).toHaveBeenCalledTimes(1)
  })
})

describe('the fasteners in the 3D view', () => {
  // The page at an address, with the Balanced closet.
  async function opened(path) {
    api.getDesign.mockResolvedValue(READY)
    render(
      <MemoryRouter initialEntries={[path]}>
        <ThemeProvider theme={theme}>
          <Routes>
            <Route path="/designs/:id/instructions" element={<Instructions />} />
          </Routes>
        </ThemeProvider>
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
  }
  const marks = () => scenes.at(-1).marks

  it('gives the view no marks at a step that puts in no fastener', async () => {
    // Step 1 is Panel 3: it is drilled then, and screwed when the top shelf comes.
    await opened('/designs/7/instructions')
    expect(marks()).toEqual([])
  })

  it('gives the view the pocket holes of a shelf at its step, on the shelf', async () => {
    // Step 10 is Shelf 1, from 30 3/4 to 48 1/4 in, with its underside 35 1/4 in up.
    await opened('/designs/7/instructions?step=10')
    expect(marks().map((mark) => [mark.kind, mark.board, ...mark.position])).toEqual([
      ['pocket', 'shelf-1', 30.75, 35.25, 1], ['pocket', 'shelf-1', 30.75, 35.25, 7], ['pocket', 'shelf-1', 30.75, 35.25, 13],
      ['pocket', 'shelf-1', 48.25, 35.25, 1], ['pocket', 'shelf-1', 48.25, 35.25, 7], ['pocket', 'shelf-1', 48.25, 35.25, 13],
    ])
  })

  it('gives the view the holes in the four panels at the step of the top shelf, and the sockets at the step of a rod', async () => {
    await opened('/designs/7/instructions?step=8')
    expect(marks()).toHaveLength(12)
    expect([...new Set(marks().map((mark) => mark.board))].sort()).toEqual(['panel-1', 'panel-2', 'panel-3', 'panel-4'])
    cleanup()
    await opened('/designs/7/instructions?step=16')
    expect(marks().map((mark) => [mark.kind, mark.board]).sort()).toEqual([['socket', 'panel-1'], ['socket', 'panel-3']])
  })

  it('gives the view the marks of the new step when the reader moves', async () => {
    await opened('/designs/7/instructions?step=9')
    // Step 9 is the toe kick: two holes at each end.
    expect(marks()).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(10))
    expect(marks()).toHaveLength(6)
    expect(marks().every((mark) => mark.board === 'shelf-1')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(9))
    expect(marks().every((mark) => mark.board === 'kick-1')).toBe(true)
  })

  it('marks as many screws at a step as the words of the step tell the reader to drive', async () => {
    await opened('/designs/7/instructions?step=10')
    const told = given.at(-1).steps[9].fix.filter((line) => line.startsWith('Drive 3 screws')).length * 3
    expect(told).toBe(6)
    expect(marks().filter((mark) => mark.kind === 'pocket')).toHaveLength(told)
  })
})

describe('boxes to tick', () => {
  const POCKET = 'Use this screw in the pocket holes: 1 1/4 in coarse-thread washer-head pocket-hole screw.'
  const LOAD_FAILED = "Couldn't load the boxes you ticked before. Check your connection and reload."
  const SAVE_FAILED = "Couldn't save that. Check your connection and try again."
  const stepItem = (n) => screen.getByRole('heading', { level: 3, name: new RegExp(`^Step ${n}:`) }).closest('ol > li')
  const boxes = (n) => within(stepItem(n)).getAllByRole('checkbox')
  const box = (n, line) => within(stepItem(n)).getByRole('checkbox', { name: line })
  const ticked = () => screen.getAllByRole('checkbox').filter((each) => each.checked)
  const count = () => screen.getByRole('status').textContent
  // What the server holds for a design.
  const saved = (id = '7') => progress.get(id) ?? []
  const LEVEL = 'Check that it is level.'
  // The key of the box beside this line on the board with this id: the id, where the
  // board is in the golden plan, and the line.
  const keyOf = (id, line, plan = BALANCED.result) => {
    const { box: place } = plan.nodes.find((node) => node.id === id)
    return `${id}@${[place.x0, place.x1, place.y0, place.y1, place.z0, place.z1].join(',')}|${line}`
  }

  async function opened(id) {
    openPage(id)
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
  }

  it('puts a box beside each thing to do on a step, and none beside what it meets or which screw to use', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()

    expect(boxes(10).map((each) => each.closest('li').textContent)).toEqual([
      'Before it goes up, drill 3 pocket holes in its underside at each end, 1 in, 7 in and 13 in from its back edge, for the screws into Panel 1 and Panel 2.',
      'Set it flat, with its top 36 in from the floor and its back edge against the back wall.',
      // Keeping the shelf at its height is a thing to do, so it has a box like the checks.
      'Keep it at that height while its screws go in: clamp it to the boards its ends meet, or rest it on two scraps cut to the same length, one under each end.',
      LEVEL,
      'Drive 3 screws through the pocket holes at its left end into Panel 1.',
      'Drive 3 screws through the pocket holes at its right end into Panel 2.',
    ])
    // Every line of the step is still there, in the order read.
    expect(linesOfStep(10)).toHaveLength(11)
    expect(linesOfStep(10).at(-1)).toBe(POCKET)
    expect(ticked()).toEqual([])
    expect(count()).toBe('0 of 16 steps done')
  })

  it('asks the server for the boxes ticked on the design in the address, and ticks them', async () => {
    progress.set('7', [keyOf('shelf-1', LEVEL), keyOf('shelf-2', LEVEL)])
    api.getDesign.mockResolvedValue(READY)
    await opened()
    await waitFor(() => expect(ticked()).toHaveLength(2))
    expect(box(10, LEVEL)).toBeChecked()
    expect(box(11, LEVEL)).toBeChecked()
    expect(api.getProgress).toHaveBeenCalledTimes(1)
    expect(api.getProgress.mock.calls[0][0]).toBe('7')
    // Showing them saves nothing.
    expect(api.updateProgress).not.toHaveBeenCalled()
  })

  it('ticks a box at a click, at once, and saves that one tick on the server', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()

    fireEvent.click(box(10, LEVEL))
    expect(box(10, LEVEL)).toBeChecked()
    // The same line on the next shelf has its own box.
    expect(box(11, LEVEL)).not.toBeChecked()
    await waitFor(() => expect(saved()).toEqual([keyOf('shelf-1', LEVEL)]))
    expect(api.updateProgress.mock.calls).toEqual([['7', { add: [keyOf('shelf-1', LEVEL)], remove: [] }]])

    fireEvent.click(box(11, LEVEL))
    await waitFor(() => expect(saved()).toEqual([keyOf('shelf-1', LEVEL), keyOf('shelf-2', LEVEL)]))
    fireEvent.click(box(10, LEVEL))
    expect(box(10, LEVEL)).not.toBeChecked()
    await waitFor(() => expect(saved()).toEqual([keyOf('shelf-2', LEVEL)]))
    // Only the box that changed is sent each time, never the whole list.
    expect(api.updateProgress.mock.calls.slice(1).map(([, change]) => change)).toEqual([
      { add: [keyOf('shelf-2', LEVEL)], remove: [] },
      { add: [], remove: [keyOf('shelf-1', LEVEL)] },
    ])
    expect(box(11, LEVEL)).toBeChecked()
  })

  it('shows the ticks again when the page is opened again: they are the user\'s, not the browser\'s', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    fireEvent.click(box(10, LEVEL))
    fireEvent.click(boxes(1)[0])
    const first = boxes(1)[0].closest('li').textContent
    await waitFor(() => expect(saved()).toHaveLength(2))
    cleanup()
    // Nothing of them is kept in this browser.
    expect(localStorage).toHaveLength(0)

    await opened()
    await waitFor(() => expect(ticked()).toHaveLength(2))
    expect(ticked().map((each) => each.closest('li').textContent)).toEqual([first, LEVEL])
  })

  it('keeps a tick made on another device since the page opened', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    await waitFor(() => expect(api.getProgress).toHaveBeenCalledTimes(1))
    // The same user ticks a box on a phone.
    progress.set('7', [keyOf('shelf-2', LEVEL)])
    fireEvent.click(box(10, LEVEL))
    await waitFor(() => expect(saved()).toEqual([keyOf('shelf-2', LEVEL), keyOf('shelf-1', LEVEL)]))
    // The answer to the save brings the phone's tick here too.
    await waitFor(() => expect(box(11, LEVEL)).toBeChecked())
    expect(box(10, LEVEL)).toBeChecked()
  })

  it('marks a step done and counts it when its last box is ticked, and takes both back when one is unticked', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    const all = boxes(10)
    for (const each of all.slice(0, -1)) fireEvent.click(each)
    expect(within(stepItem(10)).queryByText('Done')).toBeNull()
    expect(count()).toBe('0 of 16 steps done')

    fireEvent.click(boxes(10).at(-1))
    expect(within(stepItem(10)).getByText('Done')).toBeInTheDocument()
    expect(count()).toBe('1 of 16 steps done')
    // All six are saved, each in a request of its own, in the order ticked.
    await waitFor(() => expect(saved()).toHaveLength(6))
    expect(api.updateProgress).toHaveBeenCalledTimes(6)
    expect(within(stepItem(10)).getByText('Done')).toBeInTheDocument()

    fireEvent.click(boxes(10)[0])
    expect(within(stepItem(10)).queryByText('Done')).toBeNull()
    expect(count()).toBe('0 of 16 steps done')
    await waitFor(() => expect(saved()).toHaveLength(5))
  })

  it('unticks every box of the design at a press of the button, on the server too', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    expect(screen.queryByRole('button', { name: 'Untick every box' })).toBeNull()
    fireEvent.click(box(10, LEVEL))
    fireEvent.click(boxes(1)[0])
    expect(ticked()).toHaveLength(2)
    await waitFor(() => expect(saved()).toHaveLength(2))

    fireEvent.click(screen.getByRole('button', { name: 'Untick every box' }))
    expect(ticked()).toEqual([])
    expect(screen.queryByRole('button', { name: 'Untick every box' })).toBeNull()
    await waitFor(() => expect(saved()).toEqual([]))
    expect(api.updateProgress.mock.calls.at(-1)).toEqual(['7', { ticks: [] }])
    expect(ticked()).toEqual([])
  })

  it('keeps the ticks of each design apart: another design opens with its own', async () => {
    api.getDesign.mockImplementation(async (id) => (String(id) === '8' ? OTHER : READY))
    // A box of the other design is ticked from an earlier visit.
    await opened('8')
    const line = boxes(1)[0].closest('li').textContent
    fireEvent.click(boxes(1)[0])
    await waitFor(() => expect(saved('8')).toHaveLength(1))
    const kept = saved('8')
    cleanup()

    await opened('7')
    expect(ticked()).toEqual([])
    fireEvent.click(box(10, LEVEL))
    await waitFor(() => expect(saved()).toEqual([keyOf('shelf-1', LEVEL)]))

    // Then the address changes to the other design, on the same page.
    fireEvent.click(screen.getByRole('link', { name: 'The other design' }))
    expect(await screen.findByText('Bedroom closet · Closet')).toBeInTheDocument()
    await waitFor(() => expect(stepHeadings()).toHaveLength(9))
    await waitFor(() => expect(ticked().map((each) => each.closest('li').textContent)).toEqual([line]))
    expect(count()).toBe('0 of 9 steps done')
    // A tick there is kept with that design, and the first design's are as they were.
    fireEvent.click(boxes(2)[0])
    await waitFor(() => expect(saved('8')).toHaveLength(2))
    expect(saved('8')[0]).toBe(kept[0])
    expect(saved()).toEqual([keyOf('shelf-1', LEVEL)])
  })

  it('shows no tick, and takes none, on the steps of the design before while another one loads', async () => {
    // This page is not made again for another design, as it is in the app: the steps of
    // the first design stay until the second has loaded.
    let arrive
    api.getDesign.mockImplementation((id) => (String(id) === '8' ? new Promise((resolve) => { arrive = resolve }) : Promise.resolve(READY)))
    // The second design has a tick whose key is also the key of a box of the first.
    progress.set('8', [keyOf('shelf-2', LEVEL)])
    await opened('7')
    fireEvent.click(box(10, LEVEL))
    await waitFor(() => expect(saved()).toEqual([keyOf('shelf-1', LEVEL)]))
    fireEvent.click(screen.getByRole('link', { name: 'The other design' }))
    await waitFor(() => expect(api.getDesign.mock.calls.at(-1)[0]).toBe('8'))
    // Its ticks have loaded, and its steps have not: the steps on the page are the first design's.
    await waitFor(() => expect(api.getProgress.mock.calls.at(-1)[0]).toBe('8'))
    await act(async () => {})
    expect(stepHeadings()).toHaveLength(16)
    expect(ticked()).toEqual([])
    // A click on a box of the first design now is sent for neither design.
    const sent = api.updateProgress.mock.calls.length
    fireEvent.click(box(11, LEVEL))
    expect(ticked()).toEqual([])

    await act(async () => arrive(OTHER))
    await waitFor(() => expect(stepHeadings()).toHaveLength(9))
    expect(ticked()).toEqual([])
    expect(api.updateProgress).toHaveBeenCalledTimes(sent)
    expect(saved('8')).toEqual([keyOf('shelf-2', LEVEL)])
    expect(saved()).toEqual([keyOf('shelf-1', LEVEL)])
  })

  it('shows the ticks of the design in the app, where the page is made again for each design', async () => {
    progress.set('7', [keyOf('shelf-1', LEVEL)])
    api.getDesign.mockImplementation(async (id) => (String(id) === '8' ? OTHER : READY))
    openApp('/designs/7/instructions')
    expect(await screen.findByText('Hall closet · Closet')).toBeInTheDocument()
    await waitFor(() => expect(box(10, LEVEL)).toBeChecked())

    fireEvent.click(screen.getByRole('link', { name: 'The other design' }))
    expect(await screen.findByText('Bedroom closet · Closet')).toBeInTheDocument()
    expect(ticked()).toEqual([])
    fireEvent.click(boxes(1)[0])
    await waitFor(() => expect(saved('8')).toHaveLength(1))
    expect(saved()).toEqual([keyOf('shelf-1', LEVEL)])
  })

  it('waits at Logout for a tick still on its way: the session ends only once the server has answered it', async () => {
    api.getDesign.mockResolvedValue(READY)
    // The server holds the save of the tick until it is let go.
    let letGo
    const held = new Promise((resolve) => { letGo = resolve })
    const serve = api.updateProgress.getMockImplementation()
    api.updateProgress.mockImplementation(async (...sent) => {
      await held
      return serve(...sent)
    })
    // What the server holds when the session is ended.
    let atLogout = null
    api.logout.mockReset()
    api.logout.mockImplementation(async () => { atLogout = [...saved()] })
    openApp('/designs/7/instructions')
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    const menu = within(screen.getByRole('navigation'))
    try {
      fireEvent.click(box(10, LEVEL))
      await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
      fireEvent.click(menu.getByRole('button', { name: 'Logout' }))
      expect(await menu.findByRole('button', { name: 'Logging out…' })).toBeDisabled()
      await act(async () => {})
      expect(api.logout).not.toHaveBeenCalled()
      expect(saved()).toEqual([])
    } finally {
      // Also when a step above fails, so the held save can't keep design 7 waiting in the next test.
      await act(async () => letGo())
    }

    await waitFor(() => expect(api.logout).toHaveBeenCalledTimes(1))
    expect(atLogout).toEqual([keyOf('shelf-1', LEVEL)])
    api.logout.mockReset()
  })

  it('logs out without waiting when no tick is on its way, and when the last one could not be saved', async () => {
    api.getDesign.mockResolvedValue(READY)
    api.logout.mockReset()
    openApp('/designs/7/instructions')
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    api.updateProgress.mockRejectedValueOnce(new Error('offline'))
    fireEvent.click(box(10, LEVEL))
    expect(await screen.findByRole('alert')).toHaveTextContent(SAVE_FAILED)

    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: 'Logout' }))
    await waitFor(() => expect(api.logout).toHaveBeenCalledTimes(1))
    // Nothing more was sent for the tick that failed.
    expect(api.updateProgress).toHaveBeenCalledTimes(1)
    api.logout.mockReset()
  })

  it('does not tick a box whose line has changed since it was ticked, one of a board that is gone, or one of a board that has moved', async () => {
    const stale = [
      // The words of the line were other words.
      keyOf('shelf-1', 'Set it flat, with its top 35 in from the floor and its back edge against the back wall.'),
      // No board has this id now.
      `shelf-99@0,1,2,3,4,5|${LEVEL}`,
      // Shelf 3 was 2 in lower when this was ticked: the same id, the same words, another place.
      keyOf('shelf-3', LEVEL).replace(/@(\d+),(\d+),(\d+),(\d+),/, (all, x0, x1, y0, y1) => `@${x0},${x1},${y0 - 64},${y1 - 64},`),
      // A key with no place in it.
      `shelf-4|${LEVEL}`,
    ]
    expect(stale[2]).not.toBe(keyOf('shelf-3', LEVEL))
    progress.set('7', [...stale, keyOf('shelf-2', LEVEL)])
    api.getDesign.mockResolvedValue(READY)
    await opened()
    await waitFor(() => expect(ticked()).toHaveLength(1))
    expect(ticked().map((each) => each.closest('ol > li').querySelector('h3').textContent)).toEqual(['Step 11: Shelf 2'])
    // A tick sends only its own key: nothing the user did not untick is taken off the server.
    fireEvent.click(box(10, LEVEL))
    await waitFor(() => expect(saved()).toEqual([...stale, keyOf('shelf-2', LEVEL), keyOf('shelf-1', LEVEL)]))
    expect(api.updateProgress.mock.calls).toEqual([['7', { add: [keyOf('shelf-1', LEVEL)], remove: [] }]])
  })

  it('offers nothing to untick when the only ticks kept are for boxes that are gone', async () => {
    progress.set('7', [`shelf-99@0,1,2,3,4,5|${LEVEL}`, `shelf-4|${LEVEL}`])
    api.getDesign.mockResolvedValue(READY)
    await opened()
    await waitFor(() => expect(api.getProgress).toHaveBeenCalledTimes(1))
    await act(async () => {})
    expect(ticked()).toEqual([])
    expect(count()).toBe('0 of 16 steps done')
    expect(screen.queryByRole('button', { name: 'Untick every box' })).toBeNull()
  })

  it('keeps a tick by where its board is: the keys of the page match the places of the plan', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    for (const step of given.at(-1).steps) {
      const { box: place } = BALANCED.result.nodes.find((node) => node.id === step.id)
      expect(step.place, step.title).toBe([place.x0, place.x1, place.y0, place.y1, place.z0, place.z1].join(','))
    }
    // No two steps share an id and a place.
    const marks = given.at(-1).steps.map((step) => `${step.id}@${step.place}`)
    expect(new Set(marks).size).toBe(16)
  })

  it('unticks the box again, and says so, when the tick cannot be saved', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    expect(screen.queryByRole('alert')).toBeNull()
    api.updateProgress.mockRejectedValueOnce(new Error('offline'))
    fireEvent.click(box(10, LEVEL))
    expect(box(10, LEVEL)).toBeChecked()
    expect(await screen.findByRole('alert')).toHaveTextContent(SAVE_FAILED)
    // The box shows what is saved: nothing.
    expect(box(10, LEVEL)).not.toBeChecked()
    expect(saved()).toEqual([])

    // The next tick is saved, and the message goes.
    fireEvent.click(box(10, LEVEL))
    expect(screen.queryByRole('alert')).toBeNull()
    await waitFor(() => expect(saved()).toEqual([keyOf('shelf-1', LEVEL)]))
    expect(box(10, LEVEL)).toBeChecked()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says it over what scrolls, so it is in view at any step: not in the sheet, and not in the bar of buttons', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    api.updateProgress.mockRejectedValueOnce(new Error('offline'))
    fireEvent.click(box(10, LEVEL))
    const alert = await screen.findByRole('alert')
    const scrolls = document.querySelector('article').parentElement
    expect(scrolls.className).toMatch(/\boverflow-y-auto\b/)
    expect(scrolls).not.toContainElement(alert)
    // Under the 3D view and above the words, in the column of the page, at its own height.
    expect(alert.parentElement).toBe(scrolls.parentElement)
    expect(screen.getByRole('region', { name: '3D view' }).compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(alert.compareDocumentPosition(scrolls) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(alert.className).toMatch(/\bshrink-0\b/)
    // Not for paper, and the only thing on the page that speaks up by itself.
    expect(alert.className).toMatch(/print:hidden/)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByRole('group', { name: 'Steps' }).querySelector('[role="alert"]')).toBeNull()
  })

  it('shows the steps all the same, and says so, when the ticks cannot be loaded', async () => {
    progress.set('7', [keyOf('shelf-2', LEVEL)])
    api.getProgress.mockRejectedValueOnce(new Error('offline'))
    api.getDesign.mockResolvedValue(READY)
    await opened()
    expect(await screen.findByRole('alert')).toHaveTextContent(LOAD_FAILED)
    expect(stepHeadings()).toHaveLength(16)
    expect(ticked()).toEqual([])
    // A tick still works, and its answer brings the ticks that could not be loaded.
    fireEvent.click(box(10, LEVEL))
    await waitFor(() => expect(box(11, LEVEL)).toBeChecked())
    expect(box(10, LEVEL)).toBeChecked()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('changes nothing else at a tick: the same step, the same address, and nothing more asked of the engine', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(2))
    const sheet = given.at(-1)

    fireEvent.click(box(10, LEVEL))
    await waitFor(() => expect(saved()).toHaveLength(1))
    expect(screen.getByText('Step 2 of 16')).toBeInTheDocument()
    expect(scenes.at(-1).at).toBe(2)
    expect(stepItem(2)).toHaveAttribute('aria-current', 'step')
    expect(given.at(-1)).toEqual(sheet)
    expect(api.getDesign).toHaveBeenCalledTimes(1)
    expect(api.getProgress).toHaveBeenCalledTimes(1)
    expect(assemblyPlan).toHaveBeenCalledTimes(1)
    // The design itself is not saved: a tick is no change to it.
    expect(api.updateDesign).not.toHaveBeenCalled()
    // The ticks are not in the sheet: it is the same object for paper, ticked or not.
    expect(JSON.stringify(sheet)).not.toContain('shelf-1@0')
  })

  it('keeps its ticks while the reader moves through the steps', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    fireEvent.click(boxes(1)[0])
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(2))
    expect(boxes(1)[0]).toBeChecked()
    expect(ticked()).toHaveLength(1)
    await waitFor(() => expect(saved()).toHaveLength(1))
    // Moving asks the server for nothing more.
    expect(api.getProgress).toHaveBeenCalledTimes(1)
  })

  it('ticks and saves at an address that writes the design with a zero in front', async () => {
    progress.set('7', [keyOf('shelf-2', LEVEL)])
    api.getDesign.mockResolvedValue(READY)
    await opened('07')
    await waitFor(() => expect(box(11, LEVEL)).toBeChecked())
    fireEvent.click(box(10, LEVEL))
    expect(box(10, LEVEL)).toBeChecked()
    await waitFor(() => expect(saved()).toEqual([keyOf('shelf-2', LEVEL), keyOf('shelf-1', LEVEL)]))
  })

  it('keeps nothing of the ticks in the browser', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    fireEvent.click(box(10, LEVEL))
    fireEvent.click(box(11, LEVEL))
    await waitFor(() => expect(saved()).toHaveLength(2))
    fireEvent.click(screen.getByRole('button', { name: 'Untick every box' }))
    await waitFor(() => expect(saved()).toEqual([]))
    expect(localStorage).toHaveLength(0)
  })

  it('has no box and no count for a design that is not ready, or one with no parts', async () => {
    api.getDesign.mockResolvedValue(UNMEASURED)
    openPage()
    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(screen.queryAllByRole('checkbox')).toEqual([])
    expect(screen.queryByRole('status')).toBeNull()

    cleanup()
    api.getDesign.mockResolvedValue({ ...READY, parts: [] })
    openPage()
    expect(await screen.findByText('Nothing to build yet.')).toBeInTheDocument()
    expect(screen.queryAllByRole('checkbox')).toEqual([])
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('gives every step of the design one box or more, each with its own name on the step', async () => {
    api.getDesign.mockResolvedValue(READY)
    await opened()
    for (let n = 1; n <= 16; n += 1) {
      const names = boxes(n).map((each) => each.closest('li').textContent)
      expect(names.length, `step ${n}`).toBeGreaterThan(0)
      expect(new Set(names).size, `step ${n}`).toBe(names.length)
    }
    // 4 panels with 4 boxes, 3 rails with 6, the toe kick with 4, 4 shelves with 6, the top shelf with 4 and 3 rods with 6.
    // A rail is drilled differently at its two ends, so each end has a box of its own.
    expect(screen.getAllByRole('checkbox')).toHaveLength(16 + 18 + 4 + 24 + 4 + 18)
  })

  it('gives a board that hangs under a shelf boxes that agree: hold it up under the shelf, then screw it', async () => {
    // The top drawer split: the divider between the halves goes up after the shelf over the stack.
    api.getDesign.mockResolvedValue({ ...READY, parts: golden('Balanced with the top drawer split').design.parts })
    await opened()
    expect(stepHeadings().slice(9, 11)).toEqual(['Step 10: Shelf 1', 'Step 11: Divider 1'])
    expect(boxes(11).map((each) => each.closest('li').textContent)).toEqual([
      'Before it goes up, drill 3 pocket holes in its left face at its top end, 1 in, 6 5/8 in and 12 1/4 in from its back edge, for the screws into Shelf 1.',
      'Hold it up under Shelf 1, 10 9/16 in high, with its top against the underside of the shelf, its back edge against the back wall and its left face 39 1/8 in from the left wall.',
      'Check that it stands straight up.',
      'Drive 3 screws through the pocket holes at its top end into Shelf 1.',
    ])
    // No box tells the builder to stand it up on nothing, and no note says to wait.
    expect(within(stepItem(11)).queryByText(/Stand it up|do not put it up yet|Nothing in these steps holds/)).not.toBeInTheDocument()
    expect(within(stepItem(11)).getByText('It hangs under Shelf 1.')).toBeInTheDocument()
    // The step of the shelf drives the screws at its own two ends only.
    expect(boxes(10).map((each) => each.closest('li').textContent).filter((line) => line.startsWith('Drive'))).toEqual([
      'Drive 3 screws through the pocket holes at its left end into Panel 1.',
      'Drive 3 screws through the pocket holes at its right end into Panel 2.',
    ])
  })

  it('does not tell the builder to keep a shelf up while its screws go in when it has no screw', async () => {
    const KEEP = 'Keep it at that height while its screws go in: clamp it to the boards its ends meet, or rest it on two scraps cut to the same length, one under each end.'
    // The lowest tower shelf 1/2 in deep: its ends are too short for a pocket hole.
    api.getDesign.mockResolvedValue({ ...READY, parts: golden('Balanced with the lowest tower shelf 1/2 in deep').design.parts })
    await opened()
    expect(stepHeadings().slice(9, 11)).toEqual(['Step 10: Shelf 1', 'Step 11: Shelf 2'])
    const lines = (n) => boxes(n).map((each) => each.closest('li').textContent)
    expect(lines(10)).not.toContain(KEEP)
    expect(lines(10).filter((line) => line.startsWith('Drive') || line.startsWith('Before'))).toEqual([])
    expect(lines(10)).toContain('Check that it is level.')
    expect(within(stepItem(10)).getByText(/too small for a pocket hole, so none is drilled there and no screw joins the two/)).toBeInTheDocument()
    // The shelf over it has its screws, and the line.
    expect(lines(11)).toContain(KEEP)
  })

  it('drills and screws a toe kick only at the end that is wholly on the face of a panel, and says so on its step', async () => {
    // Panel 1 made 11 3/4 in deep. The toe kick is 11 5/8 to 12 3/8 in out from the back
    // wall, so 1/8 in of its left end is on the face of that panel.
    api.getDesign.mockResolvedValue({ ...READY, parts: READY.parts.map((part) => (part.id === 'panel-1' ? { ...part, d: 376 } : part)) })
    await opened()
    expect(stepHeadings()[8]).toBe('Step 9: Toe kick 1')
    expect(boxes(9).map((each) => each.closest('li').textContent)).toEqual([
      'Before it goes up, drill 2 pocket holes in its back face at its right end, 1 in and 2 1/2 in from its bottom edge, for the screws into Panel 2.',
      'Stand it on its long edge on the floor, with its back face 11 5/8 in from the back wall.',
      'Drive 2 screws through the pocket holes at its right end into Panel 2.',
    ])
    // The step still says where its left end is, and its note says that no screw is there.
    expect(linesOfStep(9)).toContain('Its left end meets the face of Panel 1.')
    expect(linesOfStep(9).at(-1)).toBe('Note: The place where this board meets another board is too small for a pocket hole, so none is drilled there and no screw joins the two. How to fix it there is not in these steps yet.')
    expect(linesOfStep(9).filter((line) => line.includes('into Panel 1'))).toEqual([])
    const about = Object.fromEntries(within(stepItem(9)).getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling.textContent]))
    expect(about['Held by']).toBe('the floor and Panel 2 (at its right end)')
    expect(about['Have ready']).toBe('2 pocket-hole screws')
  })

  it('says on the step of a board when its screws come out on a line between two boards, or beside the board at its end', async () => {
    const hanging = golden('Hanging at 72 x 96 x 24 in').design.parts
    const noteOf = (n) => linesOfStep(n).filter((line) => line.startsWith('Note: ') && !line.includes('stud'))
    const SEAM = 'Note: Two or more boards lie on the top of this board. The screws from the pocket holes at its top come out of the middle of its top, on the line where those boards meet. How to fix them there is not in these steps yet.'
    const ON_SEAM = 'Note: This board stands on the line where two or more boards meet. The screws from the pocket holes at its bottom come out of the middle of its bottom end, on that line. How to fix them there is not in these steps yet.'
    const PART_END = 'Note: The board at an end of this board does not reach across the whole of that end. The screws from the pocket holes there come out of the middle of the end, and may miss that board or come out at its edge. How to fix them there is not in these steps yet.'

    // The top shelf of Hanging in two halves that meet over the middle panel, the right
    // half less deep, and a divider standing on the line between them.
    const halves = hanging.flatMap((part) => (part.id === 'shelf-1'
      ? [{ ...part, x1: 1152 }, { ...part, id: 'shelf-2', x0: 1152, d: 424 }, { id: 'divider-1', type: 'divider', x: 1140, y0: 2688, h: 384, z: 0, d: 432 }]
      : [part]))
    api.getDesign.mockResolvedValue({ ...READY, parts: halves })
    await opened()
    expect([stepHeadings()[1], stepHeadings()[7]]).toEqual(['Step 2: Panel 1', 'Step 8: Divider 1'])
    expect(noteOf(2)).toEqual([SEAM])
    expect(noteOf(8)).toEqual([ON_SEAM])
    expect(linesOfStep(8)).toContain('It stands on Shelf 1 and Shelf 2.')
    // No other step has either note.
    for (const n of [1, 3, 4, 5, 6, 7, 9, 10, 11]) expect(noteOf(n), `step ${n}`).toEqual([])
    cleanup()

    // The top shelf of Hanging starting 1/4 in before the far face of the middle panel.
    api.getDesign.mockResolvedValue({ ...READY, parts: hanging.map((part) => (part.id === 'shelf-1' ? { ...part, x0: 1156 } : part)) })
    await opened()
    expect(stepHeadings()[1]).toBe('Step 2: Panel 1')
    expect(linesOfStep(2)).toContain('Before it goes up, drill 3 pocket holes in its left face at its top end, 1 in, 7 in and 13 in from its back edge, for the screws into Shelf 1.')
    expect(linesOfStep(2).at(-1)).toBe(PART_END)
    expect(linesOfStep(3).filter((line) => line.startsWith('Note: '))).toEqual([])
  })

  it('moves apart the holes of a divider on a shelf and of the divider under it, in the words of both steps', async () => {
    // The top drawer split, with a second divider standing on Shelf 1 over the first.
    const parts = [...golden('Balanced with the top drawer split').design.parts, { id: 'divider-2', type: 'divider', x: 1252, y0: 1152, h: 360, z: 0, d: 424 }]
    api.getDesign.mockResolvedValue({ ...READY, parts })
    await opened()
    expect(stepHeadings().slice(10, 12)).toEqual(['Step 11: Divider 1', 'Step 12: Divider 2'])
    const drilled = (n) => boxes(n).map((each) => each.closest('li').textContent).filter((line) => line.includes('for the screws into Shelf 1'))
    expect(drilled(11)).toEqual(['Before it goes up, drill 3 pocket holes in its left face at its top end, 3/4 in, 6 3/8 in and 12 in from its back edge, for the screws into Shelf 1.'])
    expect(drilled(12)).toEqual(['Before it goes up, drill 3 pocket holes in its left face at its bottom end, 1 1/4 in, 6 7/8 in and 12 1/2 in from its back edge, for the screws into Shelf 1.'])
    expect(screen.queryByText(/could meet inside/)).not.toBeInTheDocument()
  })
})

describe('more about each step', () => {
  const stepItem = (n) => screen.getByRole('heading', { level: 3, name: new RegExp(`^Step ${n}:`) }).closest('ol > li')
  const about = (n) => Object.fromEntries(within(stepItem(n)).getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling.textContent]))

  it('says under the heading of a step what the piece is, what holds it, the tools and what to have ready', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })

    expect(about(10)).toEqual({
      'This piece': 'Shelf 1, a shelf',
      'Held by': 'Panel 1 (at its left end) and Panel 2 (at its right end)',
      Tools: 'a tape measure, a drill, a level and a pocket-hole jig',
      'Have ready': '6 pocket-hole screws',
    })
    expect(about(1)).toEqual({
      'This piece': 'Panel 3, an upright panel',
      'Held by': 'the floor',
      Later: 'The pocket holes drilled in it now are for Shelf 5, which goes up at a later step.',
      Tools: 'a tape measure, a drill, a level and a pocket-hole jig',
    })
    expect(about(16)).toMatchObject({ 'This piece': 'Rod 1, a hanging rod', 'Have ready': '2 rod sockets and their screws' })
  })

  it('has it on every step, and changes no line of the steps', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    for (let n = 1; n <= 16; n += 1) expect(Object.keys(about(n)).slice(0, 1), `step ${n}`).toEqual(['This piece'])
    expect(linesOfStep(10).slice(0, 3)).toEqual([
      'Step 10: Shelf 1',
      '17 1/2 in long, 14 in wide, 3/4 in thick',
      'Before it goes up, drill 3 pocket holes in its underside at each end, 1 in, 7 in and 13 in from its back edge, for the screws into Panel 1 and Panel 2.',
    ])
  })

  it('tells the sheet which lines only say more, so they get no box: the screw of the pocket holes', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    const steps = given.at(-1).steps
    expect(steps[9].info).toEqual(['Use this screw in the pocket holes: 1 1/4 in coarse-thread washer-head pocket-hole screw.'])
    expect(steps[0].info).toEqual([])
    // Every such line is a line of its own step.
    for (const step of steps) for (const line of step.info) expect([...step.studs, ...step.fix]).toContain(line)
  })

  it('names the wall screw lines that only say more, for a rail with found studs', async () => {
    const studs = golden('Hanging with studs marked')
    api.getDesign.mockResolvedValue({ ...READY, parts: studs.design.parts, zone: { ...studs.design.zone, ...ROOM } })
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    const rail = given.at(-1).steps.find((step) => step.id === 'rail-1')
    expect(rail.info).toEqual(['Put 1 screw into each stud.', 'Use this screw: #10 x 2 1/2 in washer-head wood screw.', 'Use this screw in the pocket holes: 1 1/4 in coarse-thread washer-head pocket-hole screw.'])
    expect(rail.about.at(-1)).toEqual({ name: 'Have ready', text: '4 pocket-hole screws and 2 wall screws' })
    // The line that says where to screw has a box. The two that say more have none.
    const item = stepItem(rail.n)
    expect(within(item).getByRole('checkbox', { name: 'Screw it into the studs at 8 in and 24 in from the left wall.' })).toBeInTheDocument()
    expect(within(item).queryByRole('checkbox', { name: /^Put 1 screw|^Use this screw/ })).toBeNull()
  })
})

describe('the boards the piece is joined to, in the 3D view', () => {
  it('gives the view none at the step of a panel, and the two panels at the step of the rail between them', async () => {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    expect(scenes.at(-1).joined).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(2))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(3))
    expect(scenes.at(-1).joined).toEqual(['panel-1', 'panel-3'])
  })

  it('gives the view the same boards the words of the step say hold the piece', async () => {
    api.getDesign.mockResolvedValue(READY)
    render(
      <MemoryRouter initialEntries={['/designs/7/instructions?step=8']}>
        <ThemeProvider theme={theme}>
          <Routes>
            <Route path="/designs/:id/instructions" element={<Instructions />} />
          </Routes>
        </ThemeProvider>
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    expect(scenes.at(-1).at).toBe(8)
    expect(scenes.at(-1).joined).toEqual(['panel-1', 'panel-2', 'panel-3', 'panel-4', 'rail-1', 'rail-2', 'rail-3'])
    expect(given.at(-1).steps[7].about[1]).toEqual({ name: 'Held by', text: 'the tops of Panel 1, Panel 2, Panel 3, Panel 4, Rail 1, Rail 2 and Rail 3' })
  })
})

describe('the piece drawings', () => {
  const stepItem = (n) => screen.getByRole('heading', { level: 3, name: new RegExp(`^Step ${n}:`) }).closest('ol > li')
  const drawingsOf = (n) => within(stepItem(n)).queryAllByRole('img').map((img) => img.getAttribute('aria-label'))
  const show = () => screen.getByRole('button', { name: 'Show the piece drawings' })
  const hide = () => screen.getByRole('button', { name: 'Hide the piece drawings' })
  const KEPT = 'diwh-instructions-drawings'

  async function opened() {
    api.getDesign.mockResolvedValue(READY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
  }

  it('are hidden when the page opens, with a button to show them', async () => {
    await opened()
    expect(screen.queryAllByRole('img')).toEqual([])
    expect(show()).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hide the piece drawings' })).toBeNull()
    // The steps are given their drawings all the same: the sheet is what hides them.
    expect(given.at(-1).steps.map((step) => step.views.length)).toEqual([1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 2, 2, 2])
  })

  it('are shown on every step that has one at a press of the button, and hidden at the next', async () => {
    await opened()
    fireEvent.click(show())
    expect(drawingsOf(1)).toEqual(['Panel 3, seen at its right face: 3 pocket holes at its top end, 1 in, 7 in and 13 in from its back edge.'])
    expect(drawingsOf(10)).toEqual(['Shelf 1, seen at its underside: 3 pocket holes at its left end, 1 in, 7 in and 13 in from its back edge; 3 pocket holes at its right end, 1 in, 7 in and 13 in from its back edge.'])
    // The top shelf is screwed through holes drilled before: nothing is drilled in it.
    expect(drawingsOf(8)).toEqual([])
    // A rod has one for each panel a socket goes on, the closed one first.
    expect(drawingsOf(16)).toEqual([
      'Panel 3, seen at its right face: the middle of the closed rod socket, 80 1/2 in from the floor and 11 in from the back wall.',
      'Panel 1, seen at its left face: the middle of the open rod socket, 80 1/2 in from the floor and 11 in from the back wall.',
    ])
    expect(screen.getAllByRole('img')).toHaveLength(12 + 6)

    fireEvent.click(hide())
    expect(screen.queryAllByRole('img')).toEqual([])
    expect(show()).toBeInTheDocument()
  })

  it('say the same holes as the words of the step', async () => {
    await opened()
    fireEvent.click(show())
    // "drill 3 pocket holes in its underside at each end, 1 in, 7 in and 13 in from its back edge"
    expect(linesOfStep(10)).toContain('Before it goes up, drill 3 pocket holes in its underside at each end, 1 in, 7 in and 13 in from its back edge, for the screws into Panel 1 and Panel 2.')
    const drawing = within(stepItem(10)).getByRole('img')
    expect([...drawing.querySelectorAll('text')].map((text) => text.textContent).filter((text) => / in$/.test(text)).toSorted()).toEqual(['1 in', '1 in', '13 in', '13 in', '7 in', '7 in'])
    expect(within(stepItem(10)).getByText('The 3 pocket holes at its left end are for the screws into Panel 1.')).toBeInTheDocument()
    expect(within(stepItem(10)).getByText('The 3 pocket holes at its right end are for the screws into Panel 2.')).toBeInTheDocument()
  })

  it('change no box and no line of a step: they are between what is said about it and its boxes', async () => {
    await opened()
    const boxes = () => within(stepItem(10)).getAllByRole('checkbox').map((each) => each.closest('li').textContent)
    const was = boxes()
    fireEvent.click(show())
    expect(boxes()).toEqual(was)
    const drawing = within(stepItem(10)).getByRole('img')
    const about = stepItem(10).querySelector('dl')
    expect(about.compareDocumentPosition(drawing) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    for (const box of within(stepItem(10)).getAllByRole('checkbox')) expect(drawing.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('are remembered in this browser: shown again when the page is opened again, for any design', async () => {
    await opened()
    expect(localStorage.getItem(KEPT)).toBeNull()
    fireEvent.click(show())
    expect(localStorage.getItem(KEPT)).toBe('on')
    cleanup()

    api.getDesign.mockResolvedValue(OTHER)
    openPage('8')
    await screen.findByRole('heading', { level: 1, name: 'Instructions' })
    expect(screen.getAllByRole('img').length).toBeGreaterThan(0)
    fireEvent.click(hide())
    expect(localStorage.getItem(KEPT)).toBe('off')
    cleanup()

    await opened()
    expect(screen.queryAllByRole('img')).toEqual([])
  })

  it('stay as they are set while the reader moves through the steps and ticks boxes', async () => {
    await opened()
    fireEvent.click(show())
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(scenes.at(-1).at).toBe(2))
    fireEvent.click(within(stepItem(10)).getAllByRole('checkbox')[0])
    expect(screen.getAllByRole('img')).toHaveLength(18)
    expect(hide()).toBeInTheDocument()
    // Showing them asks the server and the engine for nothing more.
    expect(api.getDesign).toHaveBeenCalledTimes(1)
    expect(assemblyPlan).toHaveBeenCalledTimes(1)
  })

  it('still show and hide where the browser keeps nothing', async () => {
    const blocked = () => { throw new Error('blocked') }
    const spies = [vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked), vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)]
    try {
      await opened()
      fireEvent.click(show())
      expect(screen.getAllByRole('img')).toHaveLength(18)
      fireEvent.click(hide())
      expect(screen.queryAllByRole('img')).toEqual([])
    } finally {
      for (const spy of spies) spy.mockRestore()
    }
  })

  it('have no button for a design that is not ready, one with no parts, or one with nothing to drill', async () => {
    api.getDesign.mockResolvedValue(UNMEASURED)
    openPage()
    expect(await screen.findByText('The instructions for Hall closet are not ready yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /piece drawings/ })).toBeNull()

    cleanup()
    api.getDesign.mockResolvedValue({ ...READY, parts: [] })
    openPage()
    expect(await screen.findByText('Nothing to build yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /piece drawings/ })).toBeNull()

    // One rod from wall to wall: no hole and no socket.
    cleanup()
    localStorage.setItem(KEPT, 'on')
    api.getDesign.mockResolvedValue({ ...READY, parts: [{ id: 'rod-1', type: 'rod', x0: 0, x1: 2304, y: 2576, z: 352, contents: 'mixed' }] })
    openPage()
    await screen.findByRole('heading', { level: 3, name: /^Step 1: / })
    expect(screen.queryByRole('button', { name: /piece drawings/ })).toBeNull()
    expect(screen.queryAllByRole('img')).toEqual([])
  })

  it('prints no warning while they are drawn', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await opened()
      fireEvent.click(show())
      expect(screen.getAllByRole('img')).toHaveLength(18)
      expect(error).not.toHaveBeenCalled()
      expect(warn).not.toHaveBeenCalled()
    } finally {
      error.mockRestore()
      warn.mockRestore()
    }
  })
})