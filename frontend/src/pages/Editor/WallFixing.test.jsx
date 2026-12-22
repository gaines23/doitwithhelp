// The panel that says how the unit is fixed to the back wall. What a rail is and which
// studs take a screw are tested in engine/mount/mount.test.jsx.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within, waitFor, act } from '@testing-library/react'

import WallFixing from './WallFixing.jsx'
import fixtures from '../../engine/fixtures/balanced.json'

// The Balanced layout at 72 x 96 x 24 in: three sections under a top shelf.
const { zone, parts } = fixtures.cases[0]
const found = (id, inches) => ({ id, x: inches * 32, source: 'measured' })
const guess = (id, inches) => ({ id, x: inches * 32, source: 'estimated' })
const design = (studs, change = {}) => ({ zone: { ...zone, ...(studs ? { studs: { back: studs } } : {}) }, parts, ...change })
const lifted = parts.map((part) => (part.id === 'shelf-5' ? { ...part, y: part.y + 32 } : part))
const panel = () => screen.findByRole('region', { name: 'Fixing to the wall' })
// The text of every body row of the table, cell by cell.
const rows = (region) => within(region).getAllByRole('row').slice(1).map((row) => [...row.children].map((cell) => cell.textContent))
const notes = (region) => within(region).queryAllByRole('listitem').map((item) => item.textContent)
const NOT_LISTED = 'The rails and their wall screws are not in the cut list or the shopping list yet.'
const ABOUT = 'A rail under the top shelf of a section is screwed into the studs you find. It keeps the unit from tipping. The panels carry the weight to the floor.'

afterEach(cleanup)

describe('WallFixing', () => {
  it('lists a rail for each section, numbered from the left wall, with the found studs its screws go into', async () => {
    render(<WallFixing design={design([found('stud-1', 16), found('stud-2', 20.5), guess('stud-3', 32), found('stud-4', 40)])} />)
    const region = await panel()
    expect(rows(region)).toEqual([
      ['Rail 1', '16, 20 1/2'],
      ['Rail 2', '40'],
      ['Rail 3', 'No stud found yet'],
    ])
    expect(within(region).getByRole('table')).toHaveAccessibleName('3 rails, numbered from the left wall. Studs are in inches from the left wall.')
    expect(within(region).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Rail', 'Screw into the stud at'])
    expect(within(region).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['Rail 1', 'Rail 2', 'Rail 3'])
  })

  it('has a heading, and says what a rail is for while there is a rail', async () => {
    render(<WallFixing design={design()} />)
    const region = await panel()
    expect(within(region).getByText('Fixing to the wall')).toBeInTheDocument()
    expect(within(region).getByText(ABOUT)).toBeInTheDocument()
  })

  it('shows no size to cut: a rail\'s length is for the cut list, once the space is measured', async () => {
    render(<WallFixing design={design([found('stud-1', 16)])} />)
    // Rail 1 is 29 1/4 in long. The stud at 16 is the only number in its row.
    expect(rows(await panel())[0]).toEqual(['Rail 1', '16'])
    expect(screen.queryByText(/29 1\/4/)).toBeNull()
  })

  it('never lists a guessed stud as one to screw into', async () => {
    render(<WallFixing design={design([guess('stud-1', 16), guess('stud-2', 40), guess('stud-3', 60)])} />)
    expect(rows(await panel()).map((row) => row[1])).toEqual(['No stud found yet', 'No stud found yet', 'No stud found yet'])
  })

  it('shows what the engine has to say under the table, in the engine\'s order', async () => {
    render(<WallFixing design={design()} />)
    const region = await panel()
    expect(notes(region)).toEqual([
      NOT_LISTED,
      'No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.',
    ])
    const table = within(region).getByRole('table')
    const list = within(region).getByRole('list')
    expect(table.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('says how many rails have no stud once a stud is found', async () => {
    render(<WallFixing design={design([found('stud-1', 16)])} />)
    expect(notes(await panel())).toEqual([NOT_LISTED, '2 rails have no found stud a screw can go into.'])
  })

  it('shows only the notes, with no table and no word about rails, when the top shelf does not lie on the panels', async () => {
    render(<WallFixing design={design(null, { parts: lifted })} />)
    const region = await panel()
    expect(within(region).queryByRole('table')).toBeNull()
    expect(within(region).queryByText(ABOUT)).toBeNull()
    expect(notes(region)).toEqual([NOT_LISTED, '3 sections have no shelf lying on the panels across the top, so no rail goes there.'])
  })

  it('says "1 rail" for a design with one section', async () => {
    const one = [
      { id: 'panel-1', type: 'panel', x: 0, h: 2664, z: 0, d: 448 },
      { id: 'panel-2', type: 'panel', x: 2280, h: 2664, z: 0, d: 448 },
      { id: 'shelf-1', type: 'shelf', x0: 0, x1: 2304, y: 2688, z: 0, d: 448, contents: 'bins' },
    ]
    render(<WallFixing design={design(null, { parts: one })} />)
    const region = await panel()
    expect(within(region).getByRole('table')).toHaveAccessibleName('1 rail, numbered from the left wall. Studs are in inches from the left wall.')
    expect(rows(region)).toEqual([['Rail 1', 'No stud found yet']])
  })

  it('shows nothing for a space with no parts, or with no size yet', async () => {
    const empty = render(<WallFixing design={design(null, { parts: [] })} />)
    const unsized = render(<WallFixing design={{ zone: { ...zone, depth: { value: null, source: null } }, parts }} />)
    // Nothing before the engine has answered.
    expect(empty.container).toBeEmptyDOMElement()
    expect(unsized.container).toBeEmptyDOMElement()
    // act waits until both answers have arrived and React has drawn what they change.
    await act(async () => {})
    expect(empty.container).toBeEmptyDOMElement()
    expect(unsized.container).toBeEmptyDOMElement()
  })

  it('follows the design when a stud is marked', async () => {
    const { rerender } = render(<WallFixing design={design()} />)
    expect(rows(await panel())[0][1]).toBe('No stud found yet')
    rerender(<WallFixing design={design([found('stud-1', 16)])} />)
    await waitFor(() => expect(rows(screen.getByRole('region', { name: 'Fixing to the wall' }))[0][1]).toBe('16'))
  })

  it('follows the design when a part is moved', async () => {
    const first = design()
    const { rerender } = render(<WallFixing design={first} />)
    expect(rows(await panel())).toHaveLength(3)
    // The same zone object as before, so only the parts are new.
    rerender(<WallFixing design={{ ...first, parts: lifted }} />)
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Fixing to the wall' })).queryByRole('table')).toBeNull())
  })
})