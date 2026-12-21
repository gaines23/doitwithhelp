import { describe, expect, it } from 'vitest'
import { UNITS_PER_INCH, lengthText, roundHalfUp, toInches, toUnits, validateDoors, validateParts, validateZone } from './schema.js'
import doorFixtures from './fixtures/doors.json'
import partFixtures from './fixtures/parts.json'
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

describe('lengthText', () => {
  it('writes a stored length the way a tape reads it, with its unit', () => {
    expect(lengthText(960)).toBe('30 in')
    expect(lengthText(696)).toBe('21 3/4 in')
    expect(lengthText(42)).toBe('1 5/16 in')
    expect(lengthText(24)).toBe('3/4 in')
    expect(lengthText(2616)).toBe('81 3/4 in')
  })

  it('writes the fraction in lowest terms', () => {
    expect(lengthText(16)).toBe('1/2 in')
    expect(lengthText(8)).toBe('1/4 in')
    expect(lengthText(4)).toBe('1/8 in')
    expect(lengthText(2)).toBe('1/16 in')
    expect(lengthText(1)).toBe('1/32 in')
    expect(lengthText(33)).toBe('1 1/32 in')
    expect(lengthText(63)).toBe('1 31/32 in')
  })

  it('writes zero and whole inches with no fraction', () => {
    expect(lengthText(0)).toBe('0 in')
    expect(lengthText(32)).toBe('1 in')
    expect(lengthText(3072)).toBe('96 in')
  })

  it('reads back to the same length, in lowest terms, for every length up to 10 in', () => {
    for (let units = 0; units <= 320; units += 1) {
      const text = lengthText(units)
      const parts = text.replace(' in', '').split(' ')
      const inches = Number(parts.find((part) => !part.includes('/')) ?? 0)
      const [top, bottom] = (parts.find((part) => part.includes('/')) ?? '0/1').split('/').map(Number)
      expect(inches * 32 + top * (32 / bottom), text).toBe(units)
      // With 32 underneath, lowest terms means an odd number on top.
      expect(top === 0 || top % 2 === 1, text).toBe(true)
    }
  })

  it('refuses anything that is not a whole number of units, zero or more', () => {
    for (const bad of [-1, 1.5, NaN, Infinity, '960', null, undefined, true, [960], 2 ** 53]) {
      expect(() => lengthText(bad), String(bad)).toThrow(TypeError)
    }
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

// No backend check yet: the server stores parts as it is given them.
describe('validateParts', () => {
  it.each(partFixtures.cases)('$name', ({ parts, errors }) => {
    const paths = validateParts(parts).map((e) => e.path).sort()
    expect(paths).toEqual([...errors].sort())
  })

  // JSON has no way to write an empty slot, so this one is not a fixture case.
  it('reports an empty slot in the list', () => {
    const parts = [{ id: 'kick-1', type: 'kick', x0: 0, x1: 560, h: 112, z: 372 }]
    parts[2] = { id: 'kick-2', type: 'kick', x0: 600, x1: 900, h: 112, z: 372 }
    expect(validateParts(parts)).toEqual([{ path: '1', message: 'Must be an object.' }])
  })

  it('says whether a length may be zero', () => {
    const panel = { id: 'panel-1', type: 'panel', x: -1, h: 0, z: 0, d: 448 }
    expect(validateParts([panel])).toEqual([
      { path: '0.x', message: 'Must be a whole number of 1/32 inch, zero or more.' },
      { path: '0.h', message: 'Must be a positive whole number of 1/32 inch.' },
    ])
  })
})
