// The reducer's "photo" action: the design's photo as the server now has it, after the
// marks on it were saved or removed. The photo is no part of an undo step.
import { describe, expect, it } from 'vitest'

import { designReducer, initialState } from './designReducer.jsx'

const size = (n) => ({ value: n * 32, source: 'entered' })
const WALL = [[400, 200], [1600, 260], [1580, 1300], [420, 1400]]
const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, corners: null, created_on: '2026-12-30T10:00:00Z' }
const MARKED = { ...PHOTO, corners: WALL }

// The state after a design with a photo loads.
function loaded() {
  const design = {
    id: 7,
    version: 3,
    name: 'Hall closet',
    description: '',
    zone: { width: size(72), height: size(96), depth: size(24) },
    parts: [],
    doors: {},
    finish: {},
    photo: PHOTO,
  }
  return designReducer(initialState, { type: 'loaded', design })
}

// Runs the actions in order.
const run = (state, ...actions) => actions.reduce(designReducer, state)
const setHeight = (n) => ({ type: 'setIn', section: 'zone', key: 'height', value: size(n), group: 'zone.height' })
const commit = { type: 'commit' }
const marked = { type: 'photo', id: 7, photo: MARKED }

describe('the photo action', () => {
  it('puts the photo on the design and changes nothing else', () => {
    const before = loaded()

    const after = designReducer(before, marked)

    expect(after.design).toEqual({ ...before.design, photo: MARKED })
    expect(after.design.zone).toBe(before.design.zone)
    expect(after.design.parts).toBe(before.design.parts)
  })

  it('adds no undo step, and leaves the steps there are', () => {
    const edited = run(loaded(), setHeight(90), commit, setHeight(84), commit, { type: 'undo' })
    expect(edited.past).toHaveLength(1)
    expect(edited.future).toHaveLength(1)

    const after = designReducer(edited, marked)

    expect(after.past).toBe(edited.past)
    expect(after.future).toBe(edited.future)
  })

  it('is not taken back by an undo, or put back by a redo', () => {
    const state = run(loaded(), setHeight(90), commit, marked)

    const undone = designReducer(state, { type: 'undo' })
    expect(undone.design.zone.height.value).toBe(96 * 32)
    expect(undone.design.photo).toEqual(MARKED)

    const removed = designReducer(undone, { type: 'photo', id: 7, photo: PHOTO })
    const redone = designReducer(removed, { type: 'redo' })
    expect(redone.design.zone.height.value).toBe(90 * 32)
    expect(redone.design.photo).toEqual(PHOTO)
  })

  it('is not undone by restoring a saved copy', () => {
    const state = designReducer(loaded(), marked)
    const snapshot = { zone: { width: size(60), height: size(96), depth: size(24) }, doors: {}, finish: {}, parts: [] }

    const restored = designReducer(state, { type: 'restore', snapshot })

    expect(restored.design.zone.width.value).toBe(60 * 32)
    expect(restored.design.photo).toEqual(MARKED)
  })

  it('takes null for a photo that has gone', () => {
    expect(designReducer(loaded(), { type: 'photo', id: 7, photo: null }).design.photo).toBeNull()
  })

  // A save can come back after another design has been opened in the same editor.
  it('ignores the photo of a design that is not the one open', () => {
    const state = loaded()

    expect(designReducer(state, { type: 'photo', id: 8, photo: MARKED })).toBe(state)
  })

  it('ignores a photo that arrives before any design has loaded', () => {
    expect(designReducer(initialState, marked)).toBe(initialState)
  })
})