import { describe, expect, it } from 'vitest'
import { UNITS_PER_INCH, roundHalfUp, toInches, toUnits, validateDoors, validateZone } from './schema.js'
import doorFixtures from './fixtures/doors.json'
import zoneFixtures from './fixtures/zone.json'

describe('units', () => {
  it('stores lengths in 1/32 inch', () => {
    expect(UNITS_PER_INCH).toBe(32)
  })

  it('converts inches to units', () => {
    expect(toUnits(1)).toBe(32)
    expect(toUnits(0.5)).toBe(16)
  })

  it('rounds to a whole number of units', () => {
    expect(Number.isInteger(toUnits(1 / 64))).toBe(true)
  })

  it('converts units to inches', () => {
    expect(toInches(48)).toBe(1.5)
  })
})

describe('roundHalfUp', () => {
  it('rounds a positive half up', () => {
    expect(roundHalfUp(2.5)).toBe(3)
  })

  it('rounds a negative half toward positive infinity', () => {
    expect(roundHalfUp(-2.5)).toBe(-2)
  })

  it('uses floor(x + 0.5) at float edge cases', () => {
    // This case exists so nobody replaces the helper with the built-in JS round,
    // which returns 0 here. A Python port using math.floor(x + 0.5) returns 1 too.
    expect(roundHalfUp(0.49999999999999994)).toBe(1)
  })
})

// The same cases run in backend designs/test_zone.py, so both sides agree on the shape.
describe('validateZone', () => {
  it.each(zoneFixtures.cases)('$name', ({ zone, errors }) => {
    const paths = validateZone(zone).map((e) => e.path).sort()
    expect(paths).toEqual([...errors].sort())
  })
})

// The same cases run in backend designs/test_doors.py, so both sides agree on the shape.
describe('validateDoors', () => {
  it.each(doorFixtures.cases)('$name', ({ doors, errors }) => {
    const paths = validateDoors(doors).map((e) => e.path).sort()
    expect(paths).toEqual([...errors].sort())
  })
})
