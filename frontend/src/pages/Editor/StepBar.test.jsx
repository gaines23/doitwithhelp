// The step bar of the editor: where the design is in the steps, and the buttons that move
// between them. Its last button opens the instructions, which are a page of their own.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import StepBar from './StepBar.jsx'
import App from '../../App.jsx'
import { AuthProvider } from '../../auth/AuthProvider.jsx'
import { theme } from '../../ui/theme.jsx'
import fixtures from '../../engine/fixtures/materials.json'

// The 3D canvases need WebGL, which jsdom doesn't have.
vi.mock('../../scene/Scene.jsx', () => ({ default: () => null }))
vi.mock('../../scene/StepScene.jsx', () => ({ default: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// The bar on the editor's address, with a stand-in for the instructions page. Returns what
// the bar calls to store a step.
function show(props) {
  const onStep = vi.fn()
  render(
    <MemoryRouter initialEntries={['/designs/7']}>
      <ThemeProvider theme={theme}>
        <Routes>
          <Route path="/designs/:id" element={<StepBar step="tools" blocked="" onStep={onStep} instructionsTo="/designs/7/instructions" {...props} />} />
          <Route path="/designs/:id/instructions" element={<p>The instructions</p>} />
        </Routes>
      </ThemeProvider>
    </MemoryRouter>,
  )
  return onStep
}
const bar = () => screen.getByRole('region', { name: 'Steps' })

describe('StepBar', () => {
  it('says where the design is in the steps, and what comes next', () => {
    show({ step: 'design' })
    expect(within(bar()).getByText('Step 1 of 3 · Design')).toBeInTheDocument()
    expect(within(bar()).getByRole('status')).toHaveTextContent('Next: tell us your tools and get your cut list and shopping list.')
  })

  it('moves a design from Design to Tools & Materials by storing the step', () => {
    const onStep = show({ step: 'design' })
    fireEvent.click(within(bar()).getByRole('button', { name: 'Continue to Tools & Materials' }))
    expect(onStep.mock.calls).toEqual([['tools']])
    expect(within(bar()).queryByRole('link')).toBeNull()
    // The first step has nothing to go back to.
    expect(within(bar()).queryByRole('button', { name: 'Back to Design' })).toBeNull()
  })

  it('keeps the button off, and says why, while the design is not ready for the next step', () => {
    const onStep = show({ step: 'design', blocked: 'Still to do: fix the problems in the design.' })
    expect(within(bar()).getByRole('button', { name: 'Continue to Tools & Materials' })).toBeDisabled()
    expect(within(bar()).getByRole('status')).toHaveTextContent('Still to do: fix the problems in the design.')
    expect(onStep).not.toHaveBeenCalled()
  })

  it('opens the instructions of the design from Tools & Materials, with a link that stores no step', () => {
    const onStep = show({ step: 'tools' })
    expect(within(bar()).getByText('Step 2 of 3 · Tools & Materials')).toBeInTheDocument()
    expect(within(bar()).getByRole('status')).toHaveTextContent('Next: follow the step-by-step 3D build.')
    const link = within(bar()).getByRole('link', { name: 'Continue to Instructions' })
    expect(link).toHaveAttribute('href', '/designs/7/instructions')
    // It is the one way on: there is no button of that name beside it.
    expect(within(bar()).queryByRole('button', { name: 'Continue to Instructions' })).toBeNull()

    fireEvent.click(link)
    expect(screen.getByText('The instructions')).toBeInTheDocument()
    expect(onStep).not.toHaveBeenCalled()
  })

  it('goes to the address it is given', () => {
    show({ step: 'tools', instructionsTo: '/designs/42/instructions' })
    expect(within(bar()).getByRole('link', { name: 'Continue to Instructions' })).toHaveAttribute('href', '/designs/42/instructions')
  })

  it('has no way into the instructions while the design is not ready: a button that is off, and the reason', () => {
    const onStep = show({ step: 'tools', blocked: 'Still to measure: the door opening.' })
    expect(within(bar()).queryByRole('link')).toBeNull()
    const button = within(bar()).getByRole('button', { name: 'Continue to Instructions' })
    expect(button).toBeDisabled()
    expect(within(bar()).getByRole('status')).toHaveTextContent('Still to measure: the door opening.')
    fireEvent.click(button)
    expect(onStep).not.toHaveBeenCalled()
    expect(screen.queryByText('The instructions')).toBeNull()
  })

  it('takes only the first click of a double-click on the button that goes on', () => {
    const onStep = show({ step: 'design' })
    const button = within(bar()).getByRole('button', { name: 'Continue to Tools & Materials' })
    // A browser numbers the clicks of a run in event.detail: 1, then 2.
    fireEvent.click(button, { detail: 1 })
    fireEvent.click(button, { detail: 2 })
    fireEvent.click(button, { detail: 3 })
    expect(onStep.mock.calls).toEqual([['tools']])
    // A slower second click is a click of its own, and so is the keyboard, which has no number.
    fireEvent.click(button, { detail: 1 })
    fireEvent.click(button, { detail: 0 })
    expect(onStep.mock.calls).toEqual([['tools'], ['tools'], ['tools']])
  })

  it('does not open the instructions at the second click of a double-click', () => {
    show({ step: 'tools' })
    const link = within(bar()).getByRole('link', { name: 'Continue to Instructions' })
    fireEvent.click(link, { detail: 2 })
    expect(screen.queryByText('The instructions')).toBeNull()
    expect(bar()).toBeInTheDocument()
    // A click of its own opens them.
    fireEvent.click(link, { detail: 1 })
    expect(screen.getByText('The instructions')).toBeInTheDocument()
  })

  it('opens the instructions from the keyboard, which gives a click no number', () => {
    show({ step: 'tools' })
    fireEvent.click(within(bar()).getByRole('link', { name: 'Continue to Instructions' }), { detail: 0 })
    expect(screen.getByText('The instructions')).toBeInTheDocument()
  })

  it('goes back to Design from Tools & Materials by storing the step', () => {
    const onStep = show({ step: 'tools' })
    fireEvent.click(within(bar()).getByRole('button', { name: 'Back to Design' }))
    expect(onStep.mock.calls).toEqual([['design']])
  })
})

// A phone may number the second tap of a quick double tap as 1, like a tap of its own. So
// the bar also goes by the clock: a click of the mouse or a tap just after the step changed
// is not counted.
describe('a tap just after the step changed', () => {
  // The clock, in milliseconds. A test moves it on.
  let clock
  beforeEach(() => {
    clock = 5000
    vi.spyOn(Date, 'now').mockImplementation(() => clock)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // The bar at a step, with a stand-in for the instructions page.
  const onStep = vi.fn()
  beforeEach(() => onStep.mockClear())
  const at = (step) => (
    <MemoryRouter initialEntries={['/designs/7']}>
      <ThemeProvider theme={theme}>
        <Routes>
          <Route path="/designs/:id" element={<StepBar step={step} blocked="" onStep={onStep} instructionsTo="/designs/7/instructions" />} />
          <Route path="/designs/:id/instructions" element={<p>The instructions</p>} />
        </Routes>
      </ThemeProvider>
    </MemoryRouter>
  )
  const toTools = () => within(bar()).getByRole('button', { name: 'Continue to Tools & Materials' })
  const toInstructions = () => within(bar()).getByRole('link', { name: 'Continue to Instructions' })

  it('does not open the instructions at a tap numbered 1 just after the step became Tools & Materials', () => {
    const { rerender } = render(at('design'))
    rerender(at('tools'))
    fireEvent.click(toInstructions(), { detail: 1 })
    expect(screen.queryByText('The instructions')).toBeNull()
    // Nor a moment later, while the 400 ms are not over.
    clock += 399
    fireEvent.click(toInstructions(), { detail: 1 })
    expect(screen.queryByText('The instructions')).toBeNull()
    expect(bar()).toBeInTheDocument()
    expect(onStep).not.toHaveBeenCalled()
  })

  it('opens them at the same tap 400 ms after the step changed', () => {
    const { rerender } = render(at('design'))
    rerender(at('tools'))
    clock += 400
    fireEvent.click(toInstructions(), { detail: 1 })
    expect(screen.getByText('The instructions')).toBeInTheDocument()
  })

  it('does the same for the button that stores a step: not counted just after the step changed, counted 400 ms later', () => {
    const { rerender } = render(at('tools'))
    rerender(at('design'))
    fireEvent.click(toTools(), { detail: 1 })
    clock += 399
    fireEvent.click(toTools(), { detail: 1 })
    expect(onStep).not.toHaveBeenCalled()
    clock += 1
    fireEvent.click(toTools(), { detail: 1 })
    expect(onStep.mock.calls).toEqual([['tools']])
    // And every tap of its own after that.
    fireEvent.click(toTools(), { detail: 1 })
    expect(onStep.mock.calls).toEqual([['tools'], ['tools']])
  })

  it('counts a click from the keyboard just after the step changed: it has no number', () => {
    const { rerender } = render(at('tools'))
    rerender(at('design'))
    fireEvent.click(toTools(), { detail: 0 })
    expect(onStep.mock.calls).toEqual([['tools']])

    rerender(at('tools'))
    fireEvent.click(toInstructions(), { detail: 0 })
    expect(screen.getByText('The instructions')).toBeInTheDocument()
  })

  it('counts a tap just after the bar is first drawn: no step has changed yet', () => {
    render(at('design'))
    fireEvent.click(toTools(), { detail: 1 })
    expect(onStep.mock.calls).toEqual([['tools']])
    cleanup()

    render(at('tools'))
    fireEvent.click(toInstructions(), { detail: 1 })
    expect(screen.getByText('The instructions')).toBeInTheDocument()
  })

  it('still counts a tap just after the first draw when the bar is drawn again with the same step', () => {
    const { rerender } = render(at('design'))
    rerender(at('design'))
    fireEvent.click(toTools(), { detail: 1 })
    expect(onStep.mock.calls).toEqual([['tools']])
  })

  it('goes by the last change of the step, not the first', () => {
    const { rerender } = render(at('design'))
    rerender(at('tools'))
    clock += 1000
    rerender(at('design'))
    fireEvent.click(toTools(), { detail: 1 })
    expect(onStep).not.toHaveBeenCalled()
    clock += 400
    fireEvent.click(toTools(), { detail: 1 })
    expect(onStep.mock.calls).toEqual([['tools']])
  })

  it('still takes only the first click of a double-click once the 400 ms are over', () => {
    const { rerender } = render(at('tools'))
    rerender(at('design'))
    clock += 400
    fireEvent.click(toTools(), { detail: 1 })
    fireEvent.click(toTools(), { detail: 2 })
    expect(onStep.mock.calls).toEqual([['tools']])
  })

  it('counts a tap when the clock has been set back since the step changed', () => {
    const { rerender } = render(at('tools'))
    rerender(at('design'))
    clock -= 60000
    fireEvent.click(toTools(), { detail: 1 })
    expect(onStep.mock.calls).toEqual([['tools']])
  })
})

// The whole editor page, with fetch answering like the server.
describe('the step bar in the editor', () => {
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const measured = (value) => ({ value, source: 'measured' })
  // A golden closet with everything the editor asks to be measured, saved at the Tools & Materials step.
  const { design } = fixtures.cases.find((c) => c.name.startsWith('Balanced at 72 x 96 x 24 in with drawers'))
  const SAVED = {
    ...design,
    id: 1,
    version: 1,
    name: 'Hall closet',
    description: '',
    space: 'closet',
    step: 'tools',
    card_image: '',
    updated_on: '2026-11-18T10:00:00Z',
    zone: {
      ...design.zone,
      opening: { left: measured(96), right: measured(96), width: measured(2112), height: measured(2560) },
      baseboard: { height: measured(0), thickness: measured(0) },
      obstacles: [],
    },
  }
  const openEditor = () => render(
    <MemoryRouter initialEntries={['/designs/1']}>
      <ThemeProvider theme={theme}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )

  it('opens the instructions of the design when Continue to Instructions is pressed, and saves nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false })
      if (url === '/api/designs/') return json(200, { designs: [SAVED] })
      if (url === '/api/designs/1/') return json(200, SAVED)
      if (url === '/api/designs/1/snapshots/') return json(200, { snapshots: [] })
      if (url === '/api/designs/1/progress/') return json(200, { ticks: [] })
      return json(404, { detail: 'Not found.' })
    }))
    openEditor()
    fireEvent.click(await screen.findByRole('link', { name: 'Continue to Instructions' }))

    // The instructions page, for this design, in place of the editor.
    expect(await screen.findByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    expect(screen.getByText('Hall closet · Closet')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: /^Step 1: / })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to the design' })).toHaveAttribute('href', '/designs/1')
    expect(screen.queryByRole('region', { name: 'Steps' })).toBeNull()
    // The link stores no step on the design: every request only reads.
    expect(fetch.mock.calls.map(([, opts = {}]) => opts.method ?? 'GET')).not.toContain('PUT')
  })

  it('stays on Tools & Materials when Continue is double-clicked on the Design step: the second click does not open the instructions', async () => {
    // The server answers a save with the design it was sent, one version on.
    const AT_DESIGN = { ...SAVED, step: 'design' }
    vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
      if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false })
      if (url === '/api/designs/') return json(200, { designs: [AT_DESIGN] })
      if (url === '/api/designs/1/') return json(200, AT_DESIGN)
      if (url === '/api/designs/1/snapshots/') return json(200, { snapshots: [] })
      if (url === '/api/designs/1/progress/') return json(200, { ticks: [] })
      if (url === '/api/designs/1/1/' && opts.method === 'PUT') return json(200, { ...JSON.parse(opts.body), version: 2 })
      return json(404, { detail: 'Not found.' })
    }))
    openEditor()
    fireEvent.click(await screen.findByRole('button', { name: 'Continue to Tools & Materials' }), { detail: 1 })
    // The same place on the screen now holds the way into the instructions.
    fireEvent.click(await screen.findByRole('link', { name: 'Continue to Instructions' }), { detail: 2 })
    expect(screen.getByRole('region', { name: 'Steps' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Steps' })).getByText('Step 2 of 3 · Tools & Materials')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Instructions' })).toBeNull()
  })

  it('stays on Tools & Materials at a double tap whose second tap is numbered 1, as a tap of its own', async () => {
    const AT_DESIGN = { ...SAVED, step: 'design' }
    vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
      if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false })
      if (url === '/api/designs/') return json(200, { designs: [AT_DESIGN] })
      if (url === '/api/designs/1/') return json(200, AT_DESIGN)
      if (url === '/api/designs/1/snapshots/') return json(200, { snapshots: [] })
      if (url === '/api/designs/1/progress/') return json(200, { ticks: [] })
      if (url === '/api/designs/1/1/' && opts.method === 'PUT') return json(200, { ...JSON.parse(opts.body), version: 2 })
      return json(404, { detail: 'Not found.' })
    }))
    // The clock stands still, so the second tap comes no time at all after the step changed.
    const now = vi.spyOn(Date, 'now').mockReturnValue(5000)
    try {
      openEditor()
      fireEvent.click(await screen.findByRole('button', { name: 'Continue to Tools & Materials' }), { detail: 1 })
      fireEvent.click(await screen.findByRole('link', { name: 'Continue to Instructions' }), { detail: 1 })
      expect(within(screen.getByRole('region', { name: 'Steps' })).getByText('Step 2 of 3 · Tools & Materials')).toBeInTheDocument()
      expect(screen.queryByRole('heading', { level: 1, name: 'Instructions' })).toBeNull()

      // A tap of its own, 400 ms on, opens them.
      now.mockReturnValue(5400)
      fireEvent.click(screen.getByRole('link', { name: 'Continue to Instructions' }), { detail: 1 })
      expect(await screen.findByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    } finally {
      now.mockRestore()
    }
  })

  it('has no other way into the instructions: the cut list links to the two lists only', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false })
      if (url === '/api/designs/') return json(200, { designs: [SAVED] })
      if (url === '/api/designs/1/') return json(200, SAVED)
      if (url === '/api/designs/1/snapshots/') return json(200, { snapshots: [] })
      if (url === '/api/designs/1/progress/') return json(200, { ticks: [] })
      return json(404, { detail: 'Not found.' })
    }))
    openEditor()
    const list = await screen.findByRole('region', { name: 'Cut list' })
    await within(list).findByRole('link', { name: 'Shopping list' })
    expect(within(list).getAllByRole('link').map((link) => link.textContent)).toEqual(['Shopping list', 'Printable cut list'])
    const ways = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/designs/1/instructions')
    expect(ways.map((link) => link.textContent)).toEqual(['Continue to Instructions'])
  })

  it('shows the instructions of the design with a change made just before the link is pressed: the page waits for its save', async () => {
    // The server holds the save until it is let go. A read answers with what is stored, and
    // one that arrives while the save is on its way is counted.
    let letGo
    const held = new Promise((resolve) => { letGo = resolve })
    let stored = SAVED
    let saving = false
    let early = 0
    vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
      if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false })
      if (url === '/api/designs/') return json(200, { designs: [SAVED] })
      if (url === '/api/designs/1/') {
        if (saving) early += 1
        return json(200, stored)
      }
      if (url === '/api/designs/1/snapshots/') return json(200, { snapshots: [] })
      if (url === '/api/designs/1/progress/') return json(200, { ticks: [] })
      if (url === '/api/designs/1/1/' && opts.method === 'PUT') {
        saving = true
        await held
        stored = { ...JSON.parse(opts.body), version: 2 }
        saving = false
        return json(200, stored)
      }
      return json(404, { detail: 'Not found.' })
    }))
    openEditor()
    const link = await screen.findByRole('link', { name: 'Continue to Instructions' })
    try {
      // The builder says they have a pocket-hole jig, then goes straight on.
      fireEvent.click(screen.getByRole('checkbox', { name: /Pocket-hole jig/ }))
      fireEvent.click(link)
      // Leaving the editor sends the save at once, before the 1 s autosave would.
      await waitFor(() => expect(saving).toBe(true))
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Steps' })).toBeNull())
    } finally {
      // Also when a step above fails, so the held save can't keep design 1 waiting in the next test.
      letGo()
    }

    expect(await screen.findByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    expect(early).toBe(0)
    expect(stored.tool_profile.tools).toContain('pocket_hole_jig')
    // The page was made from the saved design: it does not ask for a jig the builder has.
    expect(screen.queryByText(/You need a pocket-hole jig/)).toBeNull()
  })
})