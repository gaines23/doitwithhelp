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

// A stored length as text for a reader: "30 in", "21 3/4 in", "3/4 in". The fraction is in
// lowest terms and nothing is rounded, because a stored length is exact. Throws a TypeError
// for anything that is not a whole number of units, zero or more: a length that is missing
// or wrong must not be printed as if it were a size.
export function lengthText(units) {
  if (!Number.isSafeInteger(units) || units < 0) {
    throw new TypeError(`A length must be a whole number of 1/32 in, zero or more. Got ${String(units)}.`)
  }
  let top = units % UNITS_PER_INCH
  let bottom = UNITS_PER_INCH
  const whole = (units - top) / UNITS_PER_INCH
  // 16/32 is 1/2: halve both while the top is even.
  while (top > 0 && top % 2 === 0) {
    top /= 2
    bottom /= 2
  }
  if (top === 0) return `${whole} in`
  return whole === 0 ? `${top}/${bottom} in` : `${whole} ${top}/${bottom} in`
}

// ---------------------------------------------------------------------------
// Zone shape. Checks structure only, never buildability: a design that can't be
// built must still save. Kept in step with backend designs/zone.py through the
// shared cases in fixtures/zone.json.
// ---------------------------------------------------------------------------

export const ZONE_DIMENSIONS = ['width', 'height', 'depth']
export const ZONE_SOURCES = ['estimated', 'entered', 'measured']
const ZONE_KEYS = [...ZONE_DIMENSIONS, 'opening', 'baseboard', 'wall', 'obstacles', 'studs']
const DIMENSION_KEYS = ['value', 'source']

// The tape readings each size is worked out from. The size is the smallest of them.
export const READINGS = {
  width: ['top', 'middle', 'bottom'],
  height: ['left', 'right'],
  depth: ['left', 'right'],
}
// The door opening: its clear width and height, and the return wall on each side.
export const OPENING_KEYS = ['width', 'height', 'left', 'right']
export const BASEBOARD_KEYS = ['height', 'thickness']
export const WALL_TYPES = ['drywall', 'plaster', 'masonry', 'unknown']
export const OBSTACLE_KINDS = ['outlet', 'switch', 'vent', 'pipe', 'access', 'light', 'window', 'soffit', 'other']
// The wall an obstacle was measured from on each axis. The first is the default.
// 'both' means it runs wall to wall on that axis.
export const OBSTACLE_SIDES = {
  x: ['left', 'right', 'both'],
  y: ['floor', 'ceiling', 'both'],
  z: ['back', 'front', 'both'],
}

// The opening fields where 0 is a real reading: a return wall of 0 is flush with the
// side wall. Every baseboard field allows 0, which means there is no baseboard.
const OPENING_ZERO_KEYS = ['left', 'right']
const WALL_KEYS = ['type']
const OBSTACLE_AXES = Object.keys(OBSTACLE_SIDES)
const OBSTACLE_KEYS = ['id', 'kind', 'source', 'x0', 'x1', 'y0', 'y1', 'z0', 'z1', 'from']
// The walls that take stud marks. Only the back wall for now: that is where the wall
// fixings go.
export const STUD_WALLS = ['back']
const STUD_KEYS = ['id', 'x', 'source']
// How a stud's position is known: guessed from the usual spacing, or found by the user.
export const STUD_SOURCES = ['estimated', 'measured']

function isPlainObject(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x)
}

// Every length, reading and coordinate is checked here: a whole number no larger than
// 2^53 - 1, so it is the same number in JS and Python. A boolean or a string never
// passes. Zero passes only where the caller says it is a real reading.
function isWhole(x, allowZero = false) {
  return Number.isSafeInteger(x) && (allowZero ? x >= 0 : x > 0)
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
    if (dim in zone) errors.push(...validateDimension(dim, zone[dim], { readingKeys: READINGS[dim] }))
  }
  if ('opening' in zone) errors.push(...validateGroup('opening', zone.opening, OPENING_KEYS, OPENING_ZERO_KEYS))
  if ('baseboard' in zone) errors.push(...validateGroup('baseboard', zone.baseboard, BASEBOARD_KEYS, BASEBOARD_KEYS))
  if ('wall' in zone) errors.push(...validateWall(zone.wall))
  if ('obstacles' in zone) errors.push(...validateObstacles(zone.obstacles))

  if ('studs' in zone) errors.push(...validateStuds(zone.studs))

  return errors
}

