// Lengths are stored as integers in units of 1/32 inch. Convert at the display edge only.
export const UNITS_PER_INCH = 32

// Inches to stored units, rounded to the nearest whole 1/32".
export function toUnits(inches) {
  return Math.round(inches * UNITS_PER_INCH)
}

export function toInches(units) {
  return units / UNITS_PER_INCH
}
