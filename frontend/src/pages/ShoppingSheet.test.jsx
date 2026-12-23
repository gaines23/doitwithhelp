// The shopping sheet shows the plain object it is given and works nothing out.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import ShoppingSheet from './ShoppingSheet.jsx'
import { theme } from '../ui/theme.jsx'

const row = (fields) => ({ spec: null, lengths: null, total_length: null, unverified: false, ...fields })

// The example from the design: a closet's four things to buy.
const SHEET = {
  design_name: 'Bedroom closet',
  design_kind: 'Closet',
  revision: 4,
  generated_on: '12/21/2026',
  all_measured: true,
  not_ready: [],
  materials: [
    row({ id: 'board-1', qty: 2, unit: 'sheets', name: '3/4 in board, birch', spec: '48 x 96 in each' }),
    row({ id: 'banding-1', qty: '357', unit: 'inches', name: 'Edge banding, birch', spec: 'For 3/4 in board' }),
    row({ id: 'rods', qty: 3, unit: 'rods', name: 'Closet rod, metal, 1 5/16 in across', lengths: [960, 960, 696], total_length: 2616 }),
    row({ id: 'sockets', qty: 6, unit: 'sockets', name: 'Rod sockets', spec: 'For a 1 5/16 in rod' }),
  ],
}

function renderSheet(sheet) {
  return render(
    <ThemeProvider theme={theme}>
      <ShoppingSheet sheet={sheet} />
    </ThemeProvider>,
  )
}

// The rows of the Materials list, not the length tags inside one.
const materialRows = () => within(screen.getByRole('region', { name: 'Materials' })).getAllByRole('listitem').filter((item) => item.querySelector('p'))

afterEach(cleanup)