// { value, source }: value is a positive integer in 1/32" or null when not entered yet,
// and source is null exactly when value is null. `readingKeys` names the tape readings
// a size may carry; a field without them takes no `readings` key. `allowZero` is for
// the fields where 0 is a real reading.
function validateDimension(path, d, { readingKeys = null, allowZero = false } = {}) {
  if (!isPlainObject(d)) return [{ path, message: 'Must be an object with value and source.' }]

  const keys = readingKeys ? [...DIMENSION_KEYS, 'readings'] : DIMENSION_KEYS
  const errors = []
  for (const key of Object.keys(d)) {
    if (!keys.includes(key)) errors.push({ path: `${path}.${key}`, message: 'Unknown field.' })
  }

  const { value, source } = d
  if (!('value' in d)) {
    errors.push({ path: `${path}.value`, message: 'Required.' })
  } else if (value !== null && !isWhole(value, allowZero)) {
    const message = allowZero
      ? 'Must be a whole number of 1/32 inch, zero or more, or null.'
      : 'Must be a positive whole number of 1/32 inch, or null.'
    errors.push({ path: `${path}.value`, message })
  }

  if (!('source' in d)) {
    errors.push({ path: `${path}.source`, message: 'Required.' })
  } else if (value === null) {
    if (source !== null) errors.push({ path: `${path}.source`, message: 'Must be null when value is null.' })
  } else if (!ZONE_SOURCES.includes(source)) {
    errors.push({ path: `${path}.source`, message: `Must be one of ${ZONE_SOURCES.join(', ')}.` })
  }

  if (readingKeys && 'readings' in d) errors.push(...validateReadings(path, d.readings, readingKeys))

  // Nothing estimated reaches a cut list, so a size may only be called measured when
  // every reading is in and it is the smallest of them. This runs only on a dimension
  // with no other error, so each reading is already a whole number or null.
  if (readingKeys && errors.length === 0 && source === 'measured') {
    const readings = readingKeys.map((key) => d.readings?.[key] ?? null)
    if (readings.includes(null)) {
      errors.push({ path: `${path}.source`, message: 'Must not be measured until every reading is in.' })
    } else if (value !== Math.min(...readings)) {
      errors.push({ path: `${path}.value`, message: 'Must be the smallest reading.' })
    }
  }
  return errors
}

// The tape readings behind a size. Each is a positive integer in 1/32" or null, and a
// missing key means the same as null.
function validateReadings(path, readings, keys) {
  if (!isPlainObject(readings)) return [{ path: `${path}.readings`, message: 'Must be an object.' }]

  const errors = []
  for (const [key, reading] of Object.entries(readings)) {
    if (!keys.includes(key)) {
      errors.push({ path: `${path}.readings.${key}`, message: 'Unknown field.' })
    } else if (reading !== null && !isWhole(reading)) {
      errors.push({ path: `${path}.readings.${key}`, message: 'Must be a positive whole number of 1/32 inch, or null.' })
    }
  }
  return errors
}

// The opening or the baseboard: a set of single-reading fields, each optional and each
// a { value, source } with no readings.
function validateGroup(name, group, keys, zeroKeys) {
  if (!isPlainObject(group)) return [{ path: name, message: 'Must be an object.' }]

  const errors = []
  for (const [key, field] of Object.entries(group)) {
    if (!keys.includes(key)) {
      errors.push({ path: `${name}.${key}`, message: 'Unknown field.' })
    } else {
      errors.push(...validateDimension(`${name}.${key}`, field, { allowZero: zeroKeys.includes(key) }))
    }
  }
  return errors
}

// { type }: what the walls are made of. A missing type means not answered yet.
function validateWall(wall) {
  if (!isPlainObject(wall)) return [{ path: 'wall', message: 'Must be an object.' }]

  const errors = []
  for (const [key, value] of Object.entries(wall)) {
    if (!WALL_KEYS.includes(key)) {
      errors.push({ path: `wall.${key}`, message: 'Unknown field.' })
    } else if (!WALL_TYPES.includes(value)) {
      errors.push({ path: 'wall.type', message: `Must be one of ${WALL_TYPES.join(', ')}.` })
    }
  }
  return errors
}

function validateObstacles(obstacles) {
  if (!Array.isArray(obstacles)) return [{ path: 'obstacles', message: 'Must be a list.' }]

  const errors = []
  const ids = []
  obstacles.forEach((obstacle, i) => errors.push(...validateObstacle(`obstacles.${i}`, obstacle, ids)))
  return errors
}

