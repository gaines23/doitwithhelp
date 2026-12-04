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

// ---------------------------------------------------------------------------
// Zone shape. Checks structure only, never buildability: a design that can't be
// built must still save. Kept in step with backend designs/zone.py through the
// shared cases in fixtures/zone.json.
// ---------------------------------------------------------------------------

export const ZONE_DIMENSIONS = ['width', 'height', 'depth']
export const ZONE_SOURCES = ['estimated', 'entered', 'measured']
const ZONE_KEYS = [...ZONE_DIMENSIONS, 'obstacles', 'studs']
const DIMENSION_KEYS = ['value', 'source']

function isPlainObject(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x)
}

// Returns a list of { path, message }. An empty list means the zone is valid.
// Paths are dotted, e.g. "width.value"; "" means the zone itself.
export function validateZone(zone) {
  if (!isPlainObject(zone)) return [{ path: '', message: 'Must be an object.' }]

  const errors = []
  for (const key of Object.keys(zone)) {
    if (!ZONE_KEYS.includes(key)) errors.push({ path: key, message: 'Unknown field.' })
  }

  for (const dim of ZONE_DIMENSIONS) {
    if (dim in zone) errors.push(...validateDimension(dim, zone[dim]))
  }

  // Obstacle and stud shapes are defined with the Check and measure step.
  if ('obstacles' in zone && !Array.isArray(zone.obstacles)) {
    errors.push({ path: 'obstacles', message: 'Must be a list.' })
  }
  if ('studs' in zone && !isPlainObject(zone.studs)) {
    errors.push({ path: 'studs', message: 'Must be an object.' })
  }
  return errors
}

// { value, source }: value is a positive integer in 1/32" or null when not entered yet,
// and source is null exactly when value is null.
function validateDimension(dim, d) {
  if (!isPlainObject(d)) return [{ path: dim, message: 'Must be an object with value and source.' }]

  const errors = []
  for (const key of Object.keys(d)) {
    if (!DIMENSION_KEYS.includes(key)) errors.push({ path: `${dim}.${key}`, message: 'Unknown field.' })
  }

  const { value, source } = d
  if (!('value' in d)) {
    errors.push({ path: `${dim}.value`, message: 'Required.' })
  } else if (value !== null && !(Number.isInteger(value) && value > 0)) {
    errors.push({ path: `${dim}.value`, message: 'Must be a positive whole number of 1/32 inch, or null.' })
  }

  if (!('source' in d)) {
    errors.push({ path: `${dim}.source`, message: 'Required.' })
  } else if (value === null) {
    if (source !== null) errors.push({ path: `${dim}.source`, message: 'Must be null when value is null.' })
  } else if (!ZONE_SOURCES.includes(source)) {
    errors.push({ path: `${dim}.source`, message: `Must be one of ${ZONE_SOURCES.join(', ')}.` })
  }
  return errors
}

// ---------------------------------------------------------------------------
// Doors: what the closet has today (current) and what it will have after the
// build (planned). A missing key or "" means not chosen, and for planned it means
// no change, so the doors after the build are planned || current. Kept in step
// with backend designs/doors.py through the shared cases in fixtures/doors.json.
// ---------------------------------------------------------------------------

export const DOOR_TYPES = ['none', 'sliding', 'bifold', 'hinged', 'pocket', 'accordion']
const DOOR_KEYS = ['current', 'planned']

// Returns a list of { path, message }, like validateZone; "" means doors itself.
export function validateDoors(doors) {
  if (!isPlainObject(doors)) return [{ path: '', message: 'Must be an object.' }]

  const errors = []
  for (const [key, value] of Object.entries(doors)) {
    if (!DOOR_KEYS.includes(key)) {
      errors.push({ path: key, message: 'Unknown field.' })
    } else if (value !== '' && !DOOR_TYPES.includes(value)) {
      errors.push({ path: key, message: `Must be one of ${DOOR_TYPES.join(', ')}, or empty.` })
    }
  }
  return errors
}