describe('a sheet that is ready', () => {
  it('shows the header: the title, the design, the measured mark and the revision', () => {
    renderSheet(SHEET)
    expect(screen.getByRole('heading', { level: 1, name: 'Shopping list' })).toBeInTheDocument()
    expect(screen.getByText('Bedroom closet · Closet')).toBeInTheDocument()
    expect(screen.getByText('All dimensions measured')).toBeInTheDocument()
    expect(screen.getByText('Revision 4 · 12/21/2026')).toBeInTheDocument()
  })

  it('shows one row for each thing to buy, with its figure, unit, name and spec', () => {
    renderSheet(SHEET)
    const rows = materialRows()
    expect(rows).toHaveLength(4)
    expect(rows.map((item) => [...item.querySelectorAll('p')].slice(0, 4).map((p) => p.textContent))).toEqual([
      ['2', 'sheets', '3/4 in board, birch', '48 x 96 in each'],
      ['357', 'inches', 'Edge banding, birch', 'For 3/4 in board'],
      ['3', 'rods', 'Closet rod, metal, 1 5/16 in across', '81 3/4 in altogether'],
      ['6', 'sockets', 'Rod sockets', 'For a 1 5/16 in rod'],
    ])
    expect(screen.getByText(/^4 things to buy/)).toBeInTheDocument()
  })

  it('shows each rod length as its own tag, and their total', () => {
    renderSheet(SHEET)
    const rods = materialRows()[2]
    expect(within(rods).getAllByRole('listitem').map((tag) => tag.textContent)).toEqual(['30 in', '30 in', '21 3/4 in'])
    expect(within(rods).getByText('81 3/4 in altogether')).toBeInTheDocument()
    // A row with no lengths has no tags and no total.
    expect(within(materialRows()[0]).queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.getAllByText(/altogether$/)).toHaveLength(1)
  })

  it('says which revision the list matches', () => {
    renderSheet(SHEET)
    expect(screen.getByText(/^This list matches revision 4 of your design\./)).toBeInTheDocument()
  })

  it('writes one thing to buy in the singular', () => {
    renderSheet({ ...SHEET, materials: SHEET.materials.slice(0, 1) })
    expect(screen.getByText(/^1 thing to buy/)).toBeInTheDocument()
  })

  it('marks a row that is not verified, and only that row', () => {
    renderSheet({ ...SHEET, materials: [SHEET.materials[0], row({ id: 'screws', qty: 1, unit: 'box', name: 'Screws', unverified: true })] })
    expect(screen.getAllByText('Unverified')).toHaveLength(1)
    expect(within(materialRows()[1]).getByText('Unverified')).toBeInTheDocument()
  })

  it('shows a row\'s store links, opening in a new tab without saying where from', () => {
    const links = [{ store: 'Home Depot', url: 'https://www.homedepot.com/s/rod' }, { store: "Lowe's", url: 'https://www.lowes.com/search?searchTerm=rod' }]
    renderSheet({ ...SHEET, materials: [SHEET.materials[0], { ...SHEET.materials[2], links }] })
    const found = screen.getAllByRole('link')
    expect(found.map((link) => [link.textContent, link.getAttribute('href')])).toEqual(links.map((link) => [link.store, link.url]))
    expect(screen.getByRole('link', { name: 'Search Home Depot for Closet rod, metal, 1 5/16 in across' })).toBeInTheDocument()
    for (const link of found) {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }
    // A row given no links shows none.
    expect(within(materialRows()[0]).queryByText(/Search:/)).not.toBeInTheDocument()
  })

  it('says what has to be bought that no row covers, under the materials', () => {
    const notes = ['1 board is bigger than a sheet, so no sheet is bought for it.', 'The screws and other fixings that join the boards are not in this list yet.']
    renderSheet({ ...SHEET, notes })
    const left = screen.getByRole('region', { name: 'Not in this list' })
    expect(within(left).getAllByRole('listitem').map((item) => item.textContent)).toEqual(notes)
    expect(screen.getByRole('region', { name: 'Materials' }).compareDocumentPosition(left) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('has no such section when there is nothing to say, or the sheet was made before it had notes', () => {
    renderSheet({ ...SHEET, notes: [] })
    expect(screen.queryByRole('region', { name: 'Not in this list' })).not.toBeInTheDocument()
    cleanup()
    renderSheet(SHEET)
    expect(screen.queryByRole('region', { name: 'Not in this list' })).not.toBeInTheDocument()
  })

  it('says there is nothing to buy when the list has no rows, without saying why', () => {
    // No rows does not mean no parts: one board too big for a sheet buys nothing either.
    renderSheet({ ...SHEET, materials: [] })
    expect(screen.getByText('Nothing to buy yet.')).toBeInTheDocument()
    cleanup()
    renderSheet(SHEET)
    expect(screen.queryByText(/Nothing to buy yet/)).not.toBeInTheDocument()
  })

  it('shows no measured mark when the sheet does not say every size is measured', () => {
    renderSheet({ ...SHEET, all_measured: false })
    expect(screen.queryByText('All dimensions measured')).not.toBeInTheDocument()
  })
})

describe('the tools of a build', () => {
  const TOOLS = [
    { id: 'tape_measure', name: 'Tape measure', status: 'have' },
    { id: 'stud_finder', name: 'Stud finder', status: 'get' },
    { id: 'saw_guide', name: 'Saw guide', status: 'unknown' },
  ]
  const toolItems = () => within(screen.getByRole('region', { name: 'Tools for this build' })).getAllByRole('listitem')

  it('lists each tool with the words for its status, in the order given', () => {
    renderSheet({ ...SHEET, tools: TOOLS })
    expect(screen.getByRole('heading', { level: 2, name: 'Tools for this build' })).toBeInTheDocument()
    expect(toolItems().map((item) => [...item.children].map((part) => part.textContent))).toEqual([
      ['Tape measure', 'You have it'],
      ['Stud finder', 'Buy or borrow'],
      ['Saw guide', 'Not sure yet, check'],
    ])
  })

  it('tells the statuses apart without colour: a solid border to get, a dashed one when not sure, none when had', () => {
    renderSheet({ ...SHEET, tools: TOOLS })
    const [have, get, unknown] = toolItems().map((item) => item.lastElementChild.className)
    expect(get).toMatch(/\bborder-ink\b/)
    expect(get).not.toMatch(/border-dashed/)
    expect(unknown).toMatch(/border-dashed/)
    expect(have).not.toMatch(/border/)
  })

  it('puts what is still to get first on a phone: get, then not sure, then had', () => {
    renderSheet({ ...SHEET, tools: TOOLS })
    const order = (item) => item.className.match(/\border-(\d)\b/)[1]
    expect(toolItems().map(order)).toEqual(['3', '1', '2'])
    // From 640 px wide the rows keep the order they are given.
    for (const item of toolItems()) expect(item.className).toMatch(/sm:order-none/)
  })

  it('shows no tools heading when the sheet has no tools', () => {
    renderSheet({ ...SHEET, tools: [] })
    expect(screen.queryByText('Tools for this build')).not.toBeInTheDocument()
    cleanup()
    renderSheet(SHEET)
    expect(screen.queryByText('Tools for this build')).not.toBeInTheDocument()
  })
})

describe('a sheet that is not ready', () => {

  const NOT_READY = { ...SHEET, all_measured: false, not_ready: ['Measure the space with a tape first.', 'Fix the problems in the design first.'], materials: [] }

  it('says so, with each reason, and shows nothing else', () => {
    renderSheet(NOT_READY)
    expect(screen.getByText('The shopping list for Bedroom closet is not ready yet.')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(NOT_READY.not_ready)
    expect(screen.queryByRole('region', { name: 'Materials' })).not.toBeInTheDocument()
    expect(screen.queryByText('All dimensions measured')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Revision/)).not.toBeInTheDocument()
  })

  it('shows no rows even when it is given some', () => {
    renderSheet({ ...NOT_READY, materials: SHEET.materials })
    expect(screen.queryByText('3/4 in board, birch')).not.toBeInTheDocument()
  })
})