// The four marks on the photo: where they are drawn, and moving them by drag and by key.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useState } from 'react'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

import CornerMarks from './CornerMarks'

const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, corners: null, created_on: '2026-12-30T10:00:00Z' }

// A back wall seen a little from the left: top left, top right, bottom right, bottom left.
const WALL = [[400, 200], [1600, 260], [1580, 1300], [420, 1400]]
const NAMES = ['Top left corner', 'Top right corner', 'Bottom right corner', 'Bottom left corner']

// Where the photo is drawn in these tests: at a quarter of its size, 100 px in from the
// left and 50 px down. So 1 px on the screen is 4 px of the photo.
const ON_SCREEN = { left: 100, top: 50, width: 512, height: 384 }

// Holds the corners the way a page would, so one move builds on the one before it.
function Holder({ start, onChange, onError }) {
  const [corners, setCorners] = useState(start)
  return (
    <CornerMarks
      photo={PHOTO}
      corners={corners}
      onChange={(next) => { setCorners(next); onChange(next) }}
      onError={onError}
    />
  )
}

// Renders the marks. rect is where the photo is on the screen. jsdom lays nothing out, so
// the tests say where it is.
function renderMarks({ start = WALL, rect = ON_SCREEN, onError } = {}) {
  const onChange = vi.fn()
  render(<Holder start={start} onChange={onChange} onError={onError} />)
  const frame = photoImage().parentElement
  frame.getBoundingClientRect = () => rect
  return onChange
}

const photoImage = () => screen.getByRole('img', { name: 'The photo this design was started from' })
const mark = (name) => screen.getByRole('button', { name })
const outline = () => document.querySelector('polygon')

beforeEach(() => {
  // jsdom has no pointer capture. In a browser it keeps a drag going outside the mark.
  Element.prototype.setPointerCapture = vi.fn()
})

afterEach(() => {
  cleanup()
  delete Element.prototype.setPointerCapture
})

