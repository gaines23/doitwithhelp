import { describe, expect, it } from 'vitest'
import { shelving } from './shelving.jsx'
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
const SIZES = [[27.25, 60, 19.75], [34, 60, 19.75], [48, 84, 22], [72, 96, 24], [95.5, 108, 26], [144, 120, 30]]
const of = (parts, type) => parts.filter((part) => part.type === type)
// Every size, with drawers and without: [name, zone sizes, parts].
async function everySize() {
  const all = []
  for (const [w, h, d] of SIZES) {
    for (const drawers of [true, false]) {
      const { parts, reason } = await shelving(zone(w, h, d), { drawers })
      expect(reason).toBeNull()
      all.push([`${w} x ${h} x ${d} in, drawers ${drawers ? 'on' : 'off'}`, [w, h, d], parts])
    }
  }
  return all
}

describe('shelving: golden case', () => {
  it('72 x 96 x 24 in, drawers on: a rod, two towers, and a panel at each wall under the top shelf', async () => {
    const folded = (id, x0, x1, y) => ({ id, type: 'shelf', x0, x1, y, z: 0, d: 448, contents: 'folded' })
    const drawer = (id, y0, h) => ({ id, type: 'drawer', x0: 792, x1: 1524, y0, h, z: 0, d: 448, contents: 'folded' })
    expect(await shelving(zone(72, 96, 24), { drawers: true })).toEqual({
      reason: null,
      parts: [
        { id: 'panel-1', type: 'panel', x: 768, h: 2664, z: 0, d: 448 },
        { id: 'panel-2', type: 'panel', x: 1524, h: 2664, z: 0, d: 448 },
        { id: 'panel-3', type: 'panel', x: 0, h: 2664, z: 0, d: 448 },
        { id: 'panel-4', type: 'panel', x: 2280, h: 2664, z: 0, d: 448 },
        folded('shelf-1', 1548, 2280, 384),
        folded('shelf-2', 1548, 2280, 768),
        folded('shelf-3', 792, 1524, 1152),
        folded('shelf-4', 1548, 2280, 1152),
        folded('shelf-5', 792, 1524, 1536),
        folded('shelf-6', 1548, 2280, 1536),
        folded('shelf-7', 792, 1524, 1920),
        folded('shelf-8', 1548, 2280, 1920),
        folded('shelf-9', 792, 1524, 2304),
        folded('shelf-10', 1548, 2280, 2304),
        { id: 'shelf-11', type: 'shelf', x0: 0, x1: 2304, y: 2688, z: 0, d: 448, contents: 'bins' },
        { id: 'rod-1', type: 'rod', x0: 24, x1: 768, y: 2176, z: 352, contents: 'mixed' },
        { id: 'kick-1', type: 'kick', x0: 792, x1: 1524, h: 112, z: 372 },
        drawer('drawer-1', 112, 339),
        drawer('drawer-2', 451, 339),
        drawer('drawer-3', 790, 338),
      ],
    })
  })

  it('with drawers off, has shelves in the first tower from 12 in up and no toe kick or drawers', async () => {
    const { parts } = await shelving(zone(72, 96, 24), { drawers: false })
    expect(parts).toHaveLength(18)
    expect(parts.filter((part) => part.type === 'kick' || part.type === 'drawer')).toEqual([])
    expect(of(parts, 'shelf').filter((shelf) => shelf.x0 === 792).map((shelf) => shelf.y / 32)).toEqual([12, 24, 36, 48, 60, 72])
  })
})

