// The boxes ticked on the instructions of a design: their keys, which lines get a box, and
// how the ticks are remembered in the browser.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { loadTicks, saveTicks, taskLines, tickKey, watchTicks } from './ticks'

const STORE = 'diwh-instructions-ticks-7'

// A step of the sheet made by hand, with a line of every kind.
const STEP = {
  n: 2,
  id: 'rail-1',
  caption: 'Hold it against the wall.',
  before: ['Drill it first.'],
  meets: ['Its left end meets Panel 1.'],
  checks: ['Check that it is level.'],
  studs: ['Screw it into the studs.', 'Put 1 screw into each stud.', 'Use this screw: a wall screw.'],
  fix: ['Drive 2 screws into Panel 1.', 'Use this screw in the pocket holes: a pocket screw.'],
  notes: ['A note.'],
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('tickKey', () => {
  it('is the id of the board of the step, where the board is, and the words of the line', () => {
    expect(tickKey({ id: 'shelf-1', place: '0,960,1128,1152,0,448' }, 'Check that it is level.')).toBe('shelf-1@0,960,1128,1152,0,448|Check that it is level.')
  })

  it('is the id and the words for a step that does not say where its board is', () => {
    expect(tickKey({ id: 'shelf-1' }, 'Check that it is level.')).toBe('shelf-1|Check that it is level.')
    expect(tickKey({ id: 'shelf-1', place: '' }, 'Check that it is level.')).toBe('shelf-1|Check that it is level.')
  })

  it('differs for one line on two boards, for two lines on one board, and for one board in two places', () => {
    const keys = [
      tickKey({ id: 'shelf-1', place: '0,960,1128,1152,0,448' }, 'Check that it is level.'),
      tickKey({ id: 'shelf-2', place: '0,960,1128,1152,0,448' }, 'Check that it is level.'),
      tickKey({ id: 'shelf-1', place: '0,960,1128,1152,0,448' }, 'Check that it sits flat.'),
      // The same shelf moved up 2 in: what was ticked on it is to do again.
      tickKey({ id: 'shelf-1', place: '0,960,1192,1216,0,448' }, 'Check that it is level.'),
    ]
    expect(new Set(keys).size).toBe(4)
  })
})

describe('taskLines', () => {
  it('gives a box to what is done before, where the board goes, the checks, the wall screws and what fixes it, in the order read', () => {
    expect(taskLines(STEP)).toEqual([
      'Drill it first.',
      'Hold it against the wall.',
      'Check that it is level.',
      'Screw it into the studs.', 'Put 1 screw into each stud.', 'Use this screw: a wall screw.',
      'Drive 2 screws into Panel 1.', 'Use this screw in the pocket holes: a pocket screw.',
    ])
  })

  it('gives none to what the board meets, nor to its notes', () => {
    expect(taskLines(STEP)).not.toContain('Its left end meets Panel 1.')
    expect(taskLines(STEP)).not.toContain('A note.')
  })

  it('gives none to the lines in `info`, which only say more about the line before them', () => {
    const info = ['Put 1 screw into each stud.', 'Use this screw: a wall screw.', 'Use this screw in the pocket holes: a pocket screw.']
    expect(taskLines({ ...STEP, info })).toEqual(['Drill it first.', 'Hold it against the wall.', 'Check that it is level.', 'Screw it into the studs.', 'Drive 2 screws into Panel 1.'])
  })

  it('gives the caption a box when the step has nothing else', () => {
    expect(taskLines({ caption: 'Put it up.', meets: [], checks: [], studs: [], notes: [] })).toEqual(['Put it up.'])
  })

  it('leaves the step unchanged', () => {
    const was = JSON.stringify(STEP)
    taskLines(STEP).push('changed')
    expect(JSON.stringify(STEP)).toBe(was)
  })
})

describe('the ticks remembered in the browser', () => {
  it('has none for a design nothing was ticked on', () => {
    expect(loadTicks('7')).toEqual([])
  })

  it('gives back what was saved, for that design only', () => {
    saveTicks('7', ['shelf-1|Put it up.', 'rod-1|Hang it.'])
    expect(loadTicks('7')).toEqual(['shelf-1|Put it up.', 'rod-1|Hang it.'])
    expect(loadTicks('8')).toEqual([])
    expect(localStorage.getItem(STORE)).toBe('["shelf-1|Put it up.","rod-1|Hang it."]')
    // A design id that starts like another's is another design.
    expect(loadTicks('77')).toEqual([])
  })

  it('keeps the latest save, and forgets the design when nothing is ticked', () => {
    saveTicks('7', ['a|b'])
    saveTicks('7', ['c|d'])
    expect(loadTicks('7')).toEqual(['c|d'])
    saveTicks('7', [])
    expect(localStorage.getItem(STORE)).toBeNull()
    expect(localStorage).toHaveLength(0)
  })

  it('has none when what is stored is not a list of text, and keeps only the text of a list', () => {
    for (const stored of ['not json', '{"a":1}', '"text"', '7', 'null']) {
      localStorage.setItem(STORE, stored)
      expect(loadTicks('7'), stored).toEqual([])
    }
    localStorage.setItem(STORE, '["a|b", 3, null, ["c"], "d|e"]')
    expect(loadTicks('7')).toEqual(['a|b', 'd|e'])
  })

  it('takes an address written with a zero in front as the same design', () => {
    saveTicks('07', ['a|b'])
    expect(localStorage.getItem(STORE)).toBe('["a|b"]')
    expect(loadTicks('7')).toEqual(['a|b'])
    expect(loadTicks('07')).toEqual(['a|b'])
  })

  it('has none, and fails nothing, where the browser lets nothing be read or kept', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked') })
    expect(loadTicks('7')).toEqual([])
    expect(() => saveTicks('7', ['a|b'])).not.toThrow()
    expect(() => saveTicks('7', [])).not.toThrow()
  })
})

describe('watchTicks', () => {
  const change = (key) => window.dispatchEvent(new StorageEvent('storage', { key }))

  it('calls back when another tab changes the ticks of the design, or clears everything', () => {
    const onChange = vi.fn()
    const stop = watchTicks('7', onChange)
    change(STORE)
    expect(onChange).toHaveBeenCalledTimes(1)
    // A key of null is what a browser sends when everything kept is cleared.
    change(null)
    expect(onChange).toHaveBeenCalledTimes(2)
    stop()
  })

  it('does not call back for another design, or for anything else kept in the browser', () => {
    const onChange = vi.fn()
    const stop = watchTicks('7', onChange)
    change('diwh-instructions-ticks-8')
    change('diwh-instructions-ticks-77')
    change('diwh-scene-motion')
    expect(onChange).not.toHaveBeenCalled()
    stop()
  })

  it('stops when the function it gives back is called', () => {
    const onChange = vi.fn()
    watchTicks('7', onChange)()
    change(STORE)
    expect(onChange).not.toHaveBeenCalled()
  })
})