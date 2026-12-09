import { describe, expect, it } from 'vitest'
import { asMeasured, isMeasured, partChanges, unmeasured, withReading } from './index.js'
import fixtures from '../fixtures/measure.json'

// A copy frozen all the way down, so a function that writes to what it is given throws.
function frozen(x) {
  const copy = structuredClone(x)
  const freeze = (o) => {
    if (o === null || typeof o !== 'object') return
    Object.values(o).forEach(freeze)
    Object.freeze(o)
  }
  freeze(copy)
  return copy
}

// Applies a case's steps in turn, each to the result of the one before.
const run = (c, dimension = c.dimension) =>
  c.steps.reduce((d, [key, units]) => withReading(c.dim, d, key, units), dimension)

const measuredWidth = () => ({ value: 2300, source: 'measured', readings: { top: 2310, middle: 2300, bottom: 2306 } })

describe('withReading: golden cases', () => {
  for (const c of fixtures.withReading) {
    it(c.name, () => {
      expect(run(c)).toStrictEqual(c.result)
    })
  }
})

describe('withReading', () => {
  it('never changes the dimension it is given', () => {
    for (const c of fixtures.withReading) {
      // Every step gets a frozen dimension, the results of earlier steps included.
      const result = c.steps.reduce(
        (d, [key, units]) => frozen(withReading(c.dim, d, key, units)),
        frozen(c.dimension),
      )
      expect(result, c.name).toStrictEqual(c.result)
    }
  })

  it('does not share the readings object with the dimension it is given', () => {
    const before = measuredWidth()
    const after = withReading('width', before, 'top', 2320)
    expect(after).not.toBe(before)
    expect(after.readings).not.toBe(before.readings)
    expect(before).toStrictEqual(measuredWidth())
  })

  it('returns the same object when the reading is the one stored', () => {
    const dimension = measuredWidth()
    expect(withReading('width', dimension, 'middle', 2300)).toBe(dimension)
  })

  it('returns the same object when an empty reading is cleared', () => {
    const none = { value: 2304, source: 'entered' }
    const some = { value: 2304, source: 'entered', readings: { top: 2310, middle: null } }
    expect(withReading('width', none, 'top', null)).toBe(none)
    expect(withReading('width', some, 'bottom', null)).toBe(some)
    expect(withReading('width', some, 'middle', null)).toBe(some)
    expect(withReading('width', some, 'middle', undefined)).toBe(some)
  })

  it('returns the same object for a key or dimension it does not know, and does not throw', () => {
    const dimension = measuredWidth()
    expect(withReading('width', dimension, 'left', 2290)).toBe(dimension)
    expect(withReading('width', dimension, 'length', 2290)).toBe(dimension)
    expect(withReading('width', dimension, undefined, 2290)).toBe(dimension)
    expect(withReading('length', dimension, 'top', 2290)).toBe(dimension)
    expect(withReading('constructor', dimension, 'name', 2290)).toBe(dimension)
    expect(withReading('toString', dimension, 'top', 2290)).toBe(dimension)
    expect(withReading(undefined, dimension, 'top', 2290)).toBe(dimension)
  })

  it('gives a new empty size when there is no dimension and nothing changes', () => {
    const empty = { value: null, source: null }
    expect(withReading('width', undefined, 'top', null)).toStrictEqual(empty)
    expect(withReading('width', null, 'top', null)).toStrictEqual(empty)
    expect(withReading('width', undefined, 'left', 2310)).toStrictEqual(empty)
    expect(withReading('length', undefined, 'top', 2310)).toStrictEqual(empty)
    expect(withReading('width', undefined, 'top', null)).not.toBe(withReading('width', undefined, 'top', null))
  })

  it('does not keep a tiny size after its reading is cleared', () => {
    const tiny = withReading('width', measuredWidth(), 'bottom', 1)
    expect(tiny).toStrictEqual({ value: 1, source: 'measured', readings: { top: 2310, middle: 2300, bottom: 1 } })
    expect(withReading('width', tiny, 'bottom', null)).toStrictEqual({
      value: 2300,
      source: 'entered',
      readings: { top: 2310, middle: 2300 },
    })
  })

  it('puts an entered size back as it was after a tiny reading is typed and cleared', () => {
    const before = withReading('width', measuredWidth(), 'bottom', null)
    expect(before.source).toBe('entered')
    const tiny = withReading('width', before, 'bottom', 1)
    expect(tiny.value).toBe(1)
    const after = withReading('width', tiny, 'bottom', null)
    expect(after).toStrictEqual(before)
    expect(Object.keys(after.readings)).toEqual(['top', 'middle'])
  })

  it('leaves no readings key behind when the last reading is cleared', () => {
    const after = withReading('height', { value: 3072, source: 'entered', readings: { left: 3070 } }, 'left', null)
    expect('readings' in after).toBe(false)
  })
})

describe('asMeasured: golden cases', () => {
  for (const c of fixtures.asMeasured) {
    it(c.name, () => {
      expect(asMeasured(c.dimension)).toStrictEqual(c.result)
    })
  }
})

