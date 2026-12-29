// The instructions sheet shows the plain object it is given and works nothing out.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { StrictMode } from 'react'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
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
      'Step 8: Shelf 5', 'Step 9: Toe kick 1', 'Step 10: Shelf 1', 'Step 11: Shelf 2', 'Step 12: Shelf 3', 'Step 13: Shelf 4',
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
    // The top shelf is the first of the shelves, before the toe kick.
    expect(within(region(SHELVES)).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent).slice(0, 2)).toEqual(['Step 8: Shelf 5', 'Step 9: Toe kick 1'])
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
      .toEqual(['Step 6: Shelf 5', 'Step 12: Rod 2', 'Step 13: Rod 3', 'Step 14: Rod 1'])
    // With no stud marked, the step of every rail says so.
    cleanup()
    renderSheet(sheetOf(BALANCED))
    const studs = 'Note: No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.'
    expect(linesIn(stepItem(3)).at(-1)).toBe(studs)
    // The second and the third rail each end on the other face of a panel a rail is on
    // already. The engine moves their holes apart, so no note about their screws comes after.
    for (const n of [5, 7]) expect(linesIn(stepItem(n)).slice(-2)).toEqual(['Check that it is level.', studs])
    expect(screen.getAllByText('Note:', { exact: false })).toHaveLength(3)
    // A note the joinery adds comes after the others on the step of its board: the panel
    // with two boards on its top, in the golden plan made for it.
    cleanup()
    renderSheet(sheetOf('Balanced with the top shelf cut in two over a panel'))
    const seam = 'Note: Two or more boards lie on the top of this board. The screws from the pocket holes at its top come out of the middle of its top, on the line where those boards meet. How to fix them there is not in these steps yet.'
    expect(screen.getAllByRole('heading', { level: 3 }).filter((heading) => linesIn(heading.closest('ol > li')).includes(seam)).map((heading) => heading.textContent)).toEqual(['Step 2: Panel 1'])
    expect(linesIn(stepItem(2)).at(-1)).toBe(seam)
  })

  it('shows a board that nothing holds with its size, its caption and its notes, and no empty list', () => {
    // Made by hand from the golden plan with the top drawer split: no golden plan has a
    // board that nothing holds. The divider as its step is with no shelf on its top.
    const golden = sheetOf(SPLIT)
    const note = 'Nothing in these steps holds this board in place. It may rest on a toe kick or sit between two drawers, but it still has to be fixed in place there.'
    const caption = 'Stand it up, 10 9/16 in high, with its bottom edge 24 11/16 in from the floor, its back edge against the back wall and its left face 39 1/8 in from the left wall.'
    renderSheet({ ...golden, steps: golden.steps.map((each) => (each.id === 'divider-1' ? { ...each, caption, meets: [], checks: [], notes: [note] } : each)) })
    const loose = stepItem(11)
    expect(linesIn(loose)).toEqual([
      'Step 11: Divider 1',
      '10 9/16 in long, 13 1/4 in wide, 3/4 in thick',
      caption,
      `Note: ${note}`,
    ])
    expect(within(loose).queryByRole('list')).not.toBeInTheDocument()
  })

  it('shows a board that hangs under a shelf at the step after the shelf, held up under it, with no note', () => {
    renderSheet(sheetOf(SPLIT))
    expect(linesIn(stepItem(10))).toEqual([
      'Step 10: Shelf 1',
      '17 1/2 in long, 14 in wide, 3/4 in thick',
      'Set it flat, with its top 36 in from the floor and its back edge against the back wall.',
      'Its left end meets the face of Panel 1.',
      'Its right end meets the face of Panel 2.',
      'Keep it at that height while its screws go in: clamp it to the boards its ends meet, or rest it on two scraps cut to the same length, one under each end.',
      'Check that it is level.',
    ])
    expect(linesIn(stepItem(11))).toEqual([
      'Step 11: Divider 1',
      '10 9/16 in long, 13 1/4 in wide, 3/4 in thick',
      'Hold it up under Shelf 1, 10 9/16 in high, with its top against the underside of the shelf, its back edge against the back wall and its left face 39 1/8 in from the left wall.',
      'It hangs under Shelf 1.',
      'Check that it stands straight up.',
    ])
    // No step of this plan tells the builder to stand a board up on nothing, and the only
    // notes are the three about the studs.
    expect(screen.queryByText(/Stand it up/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Nothing in these steps holds/)).not.toBeInTheDocument()
    expect(screen.getAllByText('Note:', { exact: false })).toHaveLength(3)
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
    // The heading above and its 1 line, 3 headings, 16 steps with a title, a size and a
    // caption each, then 25 sentences of what meets what, 24 checks and 3 notes. Four of
    // the checks are the line that keeps a tower shelf at its height while it is screwed.
    expect(lines).toHaveLength(2 + 3 + 16 * 3 + 25 + 24 + 3)
    expect(lines.slice(0, 6)).toEqual([
      'Before you start',
      'The drawer boxes and their slides are not in these steps.',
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
    expect(ready).toBe(9)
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

describe('the way on from the current step', () => {
  // The sheet as a page that goes from step to step gives it: what the button calls is kept.
  const onStep = vi.fn()
  const withStep = (sheet, current, props = {}) => (
    <ThemeProvider theme={theme}>
      <InstructionsSheet sheet={sheet} current={current} onStep={onStep} {...props} />
    </ThemeProvider>
  )
  const ways = () => screen.queryAllByRole('button', { name: 'Next step' })
  const heading = (n) => screen.getByRole('heading', { level: 3, name: new RegExp(`^Step ${n}:`) })

  beforeEach(() => {
    onStep.mockClear()
    // jsdom has no scrollIntoView, and the sheet scrolls to a later step that is current.
    Element.prototype.scrollIntoView = () => {}
  })
  afterEach(() => {
    delete Element.prototype.scrollIntoView
  })

  it('ends the current step, and no other, with a button that goes on', () => {
    render(withStep(SHEET, 2))
    expect(ways()).toHaveLength(1)
    expect(stepItem(2)).toContainElement(ways()[0])
    expect(stepItem(2).lastElementChild).toBe(ways()[0])
    for (const n of [1, 3, 4]) expect(within(stepItem(n)).queryByRole('button'), `step ${n}`).toBeNull()
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })

  it('calls onStep with the number of the step after the current one, once for each press', () => {
    render(withStep(SHEET, 2))
    fireEvent.click(ways()[0])
    expect(onStep.mock.calls).toEqual([[3]])
    fireEvent.click(ways()[0])
    expect(onStep.mock.calls).toEqual([[3], [3]])
    cleanup()

    onStep.mockClear()
    render(withStep(SHEET, 1))
    fireEvent.click(ways()[0])
    expect(onStep.mock.calls).toEqual([[2]])
  })

  it('has none on the last step: there is no step to go on to', () => {
    render(withStep(SHEET, 4))
    expect(stepItem(4)).toHaveAttribute('aria-current', 'step')
    expect(ways()).toEqual([])
    expect(screen.queryByRole('button')).toBeNull()
    cleanup()

    // The step before it has one.
    render(withStep(SHEET, 3))
    expect(stepItem(3)).toContainElement(ways()[0])
    cleanup()

    // A sheet with one step has none.
    render(withStep({ ...SHEET, steps: [step(1, 'frame')] }, 1))
    expect(ways()).toEqual([])
  })

  it('has none with no onStep, and none with no current step', () => {
    const { rerender } = render(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={SHEET} current={2} />
      </ThemeProvider>,
    )
    expect(screen.queryByRole('button')).toBeNull()
    rerender(withStep(SHEET, undefined))
    expect(screen.queryByRole('button')).toBeNull()
    // A number that is no step's is no current step.
    for (const current of [0, 5, 99, -1, 2.5, '2', null]) {
      rerender(withStep(SHEET, current))
      expect(screen.queryByRole('button'), String(current)).toBeNull()
    }
    rerender(withStep(SHEET, 2))
    expect(ways()).toHaveLength(1)
  })

  it('goes with the current step when another step becomes the current one', () => {
    const { rerender } = render(withStep(SHEET, 1))
    expect(stepItem(1)).toContainElement(ways()[0])
    rerender(withStep(SHEET, 3))
    expect(ways()).toHaveLength(1)
    expect(stepItem(3)).toContainElement(ways()[0])
    expect(within(stepItem(1)).queryByRole('button')).toBeNull()
    // The heading of the new step still takes the focus, not the button.
    expect(document.activeElement).toBe(heading(3))
    rerender(withStep(SHEET, 4))
    expect(ways()).toEqual([])
    expect(document.activeElement).toBe(heading(4))
  })

  it('comes after every line and every note of the step, and before the step after it', () => {
    render(withStep(SHEET, 2))
    const button = ways()[0]
    const lines = [...stepItem(2).querySelectorAll('h3, p, ul > li')]
    expect(lines.map((line) => line.textContent)).toEqual([
      'Step 2: Board 2', '2 in long', 'Put board 2 up.',
      'It meets board 1.', 'Check board 2.', 'Screw it to the wall.',
      'Note: First note.', 'Note: Second note.',
    ])
    for (const line of lines) expect(before(line, button), line.textContent).toBe(true)
    expect(before(button, stepItem(3))).toBe(true)
  })

  it('comes after the boxes of its step and before the boxes of the next, so the Tab key reaches it from them', () => {
    const TICKS = {
      ...SHEET,
      steps: [
        step(1, 'frame', { before: ['Drill board 1 first.'], checks: ['Check board 1.'], fix: ['Drive screws into board 9.'], notes: ['A note.'] }),
        step(2, 'frame', { checks: ['Check board 2.'] }),
        step(3, 'rods'),
      ],
    }
    render(withStep(TICKS, 1, { onTick: () => {} }))
    const button = ways()[0]
    const own = within(stepItem(1)).getAllByRole('checkbox')
    expect(own).toHaveLength(4)
    for (const box of own) expect(before(box, button)).toBe(true)
    expect(before(within(stepItem(1)).getByText('A note.', { exact: false }), button)).toBe(true)
    for (const box of within(stepItem(2)).getAllByRole('checkbox')) expect(before(button, box)).toBe(true)
    // What the Tab key stops at, in its order: the boxes of step 1, the button, then the boxes after it.
    const stops = [...document.querySelectorAll('input, button, a[href], [tabindex]:not([tabindex="-1"])')]
    expect(stops.slice(0, 5)).toEqual([...own, button])
    expect(stops).toHaveLength(8)
    // It can be reached and pressed: it is not off, and not out of the Tab order.
    expect(button).toBeEnabled()
    expect(button.tabIndex).toBe(0)
  })

  it('is a small button with a border, and is left off paper', () => {
    render(withStep(SHEET, 2))
    const button = ways()[0]
    expect(button.tagName).toBe('BUTTON')
    expect(button).toHaveAttribute('type', 'button')
    expect(button.className).toMatch(/\bMuiButton-outlined\b/)
    expect(button.className).toMatch(/\bMuiButton-sizeSmall\b/)
    expect(button.className).toMatch(/\bprint:hidden\b/)
  })

  it('leaves the lines of every step as they were, and the mark of the current step', () => {
    render(withStep(SHEET, 2))
    const lines = [1, 2, 3, 4].map((n) => linesIn(stepItem(n)))
    cleanup()
    render(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={SHEET} current={2} />
      </ThemeProvider>,
    )
    expect([1, 2, 3, 4].map((n) => linesIn(stepItem(n)))).toEqual(lines)
    expect([...stepItem(2).children].slice(0, 3).map((each) => each.textContent)).toEqual(['Step 2: Board 2', 'Current step', '2 in long'])
  })

  it('goes on from the step that is marked when the steps have boxes and drawings too', () => {
    const onTick = vi.fn()
    render(withStep(SHEET, 2, { onTick, onClearTicks: () => {}, ticks: ['board-2|Put board 2 up.'], onDrawings: () => {} }))
    // No step has a drawing, so the buttons are the one that unticks and the way on.
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Untick every box', 'Next step'])
    fireEvent.click(ways()[0])
    expect(onStep.mock.calls).toEqual([[3]])
    // It ticks nothing.
    expect(onTick).not.toHaveBeenCalled()
  })

  it('has none on instructions that are not ready', () => {
    render(withStep({ ...SHEET, not_ready: ['Fix the problems in the design first.'] }, 1))
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('changes nothing in the object it is given', () => {
    const sheet = freeze(sheetOf(STUDS))
    const was = JSON.stringify(sheet)
    render(withStep(sheet, 3))
    fireEvent.click(ways()[0])
    expect(onStep.mock.calls).toEqual([[4]])
    expect(JSON.stringify(sheet)).toBe(was)
  })
})

describe('how a board is joined', () => {
  // A step with every kind of sentence, and one that is only joined.
  const JOINED = {
    ...SHEET,
    above: [],
    steps: [
      step(1, 'shelves', {
        before: ['Drill board 1 first.', 'Then mark it.'],
        meets: ['It meets board 9.'],
        checks: ['Check board 1.'],
        studs: ['Screw it to the wall.'],
        fix: ['Drive screws into board 9.', 'Use this screw.'],
        notes: ['A note.'],
      }),
      step(2, 'shelves', { before: ['Drill board 2 first.'] }),
      step(3, 'shelves', { fix: ['Drive screws into board 2.'] }),
      step(4, 'rods'),
    ],
  }

  it('shows what is done before the board goes up between its size and where it goes', () => {
    renderSheet(JOINED)
    expect(linesIn(stepItem(1)).slice(0, 5)).toEqual(['Step 1: Board 1', '1 in long', 'Drill board 1 first.', 'Then mark it.', 'Put board 1 up.'])
    expect(linesIn(stepItem(2))).toEqual(['Step 2: Board 2', '2 in long', 'Drill board 2 first.', 'Put board 2 up.'])
  })

  it('shows what fixes the board last of its sentences, after the checks and the wall screws, and before its notes', () => {
    renderSheet(JOINED)
    expect(linesIn(stepItem(1)).slice(4)).toEqual([
      'Put board 1 up.',
      'It meets board 9.', 'Check board 1.', 'Screw it to the wall.',
      'Drive screws into board 9.', 'Use this screw.',
      'Note: A note.',
    ])
    expect(linesIn(stepItem(3))).toEqual(['Step 3: Board 3', '3 in long', 'Put board 3 up.', 'Drive screws into board 2.'])
  })

  it('has the two kinds in lists of their own, one before where the board goes and one after', () => {
    renderSheet(JOINED)
    const lists = within(stepItem(1)).getAllByRole('list')
    expect(lists.map((list) => [...list.children].map((item) => item.textContent))).toEqual([
      ['Drill board 1 first.', 'Then mark it.'],
      ['It meets board 9.', 'Check board 1.', 'Screw it to the wall.', 'Drive screws into board 9.', 'Use this screw.'],
    ])
    const caption = within(stepItem(1)).getByText('Put board 1 up.')
    expect(lists[0].compareDocumentPosition(caption) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(caption.compareDocumentPosition(lists[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // One list each for the steps that have only one kind.
    expect(within(stepItem(2)).getAllByRole('list')).toHaveLength(1)
    expect(within(stepItem(3)).getAllByRole('list')).toHaveLength(1)
  })

  it('shows a step with neither as it was, and no empty list for an empty one', () => {
    const { container } = renderSheet({ ...JOINED, steps: [step(4, 'rods'), step(5, 'rods', { before: [], fix: [] })] })
    expect(linesIn(stepItem(4))).toEqual(['Step 4: Board 4', '4 in long', 'Put board 4 up.'])
    expect(linesIn(stepItem(5))).toEqual(['Step 5: Board 5', '5 in long', 'Put board 5 up.'])
    expect(container.querySelectorAll('ul')).toHaveLength(0)
    expect(onlyLines(container)).toBe(true)
  })

  it('has no text but its lines, each once, with the joinery in', () => {
    const { container } = renderSheet(JOINED)
    expect(bodyLines(container)).toEqual([
      'Shelves, toe kicks and dividers',
      'Step 1: Board 1', '1 in long', 'Drill board 1 first.', 'Then mark it.', 'Put board 1 up.',
      'It meets board 9.', 'Check board 1.', 'Screw it to the wall.', 'Drive screws into board 9.', 'Use this screw.', 'Note: A note.',
      'Step 2: Board 2', '2 in long', 'Drill board 2 first.', 'Put board 2 up.',
      'Step 3: Board 3', '3 in long', 'Put board 3 up.', 'Drive screws into board 2.',
      'Rods',
      'Step 4: Board 4', '4 in long', 'Put board 4 up.',
    ])
    expect(onlyLines(container)).toBe(true)
  })

  it('shows how the board goes into its place directly after where it goes, before what it meets and its checks', () => {
    const hung = step(4, 'rods', {
      before: ['Screw the sockets on first.'],
      how: ['Push board 4 into its sockets.'],
      meets: ['It meets board 9.'],
      checks: ['Check board 4.'],
      fix: ['Drive screws into board 9.'],
    })
    const { container } = renderSheet({ ...JOINED, steps: [hung] })
    expect(linesIn(stepItem(4))).toEqual([
      'Step 4: Board 4', '4 in long',
      'Screw the sockets on first.',
      'Put board 4 up.',
      'Push board 4 into its sockets.',
      'It meets board 9.', 'Check board 4.', 'Drive screws into board 9.',
    ])
    // It is the first line of the list under where the board goes.
    const lists = within(stepItem(4)).getAllByRole('list')
    expect(lists).toHaveLength(2)
    expect(lists[1].firstElementChild.textContent).toBe('Push board 4 into its sockets.')
    expect(before(within(stepItem(4)).getByText('Put board 4 up.'), lists[1])).toBe(true)
    expect(onlyLines(container)).toBe(true)
  })

  it('shows a step whose only other line is how it goes in, and no list for an empty `how`', () => {
    const { container } = renderSheet({ ...JOINED, steps: [step(4, 'rods', { how: ['Push board 4 into its sockets.'] }), step(5, 'rods', { how: [] })] })
    expect(linesIn(stepItem(4))).toEqual(['Step 4: Board 4', '4 in long', 'Put board 4 up.', 'Push board 4 into its sockets.'])
    expect(linesIn(stepItem(5))).toEqual(['Step 5: Board 5', '5 in long', 'Put board 5 up.'])
    expect(container.querySelectorAll('ul')).toHaveLength(1)
  })

  it('still marks the current step, with the mark above what is done before the board goes up', () => {
    render(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={JOINED} current={2} />
      </ThemeProvider>,
    )
    expect([...stepItem(2).children].slice(0, 4).map((each) => each.textContent)).toEqual(['Step 2: Board 2', 'Current step', '2 in long', 'Drill board 2 first.'])
  })
})

describe('boxes to tick', () => {
  // Two steps with a line of every kind, and a third with only its caption.
  const TICKS = {
    ...HEADER,
    not_ready: [],
    above: [],
    steps: [
      step(1, 'frame', {
        before: ['Drill board 1 first.'],
        meets: ['It meets board 9.'],
        checks: ['Check board 1.'],
        studs: ['Screw it to the wall.', 'Use this wall screw.'],
        fix: ['Drive screws into board 9.', 'Use this screw.'],
        info: ['Use this wall screw.', 'Use this screw.'],
        notes: ['A note.'],
      }),
      step(2, 'frame', { checks: ['Check board 1.'] }),
      step(3, 'rods'),
    ],
    stuck: [],
  }
  const key = (n, line) => `board-${n}|${line}`
  const ALL_OF_1 = ['Drill board 1 first.', 'Put board 1 up.', 'Check board 1.', 'Screw it to the wall.', 'Drive screws into board 9.'].map((line) => key(1, line))

  function renderTicks(props = {}, sheet = TICKS) {
    const onTick = vi.fn()
    const onClearTicks = vi.fn()
    const view = render(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={sheet} onTick={onTick} onClearTicks={onClearTicks} {...props} />
      </ThemeProvider>,
    )
    return { ...view, onTick, onClearTicks }
  }
  const boxes = (n) => within(stepItem(n)).queryAllByRole('checkbox')
  const box = (n, line) => within(stepItem(n)).getByRole('checkbox', { name: line })
  const progress = () => screen.getByRole('status').textContent

  it('puts a box beside every thing to do, named by its line, in the order read', () => {
    renderTicks()
    expect(boxes(1).map((each) => each.closest('li').textContent)).toEqual(['Drill board 1 first.', 'Put board 1 up.', 'Check board 1.', 'Screw it to the wall.', 'Drive screws into board 9.'])
    for (const each of boxes(1)) expect(each).toHaveAccessibleName(each.closest('li').textContent)
    expect(boxes(2).map((each) => each.closest('li').textContent)).toEqual(['Put board 2 up.', 'Check board 1.'])
    expect(boxes(3).map((each) => each.closest('li').textContent)).toEqual(['Put board 3 up.'])
    for (const each of screen.getAllByRole('checkbox')) expect(each).not.toBeChecked()
  })

  it('puts none beside what the board meets, the lines that only say more, or a note', () => {
    renderTicks()
    for (const line of ['It meets board 9.', 'Use this wall screw.', 'Use this screw.', 'Note: A note.']) {
      const shown = within(stepItem(1)).getByText((_, element) => element.textContent === line && element.matches('li, p'))
      expect(within(shown).queryByRole('checkbox'), line).toBeNull()
      expect(shown.closest('label'), line).toBeNull()
    }
    // Those lines are still in their places, between the boxes.
    expect(linesIn(stepItem(1))).toEqual([
      'Step 1: Board 1', '1 in long', 'Drill board 1 first.', 'Put board 1 up.', 'It meets board 9.', 'Check board 1.',
      'Screw it to the wall.', 'Use this wall screw.', 'Drive screws into board 9.', 'Use this screw.', 'Note: A note.',
    ])
  })

  it('shows the same lines in the same order as the sheet with no boxes', () => {
    const plain = renderSheet(TICKS)
    const without = [1, 2, 3].map((n) => linesIn(stepItem(n)))
    plain.unmount()
    renderTicks()
    expect([1, 2, 3].map((n) => linesIn(stepItem(n)))).toEqual(without)
  })

  it('gives how the board goes into its place a box directly after the box of where it goes', () => {
    const hung = step(3, 'rods', {
      before: ['Screw the sockets on first.'],
      how: ['Push board 3 into its sockets.'],
      meets: ['It meets board 9.'],
      checks: ['Check board 3.'],
    })
    const sheet = { ...TICKS, steps: [...TICKS.steps.slice(0, 2), hung] }
    const all = ['Screw the sockets on first.', 'Put board 3 up.', 'Push board 3 into its sockets.', 'Check board 3.']
    const plain = renderSheet(sheet)
    const without = linesIn(stepItem(3))
    plain.unmount()
    const { rerender, onTick } = renderTicks({ ticks: all.filter((line) => !line.startsWith('Push')).map((line) => key(3, line)) }, sheet)
    expect(boxes(3).map((each) => each.closest('li').textContent)).toEqual(all)
    // The lines are in the same order as on the sheet with no boxes.
    expect(linesIn(stepItem(3))).toEqual(without)
    expect(without).toEqual(['Step 3: Board 3', '3 in long', 'Screw the sockets on first.', 'Put board 3 up.', 'Push board 3 into its sockets.', 'It meets board 9.', 'Check board 3.'])
    // The step is not done until that box is ticked too.
    expect(within(stepItem(3)).queryByText('Done')).toBeNull()
    fireEvent.click(box(3, 'Push board 3 into its sockets.'))
    expect(onTick.mock.calls).toEqual([[key(3, 'Push board 3 into its sockets.'), true]])
    rerender(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={sheet} onTick={onTick} ticks={all.map((line) => key(3, line))} />
      </ThemeProvider>,
    )
    expect(within(stepItem(3)).getByText('Done')).toBeInTheDocument()
  })

  it('ticks the boxes whose keys it is given, and no other', () => {
    renderTicks({ ticks: [key(1, 'Check board 1.'), key(3, 'Put board 3 up.')] })
    expect(screen.getAllByRole('checkbox').filter((each) => each.checked).map((each) => each.closest('li').textContent)).toEqual(['Check board 1.', 'Put board 3 up.'])
    // The same line on another step has its own box: step 2's is not ticked.
    expect(box(1, 'Check board 1.')).toBeChecked()
    expect(box(2, 'Check board 1.')).not.toBeChecked()
  })

  it('calls onTick with the key of a box and true when it is ticked, and false when it is unticked', () => {
    const { onTick } = renderTicks({ ticks: [key(2, 'Put board 2 up.')] })
    fireEvent.click(box(1, 'Drill board 1 first.'))
    expect(onTick.mock.calls).toEqual([[key(1, 'Drill board 1 first.'), true]])
    fireEvent.click(box(2, 'Put board 2 up.'))
    expect(onTick.mock.calls[1]).toEqual([key(2, 'Put board 2 up.'), false])
    // The sheet keeps no ticks of its own: the box stays as it was given.
    expect(box(1, 'Drill board 1 first.')).not.toBeChecked()
  })

  it('ticks a box at a click on its words', () => {
    const { onTick } = renderTicks()
    fireEvent.click(within(stepItem(3)).getByText('Put board 3 up.'))
    expect(onTick.mock.calls).toEqual([[key(3, 'Put board 3 up.'), true]])
  })

  it('marks a step done when every one of its boxes is ticked, with a word, and not before', () => {
    const { rerender, onTick } = renderTicks({ ticks: ALL_OF_1.slice(0, 4) })
    expect(screen.queryByText('Done')).toBeNull()
    rerender(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={TICKS} onTick={onTick} ticks={ALL_OF_1} />
      </ThemeProvider>,
    )
    expect(within(stepItem(1)).getByText('Done')).toBeInTheDocument()
    expect(within(stepItem(2)).queryByText('Done')).toBeNull()
    // Beside the heading of the step, which keeps its own name, and above its size.
    const heading = screen.getByRole('heading', { level: 3, name: 'Step 1: Board 1' })
    expect(heading.nextElementSibling).toHaveTextContent(/^Done$/)
    expect(heading.parentElement.nextElementSibling).toHaveTextContent('1 in long')
  })

  it('puts the mark of a step done on the line of its heading, so no box moves when the last one is ticked', () => {
    const { rerender, onTick } = renderTicks({ ticks: ALL_OF_1.slice(0, 4) })
    const children = () => [...stepItem(1).children].map((each) => each.tagName)
    const was = children()
    rerender(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={TICKS} onTick={onTick} ticks={ALL_OF_1} />
      </ThemeProvider>,
    )
    // The step has the same things under one another as before: the mark is inside the first.
    expect(children()).toEqual(was)
    expect(stepItem(1).firstElementChild).toContainElement(within(stepItem(1)).getByText('Done'))
    expect(stepItem(1).firstElementChild).toContainElement(screen.getByRole('heading', { level: 3, name: 'Step 1: Board 1' }))
  })

  it('shows both marks on a current step that is done', () => {
    renderTicks({ ticks: ALL_OF_1, current: 1 })
    expect([...stepItem(1).children].slice(0, 3).map((each) => each.textContent)).toEqual(['Step 1: Board 1Done', 'Current step', '1 in long'])
    // Done is for paper too. The current step is not.
    expect(within(stepItem(1)).getByText('Done').className).not.toMatch(/print:hidden/)
    // The heading still takes the focus when the step becomes the current one.
    expect(screen.getByRole('heading', { level: 3, name: 'Step 1: Board 1' })).toHaveAttribute('tabindex', '-1')
  })

  it('tells a board in one place from the board of that id in another, when the steps say where their boards are', () => {
    const placed = { ...TICKS, steps: TICKS.steps.map((each, i) => ({ ...each, place: `0,${i},2,3,4,5` })) }
    const { onTick } = renderTicks({ ticks: ['board-3@0,2,2,3,4,5|Put board 3 up.', 'board-2@9,9,9,9,9,9|Put board 2 up.', key(1, 'Put board 1 up.')] }, placed)
    // Board 3 is where it was ticked. Board 2 was ticked somewhere else, and board 1 with no place.
    expect(screen.getAllByRole('checkbox').filter((each) => each.checked).map((each) => each.closest('li').textContent)).toEqual(['Put board 3 up.'])
    expect(progress()).toBe('1 of 3 steps done')
    fireEvent.click(box(2, 'Put board 2 up.'))
    expect(onTick.mock.calls).toEqual([['board-2@0,1,2,3,4,5|Put board 2 up.', true]])
  })

  it('says how many steps are done, above the steps', () => {
    const { rerender, onTick } = renderTicks()
    expect(progress()).toBe('0 of 3 steps done')
    expect(before(screen.getByRole('status'), stepItem(1))).toBe(true)
    rerender(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={TICKS} onTick={onTick} ticks={[...ALL_OF_1, key(3, 'Put board 3 up.'), key(2, 'Put board 2 up.')]} />
      </ThemeProvider>,
    )
    // Step 2 has one box of two ticked.
    expect(progress()).toBe('2 of 3 steps done')
  })

  it('counts no tick whose key is no box of the sheet', () => {
    renderTicks({ ticks: ['board-9|Put board 9 up.', key(3, 'Put board 3 up, changed.'), 'Put board 3 up.'] })
    expect(progress()).toBe('0 of 3 steps done')
    for (const each of screen.getAllByRole('checkbox')) expect(each).not.toBeChecked()
    // With no box ticked there is nothing to untick, whatever is kept.
    expect(screen.queryByRole('button', { name: 'Untick every box' })).toBeNull()
  })

  it('offers to untick every box once one is ticked, and calls onClearTicks at a press', () => {
    const { rerender, onTick, onClearTicks } = renderTicks()
    expect(screen.queryByRole('button', { name: 'Untick every box' })).toBeNull()
    rerender(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={TICKS} onTick={onTick} onClearTicks={onClearTicks} ticks={[key(3, 'Put board 3 up.')]} />
      </ThemeProvider>,
    )
    const clear = screen.getByRole('button', { name: 'Untick every box' })
    // Not for paper.
    expect(clear.className).toMatch(/print:hidden/)
    fireEvent.click(clear)
    expect(onClearTicks).toHaveBeenCalledTimes(1)
    expect(onTick).not.toHaveBeenCalled()
  })

  it('moves the focus to the count when every box is unticked: the button that had it goes', () => {
    const { rerender, onTick, onClearTicks } = renderTicks({ ticks: [key(3, 'Put board 3 up.')] })
    const clear = screen.getByRole('button', { name: 'Untick every box' })
    clear.focus()
    fireEvent.click(clear)
    rerender(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={TICKS} onTick={onTick} onClearTicks={onClearTicks} ticks={[]} />
      </ThemeProvider>,
    )
    expect(screen.queryByRole('button', { name: 'Untick every box' })).toBeNull()
    expect(screen.getByRole('status')).toHaveFocus()
    expect(progress()).toBe('0 of 3 steps done')
    // The count can take the focus, and is not a stop for the Tab key.
    expect(screen.getByRole('status')).toHaveAttribute('tabindex', '-1')
  })

  it('has no button to untick with no onClearTicks', () => {
    render(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={TICKS} onTick={() => {}} ticks={[key(3, 'Put board 3 up.')]} />
      </ThemeProvider>,
    )
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('has no box, no count and no mark of a step done with no onTick, whatever ticks it is given', () => {
    render(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={TICKS} ticks={ALL_OF_1} onClearTicks={() => {}} />
      </ThemeProvider>,
    )
    expect(screen.queryAllByRole('checkbox')).toEqual([])
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByText('Done')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('has no count where there are no steps, or the design is not ready', () => {
    renderTicks({}, { ...TICKS, steps: [] })
    expect(screen.queryByRole('status')).toBeNull()
    cleanup()
    renderTicks({}, { ...TICKS, not_ready: ['Measure the space with a tape first.'] })
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryAllByRole('checkbox')).toEqual([])
  })

  it('keeps the heading of the current step for the focus, and its mark', () => {
    renderTicks({ current: 2 })
    expect(stepItem(2)).toHaveAttribute('aria-current', 'step')
    expect(within(stepItem(2)).getByText('Current step')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Step 2: Board 2' })).toHaveAttribute('tabindex', '-1')
  })

  it('prints no warning while it draws its boxes', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderTicks({ ticks: ALL_OF_1, current: 1 })
    expect(error).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    error.mockRestore()
    warn.mockRestore()
  })
})

describe('more about a step', () => {
  const ABOUT = [
    { name: 'This piece', text: 'Board 1, a shelf' },
    { name: 'Held by', text: 'Board 8 (at its left end) and Board 9 (at its right end)' },
    { name: 'Tools', text: 'a tape measure and a drill' },
  ]
  const DETAILED = { ...HEADER, not_ready: [], above: [], steps: [step(1, 'shelves', { about: ABOUT, checks: ['Check board 1.'] }), step(2, 'shelves'), step(3, 'shelves', { about: [] })], stuck: [] }
  const terms = (n) => within(stepItem(n)).queryAllByRole('term').map((each) => each.textContent)
  const definitions = (n) => within(stepItem(n)).queryAllByRole('definition').map((each) => each.textContent)

  it('shows the rows it is given as names and words, in their order, under the size of the step', () => {
    renderSheet(DETAILED)
    expect(terms(1)).toEqual(['This piece', 'Held by', 'Tools'])
    expect(definitions(1)).toEqual(ABOUT.map((row) => row.text))
    const list = stepItem(1).querySelector('dl')
    expect(before(within(stepItem(1)).getByText('1 in long'), list)).toBe(true)
    expect(before(list, within(stepItem(1)).getByText('Put board 1 up.'))).toBe(true)
    // Each name is beside its own words.
    for (const row of ABOUT) expect(within(stepItem(1)).getByText(row.name).nextElementSibling).toHaveTextContent(row.text)
  })

  it('shows nothing for a step with no rows, or none given', () => {
    const { container } = renderSheet(DETAILED)
    expect(terms(2)).toEqual([])
    expect(terms(3)).toEqual([])
    expect(container.querySelectorAll('dl')).toHaveLength(1)
    expect(linesIn(stepItem(2))).toEqual(['Step 2: Board 2', '2 in long', 'Put board 2 up.'])
  })

  it('shows the same rows on a sheet with boxes, above the boxes, and gives them none', () => {
    render(
      <ThemeProvider theme={theme}>
        <InstructionsSheet sheet={DETAILED} onTick={() => {}} />
      </ThemeProvider>,
    )
    expect(terms(1)).toEqual(['This piece', 'Held by', 'Tools'])
    const list = stepItem(1).querySelector('dl')
    expect(within(list).queryByRole('checkbox')).toBeNull()
    for (const each of within(stepItem(1)).getAllByRole('checkbox')) expect(before(list, each)).toBe(true)
    expect(within(stepItem(1)).getAllByRole('checkbox')).toHaveLength(2)
  })

  it('leaves the lines of the step as they were', () => {
    renderSheet(DETAILED)
    expect(linesIn(stepItem(1))).toEqual(['Step 1: Board 1', '1 in long', 'Put board 1 up.', 'Check board 1.'])
  })
})

describe('the piece drawings on the sheet', () => {
  // A drawing as pieceViews gives one, made by hand: a board 20 in long and 10 in wide.
  const view = (id, fields = {}) => ({
    id,
    title: `Board, seen at its ${id}`,
    length: 640,
    width: 320,
    ends: { left: 'left', right: 'right' },
    edges: { near: 'back edge', far: 'front edge' },
    marks: [{ id: `${id}-hole`, kind: 'pocket', along: 0, across: 32, lines: ['1 in'] }],
    notes: [`A note about the ${id}.`],
    label: `The ${id} of the board.`,
    ...fields,
  })
  const DRAWN = {
    ...HEADER,
    not_ready: [],
    above: [],
    steps: [
      step(1, 'frame', { views: [view('underside')], about: [{ name: 'This piece', text: 'Board 1' }], checks: ['Check board 1.'] }),
      step(2, 'frame', { views: [] }),
      step(3, 'rods', { views: [view('right face'), view('left face')] }),
      step(4, 'rods'),
    ],
    stuck: [],
  }
  const sheetWith = (props, sheet = DRAWN) => (
    <ThemeProvider theme={theme}>
      <InstructionsSheet sheet={sheet} {...props} />
    </ThemeProvider>
  )
  const drawingsOf = (n) => within(stepItem(n)).queryAllByRole('img').map((img) => img.getAttribute('aria-label'))

  it('draws none until they are turned on, and then one for each view of a step, in their order', () => {
    const { rerender } = render(sheetWith({}))
    expect(screen.queryAllByRole('img')).toEqual([])
    rerender(sheetWith({ drawings: true }))
    expect(drawingsOf(1)).toEqual(['The underside of the board.'])
    expect(drawingsOf(2)).toEqual([])
    expect(drawingsOf(3)).toEqual(['The right face of the board.', 'The left face of the board.'])
    expect(drawingsOf(4)).toEqual([])
    // Each with its title and its notes.
    expect(within(stepItem(1)).getByText('Board, seen at its underside')).toBeInTheDocument()
    expect(within(stepItem(1)).getByText('A note about the underside.')).toBeInTheDocument()
  })

  it('puts the drawings under what is said about the step and above where the board goes', () => {
    render(sheetWith({ drawings: true }))
    const drawing = within(stepItem(1)).getByRole('img')
    expect(before(stepItem(1).querySelector('dl'), drawing)).toBe(true)
    expect(before(drawing, within(stepItem(1)).getByText('Put board 1 up.'))).toBe(true)
  })

  it('leaves the lines of every step as they were, drawn or not', () => {
    const plain = render(sheetWith({}))
    const was = [1, 2, 3, 4].map((n) => linesIn(stepItem(n)))
    plain.unmount()
    render(sheetWith({ drawings: true }))
    expect([1, 2, 3, 4].map((n) => linesIn(stepItem(n)))).toEqual(was)
  })

  it('has a button that shows them, and then one that hides them, with onDrawings', () => {
    const onDrawings = vi.fn()
    const { rerender } = render(sheetWith({ onDrawings }))
    fireEvent.click(screen.getByRole('button', { name: 'Show the piece drawings' }))
    expect(onDrawings.mock.calls).toEqual([[true]])
    // A sheet with no boxes has no count of steps done beside the button.
    expect(screen.queryByRole('status')).toBeNull()
    // The sheet keeps no choice of its own: nothing is drawn until it is told so.
    expect(screen.queryAllByRole('img')).toEqual([])

    rerender(sheetWith({ onDrawings, drawings: true }))
    expect(screen.queryByRole('button', { name: 'Show the piece drawings' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Hide the piece drawings' }))
    expect(onDrawings.mock.calls).toEqual([[true], [false]])
  })

  it('has the button above the steps, and leaves it off paper', () => {
    render(sheetWith({ onDrawings: () => {} }))
    const button = screen.getByRole('button', { name: 'Show the piece drawings' })
    expect(before(button, stepItem(1))).toBe(true)
    expect(button.closest('.print\\:hidden')).not.toBeNull()
  })

  it('has no button with no onDrawings, or when no step has a drawing', () => {
    const { rerender } = render(sheetWith({ drawings: true }))
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getAllByRole('img')).toHaveLength(3)
    const none = { ...DRAWN, steps: [step(1, 'frame', { views: [] }), step(2, 'frame')] }
    rerender(sheetWith({ onDrawings: () => {}, drawings: true }, none))
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryAllByRole('img')).toEqual([])
  })

  it('has its button beside the count and the button that unticks, on a sheet with boxes', () => {
    render(sheetWith({ onDrawings: () => {}, onTick: () => {}, onClearTicks: () => {}, ticks: ['board-1|Put board 1 up.'] }))
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Show the piece drawings', 'Untick every box'])
    expect(screen.getByRole('status').parentElement).toContainElement(screen.getByRole('button', { name: 'Show the piece drawings' }))
  })

  it('draws them on paper as on the screen: nothing about a drawing is left off paper', () => {
    render(sheetWith({ drawings: true }))
    const figure = within(stepItem(1)).getByRole('img').closest('figure')
    for (let each = figure; each !== stepItem(1); each = each.parentElement) expect(each.className).not.toMatch(/print:hidden/)
  })
})