// Lengths are stored as integers in units of 1/32 inch. Convert at the display edge only.
export const UNITS_PER_INCH = 32

// Rounds half up. The Python equivalent is math.floor(x + 0.5). Engine code must not use Math.round or Python's round().
export function roundHalfUp(x) {
  return Math.floor(x + 0.5)
}

// Inches to stored units, rounded to the nearest whole 1/32".
export function toUnits(inches) {
  return roundHalfUp(inches * UNITS_PER_INCH)
}

export function toInches(units) {
  return units / UNITS_PER_INCH
}
