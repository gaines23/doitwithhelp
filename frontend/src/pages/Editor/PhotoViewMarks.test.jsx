// Marking the back wall on the photo, in the Photo view: starting, saving, giving up, and
// removing the marks. The marks themselves are tested in CornerMarks.test.jsx.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import { theme } from '../../ui/theme.jsx'
import PhotoView from './PhotoView'

const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, corners: null, created_on: '2026-12-30T10:00:00Z' }

// Where the marks start on that photo when it has none.
const START = [[512, 384], [1536, 384], [1536, 1152], [512, 1152]]
// A back wall seen a little from the left: top left, top right, bottom right, bottom left.
const WALL = [[400, 200], [1600, 260], [1580, 1300], [420, 1400]]
const MARKED = { ...PHOTO, corners: WALL }

const NAMES = ['Top left corner', 'Top right corner', 'Bottom right corner', 'Bottom left corner']
const HOW_TO_MARK = 'Drag each mark onto a corner of the back wall. The arrow keys move a mark too.'
const NOT_A_WALL = "The marks don't make the shape of a wall yet. Put one on each corner of the back wall."

function view(photo, onSaveCorners) {
  return (
    <ThemeProvider theme={theme}>
      <PhotoView photo={photo} onSaveCorners={onSaveCorners}>
        <p>The 3D scene</p>
      </PhotoView>
    </ThemeProvider>
  )
}

// Renders the view and switches it to the photo. Gives back what saves the marks, and a
// way to give the view another photo.
function openPhoto(photo = PHOTO, onSaveCorners = vi.fn(async () => {})) {
  const { rerender } = render(view(photo, onSaveCorners))
  press('Photo')
  return { onSaveCorners, show: (next) => rerender(view(next, onSaveCorners)) }
}

const press = (name) => fireEvent.click(screen.getByRole('button', { name }))
const button = (name) => screen.queryByRole('button', { name })
const photoImage = () => screen.queryByRole('img', { name: 'The photo this design was started from' })
const marks = () => NAMES.map((name) => button(name)).filter(Boolean)
const outline = () => document.querySelector('polygon')
// Where the marks are, as the line round them is drawn.
const markedAt = (corners) => corners.map(([x, y]) => `${x},${y}`).join(' ')

// A promise the test settles by hand, to look at the view while a save is on its way.
function later() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

beforeEach(() => {
  // jsdom has no pointer capture. In a browser it keeps a drag going outside the mark.
  Element.prototype.setPointerCapture = vi.fn()
})

afterEach(() => {
  cleanup()
  delete Element.prototype.setPointerCapture
})