describe('asMeasured', () => {
  it('returns a new object for an entered size and leaves the one it was given unchanged', () => {
    const dimension = frozen({ value: 120, source: 'entered' })
    const result = asMeasured(dimension)
    expect(result).not.toBe(dimension)
    expect(dimension).toStrictEqual({ value: 120, source: 'entered' })
  })

  it.each([
    ['estimated', { value: 120, source: 'estimated' }],
    ['measured', { value: 120, source: 'measured' }],
    ['empty', { value: null, source: null }],
    ['entered with no value', { value: null, source: 'entered' }],
    ['entered with a missing value', { source: 'entered' }],
  ])('returns the same object for a size that is %s', (_, dimension) => {
    expect(asMeasured(dimension)).toBe(dimension)
  })

  it('returns a missing field as it is', () => {
    expect(asMeasured(undefined)).toBeUndefined()
    expect(asMeasured(null)).toBeNull()
  })
})

describe('unmeasured and isMeasured: golden cases', () => {
  for (const c of fixtures.unmeasured) {
    it(c.name, () => {
      expect(unmeasured(c.zone, c.required)).toEqual(c.paths)
      expect(isMeasured(c.zone, c.required)).toBe(c.paths.length === 0)
    })
  }
})

describe('unmeasured', () => {
  const measured = fixtures.unmeasured.find((c) => c.name === 'all three sizes measured').zone

  it('asks for the width, height and depth when required is left out', () => {
    const zone = { ...measured, opening: { left: { value: 190, source: 'entered' } } }
    expect(unmeasured(zone)).toEqual([])
    expect(unmeasured(zone, ['opening.left'])).toEqual(['opening.left'])
  })

  it('treats a missing zone like an empty one', () => {
    expect(unmeasured(undefined)).toEqual(unmeasured({}))
    expect(unmeasured(undefined, ['opening.left', 'obstacles'])).toEqual(['opening.left', 'obstacles'])
  })

  it('leaves the zone and the required list unchanged', () => {
    for (const c of fixtures.unmeasured) {
      const required = c.required && frozen(c.required)
      expect(unmeasured(frozen(c.zone), required), c.name).toEqual(c.paths)
    }
  })

  it('returns a new list each time', () => {
    const required = []
    expect(unmeasured({}, required)).not.toBe(required)
  })
})

describe('isMeasured', () => {
  const measured = fixtures.unmeasured.find((c) => c.name === 'all three sizes measured').zone

  it('is true when nothing is left to measure', () => {
    expect(isMeasured(measured)).toBe(true)
    expect(isMeasured({}, [])).toBe(true)
  })

  it('is false while a reading, a field or an obstacle is left', () => {
    expect(isMeasured({})).toBe(false)
    expect(isMeasured({ ...measured, depth: { value: 768, source: 'entered' } })).toBe(false)
    expect(isMeasured(measured, ['width', 'baseboard.height'])).toBe(false)
    expect(isMeasured(measured, ['obstacles'])).toBe(false)
    const outlet = { id: 'outlet-1', kind: 'outlet', source: 'entered', x0: 320, x1: 416, y0: 384, y1: 528, z0: 0, z1: 16 }
    expect(isMeasured({ ...measured, obstacles: [outlet] })).toBe(false)
  })
})

describe('partChanges: golden cases', () => {
  for (const c of fixtures.partChanges) {
    it(c.name, () => {
      expect(partChanges(c.before, c.after)).toStrictEqual(c.changes)
    })
  }
})

describe('partChanges', () => {
  const panel = { id: 'panel-1', type: 'panel', x: 960, h: 2664, z: 0, d: 448 }
  const shelf = { id: 'shelf-1', type: 'shelf', x0: 0, x1: 960, y: 1152, z: 0, d: 448, contents: 'folded' }
  const rod = { id: 'rod-1', type: 'rod', x0: 0, x1: 960, y: 2576, z: 352, contents: 'mixed' }

  it('returns the parts themselves, not copies', () => {
    const narrower = { ...shelf, x1: 900 }
    const { removed, added, changed } = partChanges([panel, shelf], [narrower, rod])
    expect(removed[0]).toBe(panel)
    expect(added[0]).toBe(rod)
    expect(changed[0].before).toBe(shelf)
    expect(changed[0].after).toBe(narrower)
  })

  it('leaves both lists unchanged', () => {
    for (const c of fixtures.partChanges) {
      expect(partChanges(frozen(c.before), frozen(c.after)), c.name).toStrictEqual(c.changes)
    }
  })

  it('reads a missing list as no parts', () => {
    expect(partChanges(undefined, [rod])).toStrictEqual({ removed: [], added: [rod], changed: [] })
    expect(partChanges([rod], null)).toStrictEqual({ removed: [rod], added: [], changed: [] })
    expect(partChanges()).toStrictEqual({ removed: [], added: [], changed: [] })
  })

  it('does not report a part that was copied without a change', () => {
    expect(partChanges([panel, shelf], [{ ...panel }, { ...shelf }]).changed).toEqual([])
  })
})