// { id, kind, source, x0, x1, y0, y1, z0, z1, from? }: something in the space to keep
// clear of. Each pair is a distance range from the wall named in `from` on that axis.
// `ids` holds the ids of the obstacles before this one, and this one's is added to it.
function validateObstacle(path, o, ids) {
  if (!isPlainObject(o)) return [{ path, message: 'Must be an object.' }]

  const errors = []
  for (const key of Object.keys(o)) {
    if (!OBSTACLE_KEYS.includes(key)) errors.push({ path: `${path}.${key}`, message: 'Unknown field.' })
  }

  // Only an id that is a real string is compared with the others.
  if (typeof o.id !== 'string' || o.id === '') {
    errors.push({ path: `${path}.id`, message: 'Must be a non-empty string.' })
  } else if (ids.includes(o.id)) {
    errors.push({ path: `${path}.id`, message: 'Must not repeat the id of another obstacle.' })
  } else {
    ids.push(o.id)
  }

  if (!OBSTACLE_KINDS.includes(o.kind)) {
    errors.push({ path: `${path}.kind`, message: `Must be one of ${OBSTACLE_KINDS.join(', ')}.` })
  }
  if (!ZONE_SOURCES.includes(o.source)) {
    errors.push({ path: `${path}.source`, message: `Must be one of ${ZONE_SOURCES.join(', ')}.` })
  }

  for (const axis of OBSTACLE_AXES) {
    const [near, far] = [`${axis}0`, `${axis}1`]
    for (const key of [near, far]) {
      if (!isWhole(o[key], true)) {
        errors.push({ path: `${path}.${key}`, message: 'Must be a whole number of 1/32 inch, zero or more.' })
      }
    }
    // The two are compared only when both are whole numbers.
    if (isWhole(o[near], true) && isWhole(o[far], true) && o[far] <= o[near]) {
      errors.push({ path: `${path}.${far}`, message: `Must be more than ${near}.` })
    }
  }

  if ('from' in o) errors.push(...validateFrom(`${path}.from`, o.from))
  return errors
}

// { x?, y?, z? }: the wall an obstacle's numbers were measured from on each axis.
function validateFrom(path, from) {
  if (!isPlainObject(from)) return [{ path, message: 'Must be an object.' }]

  const errors = []
  for (const [axis, side] of Object.entries(from)) {
    if (!OBSTACLE_AXES.includes(axis)) {
      errors.push({ path: `${path}.${axis}`, message: 'Unknown field.' })
    } else if (!OBSTACLE_SIDES[axis].includes(side)) {
      errors.push({ path: `${path}.${axis}`, message: `Must be one of ${OBSTACLE_SIDES[axis].join(', ')}.` })
    }
  }
  return errors
}

// { back?: [stud, ...] }: the studs marked in each wall. A missing wall, or an empty
// list, means none are marked there yet.
function validateStuds(studs) {
  if (!isPlainObject(studs)) return [{ path: 'studs', message: 'Must be an object.' }]

  const errors = []
  // One list of ids for every wall, so a stud can be named by its id alone.
  const ids = []
  for (const [wall, list] of Object.entries(studs)) {
    if (!STUD_WALLS.includes(wall)) {
      errors.push({ path: `studs.${wall}`, message: 'Unknown field.' })
    } else if (!Array.isArray(list)) {
      errors.push({ path: `studs.${wall}`, message: 'Must be a list.' })
    } else {
      list.forEach((stud, i) => errors.push(...validateStud(`studs.${wall}.${i}`, stud, ids)))
    }
  }
  return errors
}

