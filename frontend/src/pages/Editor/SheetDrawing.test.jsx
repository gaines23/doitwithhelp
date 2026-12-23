// The drawing of one sheet. In the editor a board can be clicked to select its part; on the
// cut list page it is only a picture.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

import SheetDrawing from './SheetDrawing.jsx'
import fixtures from '../../engine/fixtures/sheets.json'

const [SHEET] = fixtures.cases.find((c) => c.name.startsWith('ten boards on two sheets')).result.sheets
// The group a board's rectangle and name are in, found by the board's <title>.
const boardOf = (label) => [...document.querySelectorAll('svg g')].find((group) => group.querySelector('title')?.textContent === label)

afterEach(cleanup)

describe('SheetDrawing', () => {
  it('draws the sheet with a rectangle for each board', () => {
    const { container } = render(<SheetDrawing sheet={SHEET} />)
    expect(screen.getByRole('img', { name: 'Drawing of sheet 1' })).toBeInTheDocument()
    // One rectangle for the sheet, then one for each board.
    expect(container.querySelectorAll('rect')).toHaveLength(1 + SHEET.boards.length)
    expect(SHEET.boards.map((board) => board.label)).toEqual(['Panel 1', 'Panel 2', 'Shelf 5', 'Shelf 6', 'Toe kick 1'])
  })

  it('draws to scale: the sheet is the picture\'s frame and each board sits where the plan puts it', () => {
    render(<SheetDrawing sheet={SHEET} />)
    expect(screen.getByRole('img', { name: 'Drawing of sheet 1' })).toHaveAttribute('viewBox', '0 0 3072 1536')
    const place = (label) => {
      const rect = boardOf(label).querySelector('rect')
      return ['x', 'y', 'width', 'height'].map((name) => Number(rect.getAttribute(name)))
    }
    // Panel 2 is the second strip: one board and one saw cut down from the top.
    expect(place('Panel 1')).toEqual([0, 0, 2664, 448])
    expect(place('Panel 2')).toEqual([0, 452, 2664, 448])
    // Shelf 6 comes after Shelf 5 and a saw cut along the third strip.
    expect(place('Shelf 6')).toEqual([2308, 904, 696, 448])
    expect(boardOf('Panel 2').querySelector('text')).toHaveTextContent('Panel 2')
  })

  it('selects a board\'s row when the board is clicked, given onSelect', () => {
    const onSelect = vi.fn()
    render(<SheetDrawing sheet={SHEET} onSelect={onSelect} />)
    fireEvent.click(boardOf('Panel 2'))
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith('panel-2')
    expect(boardOf('Panel 2')).toHaveClass('cursor-pointer')
  })

  it('is only a picture without onSelect: a click does nothing and no board looks clickable', () => {
    const { container } = render(<SheetDrawing sheet={SHEET} />)
    // A click must not fail for want of a handler. React reports an error thrown inside a
    // click handler to the window, so that is where to listen for one.
    const errors = []
    const onError = (event) => { errors.push(event.message); event.preventDefault() }
    window.addEventListener('error', onError)
    fireEvent.click(boardOf('Panel 2'))
    window.removeEventListener('error', onError)
    expect(errors).toEqual([])
    expect(container.querySelector('.cursor-pointer')).toBeNull()
    expect(container.querySelector('.group')).toBeNull()
  })

  it('draws a name that nearly fits a little smaller, and leaves out one that is too small to read', () => {
    const board = (row, label, length, width, y) => ({ row, label, strip: 'A', x: 0, y, length, width })
    const boards = [
      board('shelf-1', 'Shelf 1', 1000, 448, 0),       // room to spare: the full 3 in
      board('kick-1', 'Toe kick 1', 560, 112, 500),    // ten letters in 17 1/2 in: a little smaller
      board('rail-1', 'Rail 1', 560, 96, 700),         // a 3 in strip: smaller, to fit its height
      board('rail-2', 'Rail 2', 560, 64, 900),         // a 2 in strip: too small to read
      board('shelf-2', 'Shelf 2', 200, 448, 1000),     // too short for its name
    ]
    render(<SheetDrawing sheet={{ ...SHEET, boards }} />)
    const size = (label) => { const text = boardOf(label).querySelector('text'); return text ? Number(text.getAttribute('font-size')) : null }
    expect(size('Shelf 1')).toBe(96)
    expect(size('Toe kick 1')).toBeCloseTo(560 / 6, 5)
    expect(size('Rail 1')).toBeCloseTo(96 / 1.15, 5)
    expect(size('Rail 2')).toBeNull()
    expect(size('Shelf 2')).toBeNull()
  })

  it('marks the selected board', () => {
    render(<SheetDrawing sheet={SHEET} selected="shelf-5" onSelect={() => {}} />)
    expect(boardOf('Shelf 5').querySelector('rect')).toHaveClass('fill-accent')
    expect(boardOf('Panel 1').querySelector('rect')).not.toHaveClass('fill-accent')
  })
})