describe('CornerMarks', () => {
  it('shows the photo with a mark for each corner, in the order they are kept', () => {
    renderMarks()

    expect(photoImage()).toHaveAttribute('src', PHOTO.url)
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(NAMES)
  })

  it('puts each mark at its share of the way across and down the photo', () => {
    renderMarks({ start: [[0, 0], [2048, 384], [1024, 1536], [512, 768]] })

    expect(mark('Top left corner')).toHaveStyle({ left: '0%', top: '0%' })
    expect(mark('Top right corner')).toHaveStyle({ left: '100%', top: '25%' })
    expect(mark('Bottom right corner')).toHaveStyle({ left: '50%', top: '100%' })
    expect(mark('Bottom left corner')).toHaveStyle({ left: '25%', top: '50%' })
  })

  it('draws a line round the marks in photo pixels', () => {
    renderMarks()

    expect(outline()).toHaveAttribute('points', '400,200 1600,260 1580,1300 420,1400')
    expect(outline().closest('svg')).toHaveAttribute('viewBox', '0 0 2048 1536')
  })

  it('sizes the frame to the shape of the photo', () => {
    // Twice as wide as it is tall.
    const wide = { ...PHOTO, px_width: 2000, px_height: 1000 }
    render(<CornerMarks photo={wide} corners={WALL} onChange={() => {}} />)

    // As wide as the space, or twice as wide as the space is tall, whichever is less.
    const frame = photoImage().parentElement
    expect(frame.style.width).toBe('min(100cqw, 200cqh)')
    expect(frame.style.height).toBe('min(100cqh, 50cqw)')
  })

  it('turns the line red while the marks do not make a wall', () => {
    renderMarks()
    expect(outline()).toHaveClass('stroke-accent')

    // The top left mark dragged far past the bottom right one.
    fireEvent.pointerDown(mark('Top left corner'), { clientX: 200, clientY: 100, pointerId: 1 })
    fireEvent.pointerMove(mark('Top left corner'), { clientX: 600, clientY: 420, pointerId: 1 })

    expect(outline()).toHaveClass('stroke-danger')
    expect(outline()).not.toHaveClass('stroke-accent')
  })

  describe('with the arrow keys', () => {
    it.each([
      ['ArrowLeft', [390, 200]],
      ['ArrowRight', [410, 200]],
      ['ArrowUp', [400, 190]],
      ['ArrowDown', [400, 210]],
    ])('%s moves the mark 10 pixels', (key, moved) => {
      const onChange = renderMarks()

      fireEvent.keyDown(mark('Top left corner'), { key })

      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith([moved, WALL[1], WALL[2], WALL[3]])
    })

    it('moves one pixel with Shift held', () => {
      const onChange = renderMarks()

      fireEvent.keyDown(mark('Bottom right corner'), { key: 'ArrowLeft', shiftKey: true })
      fireEvent.keyDown(mark('Bottom right corner'), { key: 'ArrowDown', shiftKey: true })

      expect(onChange).toHaveBeenLastCalledWith([WALL[0], WALL[1], [1579, 1301], WALL[3]])
    })

    it('moves only the mark that has the key press', () => {
      const onChange = renderMarks()

      fireEvent.keyDown(mark('Bottom left corner'), { key: 'ArrowRight' })

      expect(onChange).toHaveBeenCalledWith([WALL[0], WALL[1], WALL[2], [430, 1400]])
      expect(mark('Bottom left corner')).toHaveStyle({ left: `${430 / 2048 * 100}%` })
    })

    it('stops a mark at the edge of the photo', () => {
      const onChange = renderMarks({ start: [[4, 3], [2044, 3], [2044, 1533], [4, 1533]] })

      fireEvent.keyDown(mark('Top left corner'), { key: 'ArrowLeft' })
      fireEvent.keyDown(mark('Top left corner'), { key: 'ArrowUp' })
      fireEvent.keyDown(mark('Bottom right corner'), { key: 'ArrowRight' })
      fireEvent.keyDown(mark('Bottom right corner'), { key: 'ArrowDown' })

      expect(onChange).toHaveBeenLastCalledWith([[0, 0], [2044, 3], [2048, 1536], [4, 1533]])
    })

    it('keeps an arrow key from scrolling the page, and leaves other keys alone', () => {
      const onChange = renderMarks()

      // fireEvent gives false when the event's default was prevented.
      expect(fireEvent.keyDown(mark('Top left corner'), { key: 'ArrowDown' })).toBe(false)
      expect(fireEvent.keyDown(mark('Top left corner'), { key: 'Tab' })).toBe(true)
      expect(fireEvent.keyDown(mark('Top left corner'), { key: 'a' })).toBe(true)

      expect(onChange).toHaveBeenCalledTimes(1)
    })
  })

  describe('by dragging', () => {
    it('moves the mark to where the pointer goes on the photo', () => {
      const onChange = renderMarks()

      // The top left mark is at 400, 200 on the photo: 200, 100 on the screen.
      fireEvent.pointerDown(mark('Top left corner'), { clientX: 200, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(mark('Top left corner'), { clientX: 225, clientY: 150, pointerId: 1 })

      expect(onChange).toHaveBeenCalledWith([[500, 400], WALL[1], WALL[2], WALL[3]])
      expect(Element.prototype.setPointerCapture).toHaveBeenCalledWith(1)
    })

    it('does not move anything on the press alone', () => {
      const onChange = renderMarks()

      fireEvent.pointerDown(mark('Top left corner'), { clientX: 212, clientY: 91, pointerId: 1 })

      expect(onChange).not.toHaveBeenCalled()
    })

    it('keeps the mark as far from the pointer as it was when taken hold of', () => {
      const onChange = renderMarks()

      // Taken hold of 12 px right of the mark's middle and 9 px above it.
      fireEvent.pointerDown(mark('Top left corner'), { clientX: 212, clientY: 91, pointerId: 1 })
      fireEvent.pointerMove(mark('Top left corner'), { clientX: 237, clientY: 141, pointerId: 1 })

      expect(onChange).toHaveBeenCalledWith([[500, 400], WALL[1], WALL[2], WALL[3]])
    })

    it('follows the pointer move after move', () => {
      const onChange = renderMarks()

      fireEvent.pointerDown(mark('Top right corner'), { clientX: 500, clientY: 115, pointerId: 1 })
      fireEvent.pointerMove(mark('Top right corner'), { clientX: 490, clientY: 115, pointerId: 1 })
      fireEvent.pointerMove(mark('Top right corner'), { clientX: 480, clientY: 125, pointerId: 1 })

      expect(onChange).toHaveBeenCalledTimes(2)
      expect(onChange).toHaveBeenLastCalledWith([WALL[0], [1520, 300], WALL[2], WALL[3]])
    })

    it('stops the mark at the edge when the pointer leaves the photo', () => {
      const onChange = renderMarks()

      fireEvent.pointerDown(mark('Top left corner'), { clientX: 200, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(mark('Top left corner'), { clientX: 20, clientY: 10, pointerId: 1 })

      expect(onChange).toHaveBeenCalledWith([[0, 0], WALL[1], WALL[2], WALL[3]])
    })

    it.each([
      ['let go', 'pointerUp'],
      ['taken away by the browser', 'pointerCancel'],
    ])('stops following once the pointer is %s', (name, end) => {
      const onChange = renderMarks()

      fireEvent.pointerDown(mark('Top left corner'), { clientX: 200, clientY: 100, pointerId: 1 })
      fireEvent[end](mark('Top left corner'), { clientX: 200, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(mark('Top left corner'), { clientX: 300, clientY: 300, pointerId: 1 })

      expect(onChange).not.toHaveBeenCalled()
    })

    it('ignores a pointer that passes over a mark without pressing', () => {
      const onChange = renderMarks()

      fireEvent.pointerMove(mark('Top left corner'), { clientX: 300, clientY: 300, pointerId: 1 })

      expect(onChange).not.toHaveBeenCalled()
    })

    it('moves nothing while the photo has no size on the screen', () => {
      const onChange = renderMarks({ rect: { left: 0, top: 0, width: 0, height: 0 } })

      fireEvent.pointerDown(mark('Top left corner'), { clientX: 200, clientY: 100, pointerId: 1 })
      fireEvent.pointerMove(mark('Top left corner'), { clientX: 225, clientY: 150, pointerId: 1 })

      expect(onChange).not.toHaveBeenCalled()
    })
  })

  it('says when the photo does not load', () => {
    const onError = vi.fn()
    renderMarks({ onError })

    fireEvent.error(photoImage())

    expect(onError).toHaveBeenCalledTimes(1)
  })
})