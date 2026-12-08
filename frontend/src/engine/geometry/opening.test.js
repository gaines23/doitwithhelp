import { describe, expect, it } from 'vitest'
import { openingRange } from './opening.js'

const W = 72 * 32
const s = { returnGuess: 120 }   // 3 3/4 in
const measured = (value) => ({ value, source: 'measured' })
const zone = (opening) => ({ width: { value: W, source: 'entered' }, ...(opening === undefined ? {} : { opening }) })

describe('openingRange', () => {
  it('takes each edge from the return wall measured on that side', () => {
    expect(openingRange(zone({ left: measured(96), right: measured(160) }), s)).toEqual({
      x0: 96, x1: W - 160, top: null, leftMeasured: true, rightMeasured: true,
    })
  })

  it('uses the guess on both sides when nothing is known about the opening', () => {
    const guessed = { x0: 120, x1: W - 120, top: null, leftMeasured: false, rightMeasured: false }
    expect(openingRange(zone(), s)).toEqual(guessed)
    expect(openingRange(zone({}), s)).toEqual(guessed)
    expect(openingRange(zone(null), s)).toEqual(guessed)
  })

  it('uses the guess for a return wall with no size yet, and does not call it measured', () => {
    const empty = { value: null, source: null }
    expect(openingRange(zone({ left: empty, right: measured(160) }), s)).toEqual({
      x0: 120, x1: W - 160, top: null, leftMeasured: false, rightMeasured: true,
    })
    expect(openingRange(zone({ left: measured(96) }), s)).toMatchObject({ x1: W - 120, leftMeasured: true, rightMeasured: false })
  })

  it('keeps a size that was typed in or estimated, but does not call it measured', () => {
    const opening = { left: { value: 96, source: 'entered' }, right: { value: 160, source: 'estimated' } }
    expect(openingRange(zone(opening), s)).toEqual({
      x0: 96, x1: W - 160, top: null, leftMeasured: false, rightMeasured: false,
    })
  })

  it('takes 0 as a real size: the opening starts flush with the side wall', () => {
    expect(openingRange(zone({ left: measured(0), right: measured(0) }), s)).toEqual({
      x0: 0, x1: W, top: null, leftMeasured: true, rightMeasured: true,
    })
  })

  it('gives the height of the opening, or null when it has none', () => {
    expect(openingRange(zone({ height: measured(2560) }), s).top).toBe(2560)
    expect(openingRange(zone({ height: { value: null, source: null } }), s).top).toBeNull()
  })

  it('reads the guess from the settings it is given', () => {
    expect(openingRange(zone(), { returnGuess: 64 })).toMatchObject({ x0: 64, x1: W - 64 })
  })

  it('leaves the zone it was given unchanged', () => {
    const given = zone({ left: measured(96) })
    const before = JSON.stringify(given)
    openingRange(given, s)
    expect(JSON.stringify(given)).toBe(before)
  })
})
