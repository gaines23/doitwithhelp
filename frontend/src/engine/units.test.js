import { describe, expect, it } from 'vitest'
import { UNITS_PER_INCH, toInches, toUnits } from './units'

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