describe('shelving: the panels at the side walls', () => {
  it('stands one at each wall, as tall as the tower panels, under a top shelf that still runs wall to wall', async () => {
    for (const [name, [w], parts] of await everySize()) {
      const [first, second, left, right] = of(parts, 'panel')
      expect(of(parts, 'panel'), name).toHaveLength(4)
      expect([left.x, right.x + T], name).toEqual([0, w * 32])
      expect([second.h, left.h, right.h], name).toEqual([first.h, first.h, first.h])
      const top = of(parts, 'shelf').at(-1)
      expect([top.x0, top.x1, top.y], name).toEqual([0, w * 32, first.h + T])
    }
  })

  it('ends the rod and every shelf under the top on the faces of two panels, never on a wall', async () => {
    for (const [name, , parts] of await everySize()) {
      const panels = of(parts, 'panel')
      const held = [...of(parts, 'rod'), ...of(parts, 'shelf').slice(0, -1), ...of(parts, 'kick'), ...of(parts, 'drawer')]
      for (const part of held) {
        expect(panels.some((panel) => panel.x + T === part.x0), `${name}, ${part.id}, left end`).toBe(true)
        expect(panels.some((panel) => panel.x === part.x1), `${name}, ${part.id}, right end`).toBe(true)
      }
    }
  })

  it('makes the two towers the same width between faces, to 1/32 in', async () => {
    for (const [name, [w], parts] of await everySize()) {
      const [first, second] = of(parts, 'panel')
      const towers = [second.x - (first.x + T), w * 32 - T - (second.x + T)]
      expect(Math.abs(towers[0] - towers[1]), name).toBeLessThanOrEqual(1)
    }
  })

  it('keeps the first panel a whole number of inches from the left wall, so the hanging bay is 3/4 in less', async () => {
    for (const [name, , parts] of await everySize()) {
      const [first] = of(parts, 'panel')
      const [rod] = of(parts, 'rod')
      expect(first.x % 32, name).toBe(0)
      expect([rod.x0, rod.x1], name).toEqual([T, first.x])
    }
  })

  it('gives the odd 1/32 in to the first tower', async () => {
    const { parts } = await shelving(zone(72 + 1 / 32, 96, 24), { drawers: true })
    expect(of(parts, 'panel').map((panel) => panel.x)).toEqual([768, 1525, 0, 2281])
  })

  it('rounds the hanging bay to the nearest inch of its share of the whole width: 12 in at 34 in', async () => {
    const { parts } = await shelving(zone(34, 60, 19.75), { drawers: true })
    expect(of(parts, 'panel').map((panel) => panel.x)).toEqual([384, 724, 0, 1064])
  })

  it('keeps the top shelf 12 in under the ceiling and no higher than 84 in', async () => {
    for (const [name, [, h], parts] of await everySize()) {
      expect(of(parts, 'shelf').at(-1).y / 32, name).toBe(Math.min(84, h - 12))
    }
  })

  it('has no problems, and no end the cut list calls held only by a wall', async () => {
    for (const [name, [w, h, d], parts] of await everySize()) {
      expect(buildProblems({ zone: zone(w, h, d), parts }), name).toEqual([])
      const list = await cutList({ zone: taped(w, h, d), parts })
      expect(list.ready, name).toBe(true)
      expect(list.leftOut.map((entry) => entry.what).filter((what) => what !== 'drawers'), name).toEqual(['fixings'])
      expect(list.rows.filter((row) => row.type === 'panel').map((row) => row.id), name).toEqual(['panel-1', 'panel-2', 'panel-3', 'panel-4'])
    }
  })

  it('is the same four panels in a space wider than 144 in', async () => {
    const { parts } = await shelving(zone(200, 96, 24), { drawers: true })
    expect(of(parts, 'panel').map((panel) => panel.x)).toEqual([832, 3604, 0, 6376])
    expect(of(parts, 'rod').map((rod) => [rod.x0, rod.x1])).toEqual([[24, 832]])
  })
})

describe('shelving: limits', () => {
  it.each([
    ['zone-incomplete', {}],
    ['too-low', zone(72, 60 - 1 / 32, 24)],
    ['too-narrow', zone(27.25 - 1 / 32, 96, 24)],
    ['too-shallow', zone(72, 96, 19.75 - 1 / 32)],
  ])('returns %s and no parts', async (reason, z) => {
    expect(await shelving(z, { drawers: true })).toEqual({ parts: [], reason })
  })

  it('fits the smallest space, 27.25 x 60 x 19.75 in, with a hanging bay and two towers of 8 in or more between faces', async () => {
    const { parts, reason } = await shelving(zone(27.25, 60, 19.75), { drawers: true })
    expect(reason).toBeNull()
    const [first, second, , right] = of(parts, 'panel')
    expect([first.x - T, second.x - (first.x + T), right.x - (second.x + T)].map((units) => units / 32)).toEqual([8.25, 8, 8])
  })
})