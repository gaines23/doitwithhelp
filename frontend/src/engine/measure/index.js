import { READINGS, ZONE_DIMENSIONS } from '../schema.js'
import { obstaclesOutside } from '../geometry/obstacles.js'

// ---------------------------------------------------------------------------
// Measuring: tape readings going into the zone, what is still to measure, and what
// a measured size did to the parts. Nothing here checks shape: that is validateZone.
// ---------------------------------------------------------------------------

// The reading keys of a dimension, or none for a name that is not a dimension.
function readingKeys(dim) {
  return Object.hasOwn(READINGS, dim) ? READINGS[dim] : []
}

// One tape reading typed in, or cleared when units is null. Returns the dimension with
// the reading stored and the size kept in step with it:
// - once every reading is in, the size is the smallest of them and it is measured;
// - clearing a reading from a measured size leaves the smallest of the rest, as entered,
//   so a size never outlives the reading it came from;
// - otherwise the size stays as it was.
// A cleared reading is stored by removing its key. Returns the dimension it was given
// when the reading is the one already stored, or the key or dimension is not known.
export function withReading(dim, dimension, key, units) {
  const current = dimension ?? { value: null, source: null }
  const keys = readingKeys(dim)
  const reading = units ?? null
  if (!keys.includes(key) || reading === (current.readings?.[key] ?? null)) return current

  const { readings: stored, ...rest } = current
  const readings = { ...stored }
  if (reading === null) delete readings[key]
  else readings[key] = reading
  const taken = keys.map((k) => readings[k] ?? null).filter((r) => r !== null)

  let { value = null, source = null } = current
  if (taken.length === keys.length) {
    value = Math.min(...taken)
    source = 'measured'
  } else if (source === 'measured') {
    // Measured means every reading is in. A cleared reading leaves the smallest of the
    // rest; with none left there is nothing to take the size from, so it stays.
    if (reading === null && taken.length > 0) value = Math.min(...taken)
    source = 'entered'
  }

  const next = { ...rest, value, source }
  if (Object.keys(readings).length > 0) next.readings = readings
  return next
}

// For a size with one reading, such as a return wall or the baseboard height: a size
// typed in while measuring is the measurement. An estimate or an empty size is returned
// as it is.
export function asMeasured(dimension) {
  if (dimension?.source !== 'entered' || (dimension.value ?? null) === null) return dimension
  return { value: dimension.value, source: 'measured' }
}

// The readings a dimension still needs, as paths such as "width.middle". A size that is
// not measured although every reading is in needs them all taken again.
function readingsToTake(dim, dimension) {
  if (dimension?.source === 'measured') return []
  const keys = READINGS[dim]
  const missing = keys.filter((key) => (dimension?.readings?.[key] ?? null) === null)
  return (missing.length > 0 ? missing : keys).map((key) => `${dim}.${key}`)
}

// Whether the single-reading field at a dotted path, such as "opening.left", is
// measured. 0 is a real reading: flush, or no baseboard.
function fieldMeasured(zone, path) {
  const field = path.split('.').reduce((at, key) => at?.[key], zone)
  return field?.source === 'measured' && (field.value ?? null) !== null
}

// What is still to measure, as dotted paths in the order of `required`, obstacles last.
// `required` names dimensions ("width"), single-reading fields ("opening.left") and
// "obstacles", which asks that the obstacles question has been answered: a missing list
// means not asked yet, an empty one means there are none. Whatever is required, an
// obstacle that is not measured, or is marked outside the space, is always listed.
export function unmeasured(zone, required = ZONE_DIMENSIONS) {
  const paths = []
  for (const path of required) {
    if (path === 'obstacles') continue
    if (Object.hasOwn(READINGS, path)) paths.push(...readingsToTake(path, zone?.[path]))
    else if (!fieldMeasured(zone, path)) paths.push(path)
  }

  const obstacles = zone?.obstacles ?? null
  if (obstacles === null) return required.includes('obstacles') ? [...paths, 'obstacles'] : paths

  const outside = obstaclesOutside(zone)
  for (const obstacle of obstacles) {
    if (obstacle.source !== 'measured' || outside.includes(obstacle.id)) paths.push(`obstacles.${obstacle.id}`)
  }
  return paths
}

// Whether nothing is left to measure. Takes the same `required` list as unmeasured.
export function isMeasured(zone, required) {
  return unmeasured(zone, required).length === 0
}

// What changed between two parts lists, matched by id: the parts removed, the parts
// added, and the parts whose fields differ, with the names of those fields. Removed and
// changed are in the order of `before`, added in the order of `after`. The screen uses
// it to show what a measured size did to the design.
export function partChanges(before, after) {
  const was = before ?? []
  const now = after ?? []
  const wasIds = new Set(was.map((part) => part.id))
  const nowById = new Map(now.map((part) => [part.id, part]))

  const changed = []
  for (const part of was) {
    const next = nowById.get(part.id)
    if (!next) continue
    const fields = [...new Set([...Object.keys(part), ...Object.keys(next)])]
    const keys = fields.filter((field) => part[field] !== next[field])
    if (keys.length > 0) changed.push({ id: part.id, before: part, after: next, keys })
  }

  return {
    removed: was.filter((part) => !nowById.has(part.id)),
    added: now.filter((part) => !wasIds.has(part.id)),
    changed,
  }
}
