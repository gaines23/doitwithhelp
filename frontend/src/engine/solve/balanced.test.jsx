import { describe, expect, it } from 'vitest'
import { balanced } from './balanced.jsx'
import { cutList } from '../materials/index.js'
import { buildProblems } from '../validate/index.js'
import fixtures from '../fixtures/balanced.json'

const zone = (w, h, d) => ({
  width: { value: w * 32, source: 'entered' },
  height: { value: h * 32, source: 'entered' },
  depth: { value: d * 32, source: 'entered' },
})
// A measured space, for the cut list: every reading is the size itself.
const measured = (inches, keys) => ({ value: inches * 32, source: 'measured', readings: Object.fromEntries(keys.map((key) => [key, inches * 32])) })
const taped = (w, h, d) => ({
  width: measured(w, ['top', 'middle', 'bottom']),
  height: measured(h, ['left', 'right']),
  depth: measured(d, ['left', 'right']),
})
const T = 24   // the board thickness in stored units, 3/4 in
const SIZES = [[35.75, 60, 19.75], [36, 60, 19.75], [48, 84, 22], [72, 96, 24], [95.5, 108, 26], [120, 96, 24], [144, 120, 30]]
const of = (parts, type) => parts.filter((part) => part.type === type)
// Every size, with drawers and without: [name, zone sizes, parts].
async function everySize() {
  const all = []
  for (const [w, h, d] of SIZES) {
    for (const drawers of [true, false]) {
      const { parts, reason } = await balanced(zone(w, h, d), { drawers })
      expect(reason).toBeNull()
      all.push([`${w} x ${h} x ${d} in, drawers ${drawers ? 'on' : 'off'}`, [w, h, d], parts])
    }
  }
  return all
}

// The parts of one type, as a list of one field in inches.
const inches = (parts, type, field) => parts.filter((p) => p.type === type).map((p) => p[field] / 32)

describe('balanced: golden cases', () => {
  for (const c of fixtures.cases) {
    it(c.name, async () => {
      expect(await balanced(c.zone, c.options)).toEqual({ parts: c.parts, reason: null })
    })
  }
})

describe('balanced: the panels at the side walls', () => {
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

  it('ends every rod, tower shelf, toe kick and drawer on the faces of two panels, never on a wall', async () => {
    for (const [name, , parts] of await everySize()) {
      const panels = of(parts, 'panel')
      const held = [...of(parts, 'rod'), ...of(parts, 'shelf').slice(0, -1), ...of(parts, 'kick'), ...of(parts, 'drawer')]
      for (const part of held) {
        expect(panels.some((panel) => panel.x + T === part.x0), `${name}, ${part.id}, left end`).toBe(true)
        expect(panels.some((panel) => panel.x === part.x1), `${name}, ${part.id}, right end`).toBe(true)
      }
    }
  })

  it('hangs the left rods from the wall panel to the tower, and the right rod from the tower to the other wall panel', async () => {
    for (const [name, [w], parts] of await everySize()) {
      const [first, second] = of(parts, 'panel')
      const rods = of(parts, 'rod')
      for (const rod of rods.slice(0, -1)) expect([rod.x0, rod.x1], `${name}, ${rod.id}`).toEqual([T, first.x])
      expect([rods.at(-1).x0, rods.at(-1).x1], name).toEqual([second.x + T, w * 32 - T])
    }
  })

  it('keeps the tower where it was: a whole number of inches wide, starting on a whole inch', async () => {
    for (const [name, , parts] of await everySize()) {
      const [first, second] = of(parts, 'panel')
      expect([first.x % 32, (second.x + T) % 32], name).toEqual([0, 0])
    }
  })

  it('gives the odd 1/32 in to the right bay', async () => {
    const { parts } = await balanced(zone(72 + 1 / 32, 96, 24), { drawers: true })
    expect(of(parts, 'panel').map((panel) => panel.x)).toEqual([960, 1544, 0, 2281])
    expect(of(parts, 'rod').map((rod) => [rod.x0, rod.x1])).toEqual([[24, 960], [24, 960], [1568, 2281]])
  })

  it('is the same four panels and three rods in a space wider than 144 in', async () => {
    const { parts } = await balanced(zone(200, 96, 24), { drawers: true })
    expect(of(parts, 'panel').map((panel) => panel.x)).toEqual([3200, 3880, 0, 6376])
    expect(of(parts, 'rod').map((rod) => [rod.x0, rod.x1])).toEqual([[24, 3200], [24, 3200], [3904, 6376]])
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
})

describe('balanced: height', () => {
  it('starts the tower shelves at 12 in when there are no drawers', async () => {
    const { parts } = await balanced(zone(72, 96, 24), { drawers: false })
    expect(inches(parts, 'shelf', 'y')).toEqual([12, 24, 36, 48, 60, 72, 84])
    expect(parts.filter((p) => p.type === 'drawer' || p.type === 'kick')).toEqual([])
  })

  it('keeps the top shelf within reach under a higher ceiling', async () => {
    const at96 = await balanced(zone(72, 96, 24), { drawers: true })
    const at120 = await balanced(zone(72, 120, 24), { drawers: true })
    expect(at120).toEqual(at96)
  })

  it('lowers the top shelf under a 90 in ceiling and hangs one rod in each bay', async () => {
    const { parts } = await balanced(zone(72, 90, 24), { drawers: true })
    expect(inches(parts, 'shelf', 'y')).toEqual([36, 48, 60, 78])
    expect(inches(parts, 'panel', 'h')).toEqual([77.25, 77.25, 77.25, 77.25])
    expect(inches(parts, 'rod', 'y')).toEqual([68, 68])
    expect(inches(parts, 'rod', 'x0')).toEqual([0.75, 49])
  })
})

describe('balanced: width', () => {
  it('moves the tower with the width', async () => {
    const { parts } = await balanced(zone(60, 96, 24), { drawers: true })
    expect(inches(parts, 'panel', 'x')).toEqual([25, 40.25, 0, 59.25])
    expect(inches(parts, 'rod', 'x0')).toEqual([0.75, 0.75, 41])
    expect(inches(parts, 'rod', 'x1')).toEqual([25, 25, 59.25])
  })
})

describe('balanced: limits', () => {
  it.each([
    ['zone-incomplete', {}],
    ['too-low', zone(72, 60 - 1 / 32, 24)],
    ['too-narrow', zone(35.75 - 1 / 32, 96, 24)],
    ['too-shallow', zone(72, 96, 19.75 - 1 / 32)],
  ])('returns %s and no parts', async (reason, z) => {
    expect(await balanced(z, { drawers: true })).toEqual({ parts: [], reason })
  })

  it('fits the smallest space, 35.75 x 60 x 19.75 in, with hanging bays of 10 1/4 in and 8 in between faces', async () => {
    const { parts, reason } = await balanced(zone(35.75, 60, 19.75), { drawers: true })
    expect(reason).toBeNull()
    expect(inches(parts, 'rod', 'x1').map((x1, i) => x1 - inches(parts, 'rod', 'x0')[i])).toEqual([10.25, 8])
  })
})