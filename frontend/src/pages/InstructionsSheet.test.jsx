// The instructions sheet shows the plain object it is given and works nothing out.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { StrictMode } from 'react'
import { render, screen, cleanup, within } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import InstructionsSheet from './InstructionsSheet.jsx'
import { buildSteps } from './buildSteps'
import { stepText } from './stepText'
import { theme } from '../ui/theme.jsx'
import fixtures from '../engine/fixtures/assembly.json'

const BALANCED = 'Balanced at 72 x 96 x 24 in with drawers'
const OLD = 'Balanced as saved before panels stood at the side walls, measured'
const SPLIT = 'Balanced with the top drawer split'
const STUDS = 'Hanging with studs marked'
const TYPED = 'Balanced as saved before panels stood at the side walls, with its space typed in'

const FRAME = 'Panels and rails'
const SHELVES = 'Shelves, toe kicks and dividers'
const RODS = 'Rods'

const HEADER = { design_name: 'Bedroom closet', design_kind: 'Closet', revision: 4, generated_on: '12/23/2026', all_measured: true }

// The object a page builds for the golden case whose name starts with these words: the
// engine's plan through buildSteps and stepText, and nothing else.
function sheetOf(start) {
  const c = fixtures.cases.find((each) => each.name.startsWith(start))
  const rows = buildSteps(c.result)
  return {
    ...HEADER,
    all_measured: !c.result.blockers.some((blocker) => blocker.reason === 'measure'),
    not_ready: c.result.blockers.map((blocker) => blocker.message),
    above: rows.above,
    steps: rows.steps.map((step) => ({ n: step.n, id: step.id, phase: step.phase, ...stepText(step, c.design.zone.width.value), notes: step.notes })),
    stuck: rows.stuck,
  }
}

// A step made by hand, with nothing but its title, its size and its caption.
const step = (n, phase, fields = {}) => ({ n, id: `board-${n}`, phase, title: `Board ${n}`, size: `${n} in long`, caption: `Put board ${n} up.`, meets: [], checks: [], studs: [], notes: [], ...fields })

// A small sheet made by hand: two steps of the frame, one shelf and one rod.
const SHEET = {
  ...HEADER,
  not_ready: [],
  above: ['The drawers are not in these steps.', 'The screws are not in these steps yet.'],
  steps: [
    step(1, 'frame', { checks: ['Check board 1.'] }),
    step(2, 'frame', { meets: ['It meets board 1.'], studs: ['Screw it to the wall.'], checks: ['Check board 2.'], notes: ['First note.', 'Second note.'] }),
    step(3, 'shelves', { meets: ['It lies on board 2.'] }),
    step(4, 'rods'),
  ],
  stuck: [],
}

function renderSheet(sheet) {
  return render(
    <ThemeProvider theme={theme}>
      <InstructionsSheet sheet={sheet} />
    </ThemeProvider>,
  )
}

const region = (name) => screen.getByRole('region', { name })
const regionNames = () => screen.queryAllByRole('region').map((each) => each.getAttribute('aria-label'))
const stepHeadings = () => screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
// The step with this number: the item of the list that its heading is in.
const stepItem = (n) => screen.getByRole('heading', { level: 3, name: new RegExp(`^Step ${n}:`) }).closest('ol > li')
// Each line of one step, in the order read.
const linesIn = (item) => [...item.querySelectorAll('h3, p, ul > li')].map((line) => line.textContent)
// Whether `first` comes before `second` on the sheet.
const before = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)

// Every line between the header and the footer, in the order read.
const BODY = 'article > p, article > section h2, article > section h3, article > section p, article > section ul > li'
const bodyLines = (container) => [...container.querySelectorAll(BODY)].map((line) => line.textContent)
// Whether the sheet's only text is its header, those lines and its footer, in that order.
const onlyLines = (container) => {
  const article = container.querySelector('article')
  return article.textContent === article.querySelector('header').textContent + bodyLines(container).join('') + article.querySelector('footer').textContent
}

