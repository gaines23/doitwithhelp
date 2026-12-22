import { describe, expect, it } from 'vitest'
import { hanging } from './hanging.jsx'
import { cutList } from '../materials/index.js'
import { buildProblems } from '../validate/index.js'

const size = (inches) => ({ value: inches * 32, source: 'entered' })
const zone = (w, h, d) => ({ width: size(w), height: size(h), depth: size(d) })
// A measured space, for the cut list: every reading is the size itself.
const measured = (inches, keys) => ({ ...size(inches), source: 'measured', readings: Object.fromEntries(keys.map((key) => [key, inches * 32])) })
const taped = (w, h, d) => ({
  width: measured(w, ['top', 'middle', 'bottom']),
  height: measured(h, ['left', 'right']),
  depth: measured(d, ['left', 'right']),
})
const T = 24   // the board thickness in stored units, 3/4 in
const SIZES = [[18.25, 60, 19.75], [34, 60, 19.75], [48, 84, 22], [72, 96, 24], [95.5, 108, 26], [144, 120, 30]]
const of = (parts, type) => parts.filter((part) => part.type === type)

describe('hanging: golden case', () => {
  it('72 x 96 x 24 in: a panel in the middle and one at each wall, three rods between their faces, a top shelf on all three', async () => {
    expect(await hanging(zone(72, 96, 24))).toEqual({
      reason: null,
      parts: [
        { id: 'panel-1', type: 'panel', x: 1140, h: 2664, z: 0, d: 448 },
        { id: 'panel-2', type: 'panel', x: 0, h: 2664, z: 0, d: 448 },
        { id: 'panel-3', type: 'panel', x: 2280, h: 2664, z: 0, d: 448 },
        { id: 'shelf-1', type: 'shelf', x0: 0, x1: 2304, y: 2688, z: 0, d: 448, contents: 'bins' },
        { id: 'rod-1', type: 'rod', x0: 24, x1: 1140, y: 2576, z: 352, contents: 'mixed' },
        { id: 'rod-2', type: 'rod', x0: 24, x1: 1140, y: 1296, z: 352, contents: 'mixed' },
        { id: 'rod-3', type: 'rod', x0: 1164, x1: 2280, y: 2176, z: 352, contents: 'mixed' },
      ],
    })
  })
})

describe('hanging: the panels at the side walls', () => {
  it('stands one at each wall, as tall as the middle panel, under a top shelf that still runs wall to wall', async () => {
    for (const [w, h, d] of SIZES) {
      const name = `${w} x ${h} x ${d} in`
      const { parts, reason } = await hanging(zone(w, h, d))
      expect(reason, name).toBeNull()
      const [middle, left, right] = of(parts, 'panel')
      expect([left.x, right.x + T], name).toEqual([0, w * 32])
      expect([left.h, right.h], name).toEqual([middle.h, middle.h])
      const [top] = of(parts, 'shelf')
      expect([top.x0, top.x1, top.y], name).toEqual([0, w * 32, middle.h + T])
    }
  })

  it('ends every rod on the face of a panel, never on a wall', async () => {
    for (const [w, h, d] of SIZES) {
      const { parts } = await hanging(zone(w, h, d))
      const panels = of(parts, 'panel')
      for (const rod of of(parts, 'rod')) {
        const name = `${w} x ${h} x ${d} in, ${rod.id}`
        expect(panels.some((panel) => panel.x + T === rod.x0), name).toBe(true)
        expect(panels.some((panel) => panel.x === rod.x1), name).toBe(true)
      }
    }
  })

  it('keeps the two bays the same width, to 1/32 in', async () => {
    for (const [w, h, d] of SIZES) {
      const { parts } = await hanging(zone(w, h, d))
      const [middle] = of(parts, 'panel')
      const bays = [middle.x - T, w * 32 - T - (middle.x + T)]
      expect(Math.abs(bays[0] - bays[1]), `${w} x ${h} x ${d} in`).toBeLessThanOrEqual(1)
    }
  })

  it('gives the odd 1/32 in to the left bay', async () => {
    const { parts } = await hanging(zone(72 + 1 / 32, 96, 24))
    expect(of(parts, 'panel').map((panel) => panel.x)).toEqual([1141, 0, 2281])
  })

  it('is the same three panels and three rods in a space wider than 144 in', async () => {
    const { parts } = await hanging(zone(200, 96, 24))
    expect(of(parts, 'panel').map((panel) => panel.x)).toEqual([3188, 0, 6376])
    expect(of(parts, 'rod').map((rod) => [rod.x0, rod.x1])).toEqual([[24, 3188], [24, 3188], [3212, 6376]])
  })

  it('has no problems, and no end the cut list calls held only by a wall', async () => {
    for (const [w, h, d] of SIZES) {
      const name = `${w} x ${h} x ${d} in`
      const { parts } = await hanging(zone(w, h, d))
      expect(buildProblems({ zone: zone(w, h, d), parts }), name).toEqual([])
      const list = await cutList({ zone: taped(w, h, d), parts })
      expect(list.ready, name).toBe(true)
      expect(list.leftOut.map((entry) => entry.what), name).toEqual(['fixings'])
      expect(list.rows.filter((row) => row.type === 'panel').map((row) => row.id), name).toEqual(['panel-1', 'panel-2', 'panel-3'])
    }
  })
})

describe('hanging: height', () => {
  it('hangs one rod on the left when there is no room for two', async () => {
    const { parts } = await hanging(zone(72, 66, 24))   // the top shelf is at 54 in
    expect(of(parts, 'rod').map((rod) => [rod.x0, rod.x1, rod.y / 32])).toEqual([[24, 1140, 50.5], [1164, 2280, 50.5]])
  })

  it('keeps the top shelf within reach under a higher ceiling', async () => {
    const { parts } = await hanging(zone(72, 120, 24))
    expect(of(parts, 'shelf')[0].y).toBe(84 * 32)
    expect(of(parts, 'panel').map((panel) => panel.h)).toEqual([2664, 2664, 2664])
  })
})

describe('hanging: limits', () => {
  it.each([
    ['zone-incomplete', {}],
    ['too-low', zone(72, 60 - 1 / 32, 24)],
    ['too-narrow', zone(18.25 - 1 / 32, 96, 24)],
    ['too-shallow', zone(72, 96, 19.75 - 1 / 32)],
  ])('returns %s and no parts', async (reason, z) => {
    expect(await hanging(z)).toEqual({ parts: [], reason })
  })

  it('fits the smallest space, 18.25 x 60 x 19.75 in, with two bays of 8 in between the panels\' faces', async () => {
    const { parts, reason } = await hanging(zone(18.25, 60, 19.75))
    expect(reason).toBeNull()
    expect(parts).toHaveLength(6)
    expect(of(parts, 'rod').map((rod) => (rod.x1 - rod.x0) / 32)).toEqual([8, 8])
  })
})