// { id, x, source }: one stud. `x` is the middle of the stud, measured along the wall
// from the left side wall. `source` is one of STUD_SOURCES: 'estimated' is a guess from
// the usual spacing, 'measured' is a stud the user found. Only a measured stud may
// take a fastener. `ids` holds the ids of the studs before this one, and this
// one's is added to it.
function validateStud(path, stud, ids) {
  if (!isPlainObject(stud)) return [{ path, message: 'Must be an object.' }]

  const errors = []
  for (const key of Object.keys(stud)) {
    if (!STUD_KEYS.includes(key)) errors.push({ path: `${path}.${key}`, message: 'Unknown field.' })
  }

  // Only an id that is a real string is compared with the others.
  if (typeof stud.id !== 'string' || stud.id === '') {
    errors.push({ path: `${path}.id`, message: 'Must be a non-empty string.' })
  } else if (ids.includes(stud.id)) {
    errors.push({ path: `${path}.id`, message: 'Must not repeat the id of another stud.' })
  } else {
    ids.push(stud.id)
  }

  if (!isWhole(stud.x, true)) {
    errors.push({ path: `${path}.x`, message: 'Must be a whole number of 1/32 inch, zero or more.' })
  }
  if (!STUD_SOURCES.includes(stud.source)) {
    errors.push({ path: `${path}.source`, message: `Must be one of ${STUD_SOURCES.join(', ')}.` })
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

// ---------------------------------------------------------------------------
// Parts shape. Checks structure only, never buildability: whether a part fits the
// space is the buildability check's job. Every field of a part is always stored, so a
// missing key is an error and is never filled in. The cases are in fixtures/parts.json.
// ---------------------------------------------------------------------------

// What a part of each type may hold. The first is what a new part starts with.
export const PART_CONTENTS = {
  shelf: ['folded', 'shoes', 'bins', 'none'],
  rod: ['mixed', 'short', 'long', 'none'],
  drawer: ['folded', 'none'],
}

// The fields of each part type, after id and type.
export const PART_KEYS = {
  panel: ['x', 'h', 'z', 'd'],
  shelf: ['x0', 'x1', 'y', 'z', 'd', 'contents'],
  rod: ['x0', 'x1', 'y', 'z', 'contents'],
  drawer: ['x0', 'x1', 'y0', 'h', 'z', 'd', 'contents'],
  divider: ['x', 'y0', 'h', 'z', 'd'],
  kick: ['x0', 'x1', 'h', 'z'],
}

// The fields where 0 is a real value: a part may start at the left wall, the floor or
// the back wall. Every other length is a size or a height above the floor, and is more
// than 0.
const PART_ZERO_KEYS = ['x', 'x0', 'y0', 'z']

// Returns a list of { path, message }, like validateZone. Paths start with the part's
// place in the list, e.g. "2.h"; "" means the list itself.
export function validateParts(parts) {
  if (!Array.isArray(parts)) return [{ path: '', message: 'Must be a list.' }]

  const errors = []
  const ids = []
  // By index, so an empty slot in the list is visited too, and is not an object.
  for (let i = 0; i < parts.length; i++) errors.push(...validatePart(String(i), parts[i], ids))
  return errors
}

// `ids` holds the ids of the parts before this one, and this one's is added to it.
function validatePart(path, part, ids) {
  if (!isPlainObject(part)) return [{ path, message: 'Must be an object.' }]

  const errors = []
  // Only an id that is a real string is compared with the others.
  if (typeof part.id !== 'string' || part.id === '') {
    errors.push({ path: `${path}.id`, message: 'Must be a non-empty string.' })
  } else if (ids.includes(part.id)) {
    errors.push({ path: `${path}.id`, message: 'Must not repeat the id of another part.' })
  } else {
    ids.push(part.id)
  }

  // The fields of a part are checked only once its type is known.
  if (typeof part.type !== 'string' || !Object.hasOwn(PART_KEYS, part.type)) {
    errors.push({ path: `${path}.type`, message: `Must be one of ${Object.keys(PART_KEYS).join(', ')}.` })
    return errors
  }

  const keys = PART_KEYS[part.type]
  for (const key of Object.keys(part)) {
    if (key !== 'id' && key !== 'type' && !keys.includes(key)) {
      errors.push({ path: `${path}.${key}`, message: 'Unknown field.' })
    }
  }

  for (const key of keys) {
    if (!(key in part)) {
      errors.push({ path: `${path}.${key}`, message: 'Required.' })
    } else if (key === 'contents') {
      const allowed = PART_CONTENTS[part.type]
      if (!allowed.includes(part.contents)) {
        errors.push({ path: `${path}.contents`, message: `Must be one of ${allowed.join(', ')}.` })
      }
    } else if (!isWhole(part[key], PART_ZERO_KEYS.includes(key))) {
      const message = PART_ZERO_KEYS.includes(key)
        ? 'Must be a whole number of 1/32 inch, zero or more.'
        : 'Must be a positive whole number of 1/32 inch.'
      errors.push({ path: `${path}.${key}`, message })
    }
  }

  // The two ends are compared only when both are whole numbers.
  if (isWhole(part.x0, true) && isWhole(part.x1) && part.x1 <= part.x0) {
    errors.push({ path: `${path}.x1`, message: 'Must be more than x0.' })
  }
  return errors
}