describe('marking the back wall in the photo view', () => {
  it('offers to mark the wall on the photo, and not on the 3D design', () => {
    render(view(PHOTO, vi.fn()))
    expect(button('Mark the back wall')).not.toBeInTheDocument()

    press('Photo')

    expect(button('Mark the back wall')).toBeInTheDocument()
    expect(marks()).toHaveLength(0)
  })

  it('offers nothing when there is no way to save marks', () => {
    render(view(PHOTO, undefined))
    press('Photo')

    expect(photoImage()).toBeInTheDocument()
    expect(button('Mark the back wall')).not.toBeInTheDocument()
  })

  it('starts with four marks a quarter of the way in, and says what to do', () => {
    openPhoto()

    press('Mark the back wall')

    expect(marks()).toHaveLength(4)
    expect(outline()).toHaveAttribute('points', markedAt(START))
    expect(screen.getByRole('status')).toHaveTextContent(HOW_TO_MARK)
    expect(photoImage()).toHaveAttribute('src', PHOTO.url)
    expect(button('Mark the back wall')).not.toBeInTheDocument()
    // Nothing is saved yet, so there is nothing to remove.
    expect(button('Remove marks')).not.toBeInTheDocument()
  })

  it('starts from the marks a photo already has', () => {
    openPhoto(MARKED)

    press('Change the back wall marks')

    expect(outline()).toHaveAttribute('points', markedAt(WALL))
    expect(button('Remove marks')).toBeInTheDocument()
  })

  it('saves the marks as they were moved, and goes back to the plain photo', async () => {
    const { onSaveCorners } = openPhoto()
    press('Mark the back wall')
    fireEvent.keyDown(button('Top left corner'), { key: 'ArrowRight' })
    fireEvent.keyDown(button('Bottom right corner'), { key: 'ArrowUp' })

    press('Save marks')

    expect(onSaveCorners).toHaveBeenCalledTimes(1)
    expect(onSaveCorners).toHaveBeenCalledWith([[522, 384], [1536, 384], [1536, 1142], [512, 1152]])
    expect(await screen.findByRole('button', { name: 'Mark the back wall' })).toBeInTheDocument()
    expect(marks()).toHaveLength(0)
    expect(photoImage()).toBeInTheDocument()
  })

  it('holds its buttons while the save is on its way', async () => {
    const saving = later()
    openPhoto(MARKED, vi.fn(() => saving.promise))
    press('Change the back wall marks')

    press('Save marks')

    expect(button('Save marks')).toBeDisabled()
    expect(button('Cancel')).toBeDisabled()
    expect(button('Remove marks')).toBeDisabled()

    saving.resolve()
    expect(await screen.findByRole('button', { name: 'Change the back wall marks' })).toBeInTheDocument()
  })

  it('gives up without saving, and forgets the marks that were moved', () => {
    const { onSaveCorners } = openPhoto(MARKED)
    press('Change the back wall marks')
    fireEvent.keyDown(button('Top left corner'), { key: 'ArrowRight' })
    expect(outline()).not.toHaveAttribute('points', markedAt(WALL))

    press('Cancel')

    expect(onSaveCorners).not.toHaveBeenCalled()
    expect(marks()).toHaveLength(0)

    press('Change the back wall marks')
    expect(outline()).toHaveAttribute('points', markedAt(WALL))
  })

  it('removes the saved marks', async () => {
    const { onSaveCorners } = openPhoto(MARKED)
    press('Change the back wall marks')

    press('Remove marks')

    expect(onSaveCorners).toHaveBeenCalledWith(null)
    await screen.findByRole('button', { name: 'Change the back wall marks' })
    expect(marks()).toHaveLength(0)
  })

  it('will not save marks that do not make a wall, and says why', () => {
    const { onSaveCorners } = openPhoto()
    press('Mark the back wall')
    // The photo drawn at a quarter of its size. The top left mark is then at 128, 96 on
    // the screen, and is dragged far past the bottom right one.
    photoImage().parentElement.getBoundingClientRect = () => ({ left: 0, top: 0, width: 512, height: 384 })
    fireEvent.pointerDown(button('Top left corner'), { clientX: 128, clientY: 96, pointerId: 1 })
    fireEvent.pointerMove(button('Top left corner'), { clientX: 500, clientY: 370, pointerId: 1 })
    fireEvent.pointerUp(button('Top left corner'), { clientX: 500, clientY: 370, pointerId: 1 })

    expect(button('Save marks')).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(NOT_A_WALL)
    press('Save marks')
    expect(onSaveCorners).not.toHaveBeenCalled()

    // Dragged back, the marks can be saved again.
    fireEvent.pointerDown(button('Top left corner'), { clientX: 500, clientY: 370, pointerId: 1 })
    fireEvent.pointerMove(button('Top left corner'), { clientX: 128, clientY: 96, pointerId: 1 })

    expect(button('Save marks')).toBeEnabled()
    expect(screen.getByRole('status')).toHaveTextContent(HOW_TO_MARK)
  })

  it('shows what the server said when it refuses the marks, and keeps them to try again', async () => {
    const refused = "Those corners don't make the shape of a wall. Put one on each corner of the back wall."
    const again = later()
    const onSaveCorners = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('Bad Request'), { status: 400, body: { corners: refused } }))
      .mockReturnValueOnce(again.promise)
    openPhoto(PHOTO, onSaveCorners)
    press('Mark the back wall')
    fireEvent.keyDown(button('Top left corner'), { key: 'ArrowRight' })

    press('Save marks')

    expect(await screen.findByRole('alert')).toHaveTextContent(refused)
    expect(outline()).toHaveAttribute('points', markedAt([[522, 384], START[1], START[2], START[3]]))
    expect(button('Save marks')).toBeEnabled()

    press('Save marks')

    // The message goes as soon as the second try starts.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    again.resolve()
    expect(await screen.findByRole('button', { name: 'Mark the back wall' })).toBeInTheDocument()
    expect(onSaveCorners).toHaveBeenCalledTimes(2)
  })

  it('says to check the connection when the save does not get through', async () => {
    openPhoto(PHOTO, vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    press('Mark the back wall')

    press('Save marks')

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save the marks. Check your connection and try again.")
    expect(marks()).toHaveLength(4)
  })

  it('clears the message when marking is given up', async () => {
    openPhoto(PHOTO, vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    press('Mark the back wall')
    press('Save marks')
    await screen.findByRole('alert')

    press('Cancel')
    press('Mark the back wall')

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the marks being moved while the 3D design is looked at', () => {
    openPhoto()
    press('Mark the back wall')
    fireEvent.keyDown(button('Top left corner'), { key: 'ArrowRight' })

    press('3D design')
    expect(marks()).toHaveLength(0)
    expect(button('Save marks')).not.toBeInTheDocument()

    press('Photo')
    expect(outline()).toHaveAttribute('points', markedAt([[522, 384], START[1], START[2], START[3]]))
  })

  it('drops marks being moved on a photo that has been replaced', () => {
    const { show } = openPhoto()
    press('Mark the back wall')
    fireEvent.keyDown(button('Top left corner'), { key: 'ArrowRight' })

    show({ ...PHOTO, url: '/api/designs/7/photo/?v=4', px_width: 300, px_height: 400 })

    expect(marks()).toHaveLength(0)
    expect(photoImage()).toHaveAttribute('src', '/api/designs/7/photo/?v=4')

    press('Mark the back wall')
    expect(outline()).toHaveAttribute('points', markedAt([[75, 100], [225, 100], [225, 300], [75, 300]]))
  })

  it('says so when the photo stops loading while it is being marked', () => {
    openPhoto()
    press('Mark the back wall')

    fireEvent.error(photoImage())

    expect(screen.getByRole('alert')).toHaveTextContent("The photo couldn't be loaded.")
    expect(marks()).toHaveLength(0)
    expect(button('Save marks')).not.toBeInTheDocument()
    expect(button('Mark the back wall')).not.toBeInTheDocument()
  })
})