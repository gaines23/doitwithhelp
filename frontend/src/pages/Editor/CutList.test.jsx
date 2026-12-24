// The cut list in the editor's side panel: which row is marked when something is selected,
// and what a click on a row selects. What the rows are is tested in
// engine/materials/materials.test.js, and the sheet drawing in SheetDrawing.test.jsx.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import CutList from './CutList.jsx'
import App from '../../App.jsx'
import { AuthProvider } from '../../auth/AuthProvider.jsx'
import { theme } from '../../ui/theme.jsx'
import fixtures from '../../engine/fixtures/materials.json'

// The screen gets the engine's real cut list, worked out with a rail width fixed for these
// tests, so they do not change when the starting width does.
vi.mock('../../engine', async (importOriginal) => {
  const engine = await importOriginal()
  const cutList = (design, options) => engine.cutList(design, options, { ...engine.MATERIALS_DEFAULTS, railW: 3.5 })
  return { ...engine, cutList }
})

// The 3D canvas needs WebGL, which jsdom doesn't have.
vi.mock('../../scene/Scene.jsx', () => ({ default: () => null }))
vi.mock('../../scene/StepScene.jsx', () => ({ default: () => null }))

const measured = (value) => ({ value, source: 'measured' })
// A golden design of the cut list, with everything the editor asks to be measured.
const ready = (name) => {
  const { design } = fixtures.cases.find((c) => c.name.startsWith(name))
  return {
    ...design,
    id: 7,
    space: 'closet',
    zone: {
      ...design.zone,
      opening: { left: measured(96), right: measured(96), width: measured(2112), height: measured(2560) },
      baseboard: { height: measured(0), thickness: measured(0) },
      obstacles: [],
    },
  }
}
// The Balanced closet, 72 in wide: three sections, so three rails.
const BALANCED = ready('Balanced at 72 x 96 x 24 in with drawers')

// jsdom has no scrollIntoView. The cut list calls it to keep a clicked row in view.
const scrolled = vi.fn()
Element.prototype.scrollIntoView = function scrollIntoView() { scrolled(this) }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  scrolled.mockClear()
})

// Shows the cut list and waits for its sheet drawings. Returns the cut list's region.
async function show(design, selection, onSelect = () => {}) {
  render(
    <MemoryRouter>
      <ThemeProvider theme={theme}>
        <CutList design={design} selection={selection} onSelect={onSelect} />
      </ThemeProvider>
    </MemoryRouter>,
  )
  const region = await screen.findByRole('region', { name: 'Cut list' })
  await within(region).findByRole('img', { name: 'Drawing of sheet 1' })
  return region
}
// What is marked: the names with aria-current, the rows in the marked colour, and the
// boards filled in on the sheet drawings.
const marked = (region) => ({
  current: [...region.querySelectorAll('[aria-current="true"]')].map((el) => el.textContent),
  rows: [...region.querySelectorAll('tr.bg-accent-soft')].map((row) => row.querySelector('th').textContent),
  boards: [...region.querySelectorAll('rect.fill-accent')].map((rect) => rect.parentElement.querySelector('title').textContent),
})
const NOTHING = { current: [], rows: [], boards: [] }
const only = (label) => ({ current: [label], rows: [label], boards: [label] })
const boardOf = (region, label) => [...region.querySelectorAll('svg g')].find((group) => group.querySelector('title')?.textContent === label)