// The same lines as the object has them: what the sheet must show, each once.
function linesOf(sheet) {
  const lines = []
  if (sheet.above.length > 0) lines.push('Before you start', ...sheet.above)
  if (sheet.stuck.length > 0) lines.push(`Not in any step: ${sheet.stuck.join(', ')}.`)
  if (sheet.steps.length === 0 && sheet.stuck.length === 0) lines.push('Nothing to build yet.')
  const headings = { frame: FRAME, shelves: SHELVES, rods: RODS }
  for (const [i, each] of sheet.steps.entries()) {
    if (i === 0 || sheet.steps[i - 1].phase !== each.phase) lines.push(headings[each.phase])
    lines.push(`Step ${each.n}: ${each.title}`, each.size, each.caption, ...each.meets, ...each.checks, ...each.studs, ...each.notes.map((note) => `Note: ${note}`))
  }
  return lines
}

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

afterEach(cleanup)

describe('instructions that are ready', () => {
  it('shows the header: the title, the design, the measured mark and the revision', () => {
    renderSheet(SHEET)
    expect(screen.getByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    expect(screen.getByText('Bedroom closet · Closet')).toBeInTheDocument()
    expect(screen.getByText('All dimensions measured')).toBeInTheDocument()
    expect(screen.getByText('Revision 4 · 12/23/2026')).toBeInTheDocument()
  })

  it('shows what the steps do not cover before step 1, in the open', () => {
    renderSheet(SHEET)
    const block = region('Before you start')
    expect(within(block).getByRole('heading', { level: 2, name: 'Before you start' })).toBeInTheDocument()
    expect(within(block).getAllByRole('listitem').map((item) => item.textContent)).toEqual(SHEET.above)
    expect(before(block, stepItem(1))).toBe(true)
    expect(before(screen.getByRole('heading', { level: 1 }), block)).toBe(true)
    // Nothing folds it away: the sheet has nothing to press and nothing that opens.
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(document.querySelector('a, input, select, textarea, [tabindex]')).toBeNull()
    expect(block.closest('details, [hidden], [aria-hidden="true"]')).toBeNull()
    expect(block.querySelector('details, summary, [hidden], [aria-hidden="true"]')).toBeNull()
    // A border marks it, so it is not told from the steps by a colour alone.
    expect(block.className).toMatch(/\bborder-ink\b/)
  })

  it('shows one step in full: its number and title, its size, where it goes, what it meets, the check and then the wall screws', () => {
    renderSheet(sheetOf(STUDS))
    expect(linesIn(stepItem(3))).toEqual([
      'Step 3: Rail 1',
      '34 7/8 in long, 3 1/2 in wide, 3/4 in thick',
      'Hold it flat against the back wall, with its top edge 83 1/4 in from the floor.',
      'Its left end meets the face of Panel 2.',
      'Its right end meets the face of Panel 1.',
      'Check that it is level.',
      'Screw it into the studs at 8 in and 24 in from the left wall.',
      'Put 1 screw into each stud.',
      'Use this screw: #10 x 2 1/2 in washer-head wood screw.',
    ])
    // The sentences after the first are one list.
    expect(within(stepItem(3)).getAllByRole('listitem')).toHaveLength(6)
    expect(within(stepItem(3)).getAllByRole('list')).toHaveLength(1)
  })

  it('numbers the steps in the order given, in lists that go on counting', () => {
    const { container } = renderSheet(sheetOf(BALANCED))
    expect(stepHeadings()).toEqual([
      'Step 1: Panel 3', 'Step 2: Panel 1', 'Step 3: Rail 1', 'Step 4: Panel 2', 'Step 5: Rail 2', 'Step 6: Panel 4', 'Step 7: Rail 3',
      'Step 8: Toe kick 1', 'Step 9: Shelf 1', 'Step 10: Shelf 2', 'Step 11: Shelf 3', 'Step 12: Shelf 4', 'Step 13: Shelf 5',
      'Step 14: Rod 2', 'Step 15: Rod 3', 'Step 16: Rod 1',
    ])
    // Each part of the build is an ordered list that starts at the number of its first step.
    const lists = [...container.querySelectorAll('ol')]
    expect(lists.map((list) => [list.start, list.children.length])).toEqual([[1, 7], [8, 6], [14, 3]])
    for (const list of lists) expect([...list.children].every((child) => child.tagName === 'LI')).toBe(true)
    // Made by hand: the number shown is the step's own, and the order is the order given.
    cleanup()
    renderSheet({ ...SHEET, above: [], steps: [step(9, 'frame'), step(7, 'frame')] })
    expect(stepHeadings()).toEqual(['Step 9: Board 9', 'Step 7: Board 7'])
  })

  it('puts the steps under a heading for each part of the build, in the order they come', () => {
    renderSheet(sheetOf(BALANCED))
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(['Before you start', FRAME, SHELVES, RODS])
    expect(regionNames()).toEqual(['Before you start', FRAME, SHELVES, RODS])
    expect(within(region(FRAME)).getAllByRole('heading', { level: 3 })).toHaveLength(7)
    expect(within(region(SHELVES)).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)[0]).toBe('Step 8: Toe kick 1')
    expect(within(region(RODS)).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Step 14: Rod 2', 'Step 15: Rod 3', 'Step 16: Rod 1'])
    // A design with no shelf and no rod has neither heading.
    cleanup()
    renderSheet({ ...SHEET, above: [], steps: SHEET.steps.slice(0, 2) })
    expect(regionNames()).toEqual([FRAME])
  })

  it('gives a part of the build its heading again when it comes back, and keeps every step in its place', () => {
    // Made by hand: the engine has not been seen to go back to an earlier part.
    const steps = [step(1, 'frame'), step(2, 'shelves'), step(3, 'frame'), step(4, 'frame'), step(5, 'rods'), step(6, 'shelves')]
    const { container } = renderSheet({ ...SHEET, above: [], steps })
    expect(regionNames()).toEqual([FRAME, SHELVES, FRAME, RODS, SHELVES])
    expect(screen.getAllByRole('region').map((part) => within(part).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent))).toEqual([
      ['Step 1: Board 1'], ['Step 2: Board 2'], ['Step 3: Board 3', 'Step 4: Board 4'], ['Step 5: Board 5'], ['Step 6: Board 6'],
    ])
    expect([...container.querySelectorAll('ol')].map((list) => list.start)).toEqual([1, 2, 3, 5, 6])
    expect(stepHeadings()).toEqual(steps.map((each) => `Step ${each.n}: ${each.title}`))
  })

  it('shows a step\'s notes after its sentences, each marked with the word Note', () => {
    renderSheet(SHEET)
    expect(linesIn(stepItem(2))).toEqual([
      'Step 2: Board 2', '2 in long', 'Put board 2 up.',
      'It meets board 1.', 'Check board 2.', 'Screw it to the wall.',
      'Note: First note.', 'Note: Second note.',
    ])
    // A note is no item of the list of sentences, and a line down its side marks it too.
    const note = within(stepItem(2)).getByText('First note.', { exact: false })
    expect(note.closest('ul')).toBeNull()
    expect(note.className).toMatch(/\bborder-l-2\b/)
    // Only the step that has notes shows any.
    expect(screen.getAllByText('Note:', { exact: false })).toHaveLength(2)
    expect(linesIn(stepItem(1))).toEqual(['Step 1: Board 1', '1 in long', 'Put board 1 up.', 'Check board 1.'])
  })

  it('shows the notes of the golden plans on the steps of their boards', () => {
    const walls = 'Note: An end of this shelf or rod is held only by a side wall. What holds it there is not in these steps yet.'
    renderSheet(sheetOf(OLD))
    expect(screen.getAllByRole('heading', { level: 3 }).filter((heading) => linesIn(heading.closest('ol > li')).includes(walls)).map((heading) => heading.textContent))
      .toEqual(['Step 11: Shelf 5', 'Step 12: Rod 2', 'Step 13: Rod 3', 'Step 14: Rod 1'])
    // With no stud marked, the step of every rail says so.
    cleanup()
    renderSheet(sheetOf(BALANCED))
    const studs = 'Note: No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.'
    for (const n of [3, 5, 7]) expect(linesIn(stepItem(n)).at(-1)).toBe(studs)
    expect(screen.getAllByText('Note:', { exact: false })).toHaveLength(3)
  })

  it('shows a board that nothing holds with its size, its caption and its note, and no empty list', () => {
    renderSheet(sheetOf(SPLIT))
    const loose = stepItem(9)
    expect(linesIn(loose)).toEqual([
      'Step 9: Divider 1',
      '10 9/16 in long, 13 1/4 in wide, 3/4 in thick',
      'Stand it up, 10 9/16 in high, with its bottom edge 24 11/16 in from the floor, its back edge against the back wall and its left face 39 1/8 in from the left wall.',
      'Note: Nothing in these steps holds this board in place. It may rest on a toe kick or sit between two drawers, but it still has to be fixed in place there.',
    ])
    expect(within(loose).queryByRole('list')).not.toBeInTheDocument()
  })

  it('says which boards have no step, before step 1, and nothing when every board has one', () => {
    // Made by hand: the engine expects no board to be without a step.
    renderSheet({ ...SHEET, stuck: ['Shelf 1', 'Rod 1'] })
    const line = screen.getByText('Not in any step:', { exact: false }).closest('p')
    expect(line).toHaveTextContent('Not in any step: Shelf 1, Rod 1.')
    expect(line.closest('[aria-hidden], [hidden]')).toBeNull()
    expect(before(line, stepItem(1))).toBe(true)
    expect(before(region('Before you start'), line)).toBe(true)
    cleanup()
    renderSheet({ ...SHEET, stuck: ['Shelf 1'] })
    expect(screen.getByText('Not in any step:', { exact: false }).closest('p')).toHaveTextContent('Not in any step: Shelf 1.')
    cleanup()
    renderSheet(SHEET)
    expect(screen.queryByText(/Not in any step/)).not.toBeInTheDocument()
    // With such boards and no step at all, that line stands alone: there is something to build.
    cleanup()
    expect(bodyLines(renderSheet({ ...SHEET, above: [], steps: [], stuck: ['Shelf 1'] }).container)).toEqual(['Not in any step: Shelf 1.'])
  })

  it('shows nothing for a list with nothing in it: no heading and no list', () => {
    const { container } = renderSheet({ ...SHEET, above: [], steps: [step(1, 'rods')] })
    expect(regionNames()).toEqual([RODS])
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Instructions', RODS, 'Step 1: Board 1'])
    expect(container.querySelectorAll('ul')).toHaveLength(0)
    expect(container.querySelectorAll('ol')).toHaveLength(1)
    expect(bodyLines(container)).toEqual([RODS, 'Step 1: Board 1', '1 in long', 'Put board 1 up.'])
    expect(onlyLines(container)).toBe(true)
    // Each kind of sentence shows without the others.
    for (const field of ['meets', 'studs', 'checks']) {
      cleanup()
      renderSheet({ ...SHEET, steps: [step(1, 'frame', { [field]: ['Only this.'] })] })
      expect(linesIn(stepItem(1))).toEqual(['Step 1: Board 1', '1 in long', 'Put board 1 up.', 'Only this.'])
    }
  })

  it('says there is nothing to build when there are no steps, and still shows what is above them', () => {
    // A design with no parts is ready and has no steps: the engine has one thing to say.
    const above = ['1 section has no shelf lying on the panels across the top, so no rail goes there.']
    const { container } = renderSheet({ ...SHEET, above, steps: [] })
    expect(bodyLines(container)).toEqual(['Before you start', ...above, 'Nothing to build yet.'])
    expect(onlyLines(container)).toBe(true)
    expect(container.querySelector('ol')).toBeNull()
    expect(regionNames()).toEqual(['Before you start'])
    expect(screen.getByText(/^These instructions match revision 4/)).toBeInTheDocument()
    // With nothing above either, that line is all there is between the header and the footer.
    cleanup()
    expect(bodyLines(renderSheet({ ...SHEET, above: [], steps: [] }).container)).toEqual(['Nothing to build yet.'])
    cleanup()
    renderSheet(SHEET)
    expect(screen.queryByText('Nothing to build yet.')).not.toBeInTheDocument()
  })

  it('shows every line of the golden plan for Balanced once, in the order of the object, and nothing else', () => {
    const sheet = sheetOf(BALANCED)
    const { container } = renderSheet(sheet)
    const lines = bodyLines(container)
    expect(lines).toEqual(linesOf(sheet))
    // The heading above and its 2 lines, 3 headings, 16 steps with a title, a size and a
    // caption each, then 25 sentences of what meets what, 20 checks and 3 notes.
    expect(lines).toHaveLength(3 + 3 + 16 * 3 + 25 + 20 + 3)
    expect(lines.slice(0, 7)).toEqual([
      'Before you start',
      'The drawer boxes and their slides are not in these steps.',
      'How the boards are joined to each other, and the screws for it, are not in these steps yet.',
      'Panels and rails',
      'Step 1: Panel 3',
      '83 1/4 in long, 14 in wide, 3/4 in thick',
      'Stand it on the floor, with its back edge against the back wall and its left face against the left wall.',
    ])
    // No text is anywhere else: the sheet is its header, these lines and its footer.
    const article = container.querySelector('article')
    expect(article.textContent).toBe(article.querySelector('header').textContent + lines.join('') + article.querySelector('footer').textContent)
  })

  it('shows every golden plan that is ready the same way, with no "undefined" and no empty heading or list', () => {
    let ready = 0
    for (const c of fixtures.cases.filter((each) => each.result.ready)) {
      ready++
      const sheet = sheetOf(c.name)
      const { container } = renderSheet(sheet)
      expect(bodyLines(container), c.name).toEqual(linesOf(sheet))
      expect(onlyLines(container), c.name).toBe(true)
      expect(container.textContent, c.name).not.toMatch(/undefined|null|NaN|\[object/)
      for (const each of container.querySelectorAll('h1, h2, h3, p, li, ul, ol, section')) expect(each.textContent.trim(), c.name).not.toBe('')
      // Nothing is kept from a screen reader but the tick drawn in the header.
      expect([...container.querySelectorAll('[aria-hidden], [hidden]')].map((each) => each.tagName), c.name).toEqual(['svg'])
      expect(stepHeadings(), c.name).toHaveLength(c.result.steps.length)
      cleanup()
    }
    expect(ready).toBe(5)
  })

  it('says which revision the instructions match', () => {
    renderSheet(SHEET)
    expect(screen.getByText('These instructions match revision 4 of your design. If you change the design, open them again before you build.')).toBeInTheDocument()
  })

  it('shows no measured mark when the sheet does not say every size is measured', () => {
    renderSheet({ ...SHEET, all_measured: false })
    expect(screen.queryByText('All dimensions measured')).not.toBeInTheDocument()
    // The steps are still there: a sheet is not ready only when it says why.
    expect(stepHeadings()).toHaveLength(4)
  })

  it('changes nothing in the object it is given', () => {
    const sheet = freeze(sheetOf(STUDS))
    const was = JSON.stringify(sheet)
    renderSheet(sheet)
    expect(stepHeadings()).toHaveLength(9)
    expect(JSON.stringify(sheet)).toBe(was)
  })
})

describe('instructions that are not ready', () => {
  const NOT_READY = { ...SHEET, all_measured: false, not_ready: ['Measure the space with a tape first.', 'Fix the problems in the design first.'], above: [], steps: [], stuck: [] }

  it('says so, with each reason, and shows nothing else', () => {
    const { container } = renderSheet(NOT_READY)
    expect(screen.getByRole('heading', { level: 1, name: 'Instructions' })).toBeInTheDocument()
    expect(screen.getByText('The instructions for Bedroom closet are not ready yet.')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(NOT_READY.not_ready)
    expect(screen.getAllByRole('heading')).toHaveLength(1)
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(container.querySelector('ol')).toBeNull()
    expect(screen.queryByText(/^Revision/)).not.toBeInTheDocument()
    expect(screen.queryByText('Nothing to build yet.')).not.toBeInTheDocument()
    expect(screen.queryByText(/^These instructions match/)).not.toBeInTheDocument()
  })

  it('shows no step, no note and no board without a step, even when it is given some', () => {
    renderSheet({ ...SHEET, stuck: ['Shelf 1'], not_ready: ['Fix the problems in the design first.'] })
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Fix the problems in the design first.'])
    expect(screen.queryByText(/Step 1/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Board 1/)).not.toBeInTheDocument()
    expect(screen.queryByText(/not in these steps/)).not.toBeInTheDocument()
    expect(screen.queryByText(/note/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Not in any step/)).not.toBeInTheDocument()
  })

  it('shows the blockers of the golden plan that is not measured', () => {
    renderSheet(sheetOf(TYPED))
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Measure the space with a tape first.'])
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument()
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
    expect(heading(2).className).toMatch(/\bscroll-mt-4\b/)
    expect(heading(2).className).not.toMatch(/scroll-mt-18/)
    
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