describe('CutList', () => {
  it('links to the shopping list, the printable cut list and the instructions of the design, above the table', async () => {
    const region = await show(BALANCED, null)
    const links = within(region).getAllByRole('link')
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Shopping list', '/designs/7/shopping-list'],
      ['Printable cut list', '/designs/7/cut-list'],
      ['Instructions', '/designs/7/instructions'],
    ])
    // All three come before the table of boards.
    const table = within(region).getByRole('table')
    for (const link of links) expect(link.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The new link is drawn as the printable cut list's is. Only the shopping list's is filled.
    expect(links[2].className).toBe(links[1].className)
    expect(links[2].className).not.toBe(links[0].className)
  })

  it('says why there is no list for a design that is not measured, with no table and no links', async () => {
    // The same closet with its width not yet measured with a tape.
    const estimated = { ...BALANCED, zone: { ...BALANCED.zone, width: { ...BALANCED.zone.width, source: 'estimated' } } }
    render(
      <MemoryRouter>
        <ThemeProvider theme={theme}>
          <CutList design={estimated} selection={null} onSelect={() => {}} />
        </ThemeProvider>
      </MemoryRouter>,
    )
    const region = await screen.findByRole('region', { name: 'Cut list' })
    expect(await within(region).findByText('Measure the space with a tape first.')).toBeInTheDocument()
    expect(within(region).queryByRole('table')).toBeNull()
    expect(within(region).queryAllByRole('link')).toEqual([])
  })

  it('keeps the three links, at the same addresses, while a board is selected and on the tools step', async () => {
    const region = await show({ ...BALANCED, step: 'tools' }, { kind: 'part', id: 'shelf-5' })
    const links = within(region).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/designs/7/shopping-list', '/designs/7/cut-list', '/designs/7/instructions'])
    // Beside the other two in the panel, and reached with Tab as they are.
    expect(links[2].parentElement).toBe(links[1].parentElement)
    expect(links[2].tabIndex).toBe(links[1].tabIndex)
  })

  it('links to the instructions of a design with one rod and no panel', async () => {
    // One rod from wall to wall: one row in the cut list, and no sheet to draw.
    const rod = { ...BALANCED, parts: [{ id: 'rod-1', type: 'rod', x0: 0, x1: 2304, y: 2576, z: 352, contents: 'mixed' }] }
    render(
      <MemoryRouter>
        <ThemeProvider theme={theme}>
          <CutList design={rod} selection={null} onSelect={() => {}} />
        </ThemeProvider>
      </MemoryRouter>,
    )
    const region = await screen.findByRole('region', { name: 'Cut list' })
    expect(await within(region).findByRole('link', { name: 'Instructions' })).toHaveAttribute('href', '/designs/7/instructions')
    expect(within(within(region).getByRole('table')).getAllByRole('row')).toHaveLength(2)
  })

  it('lists the rails with the boards: after the toe kick, before the rods, at their size to cut', async () => {
    const region = await show(BALANCED, null)
    const rows = within(within(region).getByRole('table')).getAllByRole('row').slice(1)
      .map((row) => [...row.children].map((cell) => cell.textContent))
    const names = rows.map((row) => row[0])
    expect(names.slice(names.indexOf('Toe kick 1'), names.indexOf('Rod 1') + 1)).toEqual(['Toe kick 1', 'Rail 1', 'Rail 2', 'Rail 3', 'Rod 1'])
    // Rail 1 runs from the left wall to the first panel, which stands 30 in from it.
    expect(rows[names.indexOf('Rail 1')]).toEqual(['Rail 1', '30', '3 1/2', '3/4'])
    // The count above the table counts the rails too.
    expect(rows).toHaveLength(14)
    expect(within(region).getByRole('table').querySelector('caption')).toHaveTextContent('14 boards and rods to cut.')
  })

  it('says there is nothing to cut for a design with no parts, with no table and no links to the lists', async () => {
    render(
      <MemoryRouter>
        <ThemeProvider theme={theme}>
          <CutList design={{ ...BALANCED, parts: [] }} selection={null} onSelect={() => {}} />
        </ThemeProvider>
      </MemoryRouter>,
    )
    const region = await screen.findByRole('region', { name: 'Cut list' })
    expect(await within(region).findByText('Nothing to cut yet. This design has no parts.')).toBeInTheDocument()
    expect(within(region).queryByRole('table')).toBeNull()
    expect(within(region).queryByRole('link')).toBeNull()
    // Nothing but its two lines: a count used as a condition would print a "0" here.
    expect(region.textContent).toBe('Cut listNothing to cut yet. This design has no parts.')
  })

  it('marks nothing while nothing is selected, or a section is', async () => {
    expect(marked(await show(BALANCED, null))).toEqual(NOTHING)
    cleanup()
    expect(marked(await show(BALANCED, { kind: 'section', x0: 24, x1: 960 }))).toEqual(NOTHING)
  })

  it('marks the row of the selected part, and its board on the sheet drawing', async () => {
    expect(marked(await show(BALANCED, { kind: 'part', id: 'shelf-5' }))).toEqual(only('Shelf 5'))
  })

  it('marks the one row of a split shelf whichever half is selected', async () => {
    // Shelf 5 and shelf 6 are the two halves of the top shelf, and one board to cut.
    const split = ready('a split top shelf running wall to wall')
    expect(marked(await show(split, { kind: 'part', id: 'shelf-5' }))).toEqual(only('Shelf 5'))
    cleanup()
    expect(marked(await show(split, { kind: 'part', id: 'shelf-6' }))).toEqual(only('Shelf 5'))
  })

  it('marks a rail\'s row and its board when the rail is selected, though a rail is not a stored part', async () => {
    expect(marked(await show(BALANCED, { kind: 'part', id: 'rail-2' }))).toEqual(only('Rail 2'))
  })

  it('marks nothing for a selection that is no row: a drawer, or an id nothing has', async () => {
    expect(marked(await show(BALANCED, { kind: 'part', id: 'drawer-1' }))).toEqual(NOTHING)
    cleanup()
    expect(marked(await show(BALANCED, { kind: 'part', id: 'rail-9' }))).toEqual(NOTHING)
  })

  it('marks nothing for an id that only starts like a row\'s, or that a row\'s only starts like', async () => {
    for (const id of ['shelf-50', 'rail-10', 'shelf', 'rail-']) {
      expect(marked(await show(BALANCED, { kind: 'part', id })), id).toEqual(NOTHING)
      cleanup()
    }
  })

  it('moves the mark when the selection changes while the list is on screen', async () => {
    const list = (selection) => (
      <MemoryRouter>
        <ThemeProvider theme={theme}>
          <CutList design={BALANCED} selection={selection} onSelect={() => {}} />
        </ThemeProvider>
      </MemoryRouter>
    )
    const { rerender } = render(list(null))
    const region = await screen.findByRole('region', { name: 'Cut list' })
    await within(region).findByRole('img', { name: 'Drawing of sheet 1' })
    rerender(list({ kind: 'part', id: 'rail-2' }))
    expect(marked(region)).toEqual(only('Rail 2'))
    rerender(list({ kind: 'part', id: 'shelf-5' }))
    expect(marked(region)).toEqual(only('Shelf 5'))
    rerender(list(null))
    expect(marked(region)).toEqual(NOTHING)
    // A selection made elsewhere, as in the 3D view, scrolls nothing here.
    expect(scrolled).not.toHaveBeenCalled()
  })

  it('marks a board that is on the second sheet', async () => {
    const region = await show(BALANCED, { kind: 'part', id: 'shelf-3' })
    expect(within(region).getByRole('img', { name: 'Drawing of sheet 2' })).toContainElement(region.querySelector('rect.fill-accent'))
    expect(marked(region)).toEqual(only('Shelf 3'))
  })

  it('puts aria-current on the button of the marked name', async () => {
    const region = await show(BALANCED, { kind: 'part', id: 'rail-2' })
    expect(within(region).getByRole('button', { current: true })).toHaveTextContent('Rail 2')
  })

  it('marks the one row of a shelf in three pieces when the middle one is selected', async () => {
    const split = ready('a split top shelf running wall to wall')
    const top = split.parts.find((part) => part.id === 'shelf-5')
    // The pieces meet over the two panels, which stand at 30 in and 48 1/4 in.
    const three = {
      ...split,
      parts: [
        ...split.parts.filter((part) => part.id !== 'shelf-5' && part.id !== 'shelf-6'),
        { ...top, id: 'shelf-5', x0: 0, x1: 972 },
        { ...top, id: 'shelf-6', x0: 972, x1: 1556 },
        { ...top, id: 'shelf-7', x0: 1556, x1: 2304 },
      ],
    }
    expect(marked(await show(three, { kind: 'part', id: 'shelf-6' }))).toEqual(only('Shelf 5'))
  })

  it('selects a row by its id when its name is clicked, or its board on the drawing: a part\'s and a rail\'s alike', async () => {
    const onSelect = vi.fn()
    const region = await show(BALANCED, null, onSelect)
    fireEvent.click(within(region).getByRole('button', { name: 'Shelf 5' }))
    fireEvent.click(within(region).getByRole('button', { name: 'Rail 1' }))
    fireEvent.click(boardOf(region, 'Rail 3'), { detail: 1 })
    expect(onSelect.mock.calls).toEqual([['shelf-5'], ['rail-1'], ['rail-3']])
  })

  it('selects a marked row again when its name is clicked', async () => {
    const onSelect = vi.fn()
    const region = await show(BALANCED, { kind: 'part', id: 'rail-2' }, onSelect)
    fireEvent.click(within(region).getByRole('button', { name: 'Rail 2' }))
    expect(onSelect.mock.calls).toEqual([['rail-2']])
  })
})

// The whole editor page, with fetch answering like the server: a click in the cut list
// has to come back to it as the selection.
describe('the cut list in the editor', () => {
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const SAVED = { ...BALANCED, id: 1, version: 1, name: 'Hall closet', description: '', step: 'design', card_image: '', updated_on: '2026-11-18T10:00:00Z' }
  
  it('opens the instructions of the design when the Instructions link is clicked, and saves nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false })
      if (url === '/api/designs/') return json(200, { designs: [SAVED] })
      if (url === '/api/designs/1/') return json(200, SAVED)
      if (url === '/api/designs/1/snapshots/') return json(200, { snapshots: [] })
      return json(404, { detail: 'Not found.' })
    }))
    render(
      <MemoryRouter initialEntries={['/designs/1']}>
        <ThemeProvider theme={theme}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>,
    )
    const region = await screen.findByRole('region', { name: 'Cut list' })
    fireEvent.click(await within(region).findByRole('link', { name: 'Instructions' }))

    // The instructions page, for this design, in place of the editor.
    expect(await screen.findByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    expect(screen.getByText('Hall closet · Closet')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: /^Step 1: / })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to the design' })).toHaveAttribute('href', '/designs/1')
    expect(screen.queryByRole('region', { name: 'Cut list' })).toBeNull()
    // The link stores no step on the design: every request only reads.
    expect(fetch.mock.calls.map(([, opts = {}]) => opts.method ?? 'GET')).not.toContain('PUT')
  })

  it('shows the instructions of the design with an edit made just before the link is clicked: the page waits for its save', async () => {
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
      if (url === '/api/designs/1/1/' && opts.method === 'PUT') {
        saving = true
        await held
        stored = { ...JSON.parse(opts.body), version: 2 }
        saving = false
        return json(200, stored)
      }
      return json(404, { detail: 'Not found.' })
    }))
    render(
      <MemoryRouter initialEntries={['/designs/1']}>
        <ThemeProvider theme={theme}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>,
    )
    const region = await screen.findByRole('region', { name: 'Cut list' })
    const link = await within(region).findByRole('link', { name: 'Instructions' })
    try {
      fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Hall closet, renamed' } })
      fireEvent.click(link)
      // Leaving the editor sends the save at once, before the 1 s autosave would.
      await waitFor(() => expect(saving).toBe(true))
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Cut list' })).toBeNull())
    } finally {
      // Also when a step above fails, so the held save can't keep design 1 waiting in the next test.
      letGo()
    }

    expect(await screen.findByText('Hall closet, renamed · Closet')).toBeInTheDocument()
    expect(early).toBe(0)
  })

  it('marks a rail when its name is clicked, then a shelf when its board is clicked on the drawing', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false })
      if (url === '/api/designs/') return json(200, { designs: [SAVED] })
      if (url === '/api/designs/1/') return json(200, SAVED)
      if (url === '/api/designs/1/snapshots/') return json(200, { snapshots: [] })
      return json(404, { detail: 'Not found.' })
    }))
    render(
      <MemoryRouter initialEntries={['/designs/1']}>
        <ThemeProvider theme={theme}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>,
    )
    const region = await screen.findByRole('region', { name: 'Cut list' })
    await within(region).findByRole('img', { name: 'Drawing of sheet 1' })
    expect(marked(region)).toEqual(NOTHING)
    // The controls that change the design come before the lists, and the fixing panel after the cut list.
    const editor = screen.getByRole('region', { name: 'Editor panel' })
    expect(editor.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const fixing = await screen.findByRole('region', { name: 'Fixing to the wall' })
    expect(region.compareDocumentPosition(fixing) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(within(region).getByRole('button', { name: 'Rail 2' }))
    await waitFor(() => expect(marked(region)).toEqual(only('Rail 2')))
    // The clicked name is kept in view: selecting changes what is shown above the list.
    expect(scrolled.mock.calls.map(([el]) => el.textContent)).toEqual(['Rail 2'])

    fireEvent.click(boardOf(region, 'Shelf 5'), { detail: 1 })
    await waitFor(() => expect(marked(region)).toEqual(only('Shelf 5')))
    // And so is a clicked board: its rectangle on the drawing, not its row in the table.
    expect(scrolled.mock.calls.map(([el]) => el.tagName.toLowerCase())).toEqual(['button', 'rect'])
  })
})
