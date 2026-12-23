// The rails that fix the unit to the back wall, and the studs their screws go into.
import { describe, expect, it } from 'vitest'
import { MOUNT_DEFAULTS, wallMount } from './index.jsx'
import { balanced } from '../solve/balanced.jsx'
import { hanging } from '../solve/hanging.jsx'
import { shelving } from '../solve/shelving.jsx'
import { buildProblems } from '../validate/index.js'
import fixtures from '../fixtures/mount.json'

const size = (inches) => ({ value: inches * 32, source: 'entered' })
const zone = (w, h, d, extra = {}) => ({ width: size(w), height: size(h), depth: size(d), ...extra })
const found = (id, inches) => ({ id, x: inches * 32, source: 'measured' })
const guess = (id, inches) => ({ id, x: inches * 32, source: 'estimated' })
// Made-up values for the four settings, so the tests can see what each does whatever the
// starting values are. They are test inputs only: none of them is a recommendation.
const SET = { railW: 3.5, screw: 'test screw', screwsPerStud: 2, screwEnd: 1 }
// The four with none chosen, as they were before the owner chose the starting values.
const NONE = { railW: null, screw: null, screwsPerStud: null, screwEnd: null }
const EMPTY = { ready: false, rails: [], fixings: [], screws: null, notes: [] }
const CLEAR = { parts: [], obstacles: [] }

// The Balanced layout at 72 x 96 x 24 in: panels 83 1/4 in tall, sections from 3/4 to 30 in,
// 30 3/4 to 48 1/4 in and 49 to 71 1/4 in, and a top shelf lying on all four panels at 84 in.
const design = async (studs, extra = {}) => {
  const { parts, reason } = await balanced(zone(72, 96, 24), { drawers: true })
  expect(reason).toBeNull()
  return { zone: zone(72, 96, 24, { ...(studs ? { studs: { back: studs } } : {}), ...extra }), parts }
}
const withTop = (whole, change) => ({ ...whole, parts: whole.parts.flatMap((part) => (part.id === 'shelf-5' ? change(part) : [part])) })
const whats = (mount) => mount.notes.map((note) => note.what)

describe('wallMount: golden cases', () => {
  for (const c of fixtures.cases) {
    it(c.name, async () => {
      expect(await wallMount(c.design, c.settings)).toEqual(c.result)
    })
  }
})

describe('wallMount: where a rail goes', () => {
  it('puts a rail in each section, under the top shelf, from face to face', async () => {
    const { ready, rails } = await wallMount(await design())
    expect(ready).toBe(true)
    expect(rails.map((rail) => [rail.id, rail.x0, rail.x1, rail.y, rail.length, rail.under])).toEqual([
      ['rail-1', 24, 960, 2664, 936, ['shelf-5']],
      ['rail-2', 984, 1544, 2664, 560, ['shelf-5']],
      ['rail-3', 1568, 2280, 2664, 712, ['shelf-5']],
    ])
  })

  it('makes a rail for every section of every layout, with nothing in its way at a 3 1/2 in width', async () => {
    const layouts = { balanced, hanging, shelving }
    for (const [name, layout] of Object.entries(layouts)) {
      for (const [w, h, d] of [[36, 60, 19.75], [48, 84, 22], [72, 96, 24], [95.5, 108, 26], [144, 120, 30]]) {
        for (const drawers of [true, false]) {
          const label = `${name} ${w} x ${h} x ${d} in, drawers ${drawers ? 'on' : 'off'}`
          const { parts, reason } = await layout(zone(w, h, d), { drawers })
          expect(reason, label).toBeNull()
          const panels = parts.filter((part) => part.type === 'panel')
          const top = Math.max(...parts.filter((part) => part.type === 'shelf').map((shelf) => shelf.y))
          const { rails, notes } = await wallMount({ zone: zone(w, h, d), parts }, SET)
          expect(rails, label).toHaveLength(panels.length - 1)
          for (const rail of rails) {
            expect(panels.some((panel) => panel.x + 24 === rail.x0), `${label}, ${rail.id}, left end`).toBe(true)
            expect(panels.some((panel) => panel.x === rail.x1), `${label}, ${rail.id}, right end`).toBe(true)
            expect([rail.y, rail.inWay], `${label}, ${rail.id}`).toEqual([top - 24, CLEAR])
          }
          expect(notes.map((note) => note.what), label).toEqual(['studs'])
        }
      }
    }
  })

  it('runs a rail to a side wall where no panel stands there, as in a design saved before the wall panels', async () => {
    const whole = await design()
    const parts = whole.parts.filter((part) => part.id !== 'panel-3' && part.id !== 'panel-4')
    const { rails } = await wallMount({ ...whole, parts })
    expect(rails.map((rail) => [rail.x0, rail.x1])).toEqual([[0, 960], [984, 1544], [1568, 2304]])
    // The right wall is where the space ends, whatever its width.
    const narrow = await balanced(zone(48, 84, 22), { drawers: true })
    const old = narrow.parts.filter((part) => !(part.type === 'panel' && (part.x === 0 || part.x + 24 === 1536)))
    const at48 = await wallMount({ zone: zone(48, 84, 22), parts: old })
    expect(at48.rails).toHaveLength(3)
    expect([at48.rails[0].x0, at48.rails[2].x1]).toEqual([0, 1536])
  })

  it('takes the highest shelf that lies on the panels, whichever is stored first, and looks under one that does not', async () => {
    // A space with no panels: both sides are walls, so two wall-to-wall shelves both qualify.
    const shelf = (id, y) => ({ id, type: 'shelf', x0: 0, x1: 2304, y, z: 0, d: 448, contents: 'folded' })
    for (const parts of [[shelf('shelf-1', 2688), shelf('shelf-2', 1920)], [shelf('shelf-2', 1920), shelf('shelf-1', 2688)]]) {
      const { rails } = await wallMount({ zone: zone(72, 96, 24), parts })
      expect(rails.map((rail) => [rail.x0, rail.x1, rail.y, rail.under])).toEqual([[0, 2304, 2664, ['shelf-1']]])
    }
    // A shelf above the top shelf that lies on no panel, stops short, or starts inside a section, is passed over.
    const whole = await design()
    const over = (x0, x1) => ({ id: 'shelf-9', type: 'shelf', x0, x1, y: 2800, z: 0, d: 448, contents: 'bins' })
    for (const [x0, x1] of [[0, 2304], [0, 500], [300, 700]]) {
      const { rails } = await wallMount({ ...whole, parts: [...whole.parts, over(x0, x1)] })
      expect(rails.map((rail) => [rail.y, rail.under]), `${x0} to ${x1}`).toEqual([[2664, ['shelf-5']], [2664, ['shelf-5']], [2664, ['shelf-5']]])
    }
  })

  it('sits under the halves of a split top shelf as under one board, whichever half is stored first', async () => {
    const whole = await design()
    const split = withTop(whole, (top) => [{ ...top, x1: 1264 }, { ...top, id: 'shelf-6', x0: 1264 }])
    expect(buildProblems(split)).toEqual([])
    const under = [[2664, ['shelf-5']], [2664, ['shelf-5', 'shelf-6']], [2664, ['shelf-6']]]
    expect((await wallMount(split)).rails.map((rail) => [rail.y, rail.under])).toEqual(under)
    // The right half first in the list, as after a split shelf is flipped.
    const flipped = withTop(whole, (top) => [{ ...top, id: 'shelf-6', x0: 1264 }, { ...top, x1: 1264 }])
    expect((await wallMount(flipped)).rails.map((rail) => [rail.y, rail.under])).toEqual(under)
  })

  it('names only the halves that reach over the section, and does not join halves with a gap or at two heights', async () => {
    const whole = await design()
    // The halves meet at 960, the left face of the tower's first panel: the right half lies on that panel.
    const atFace = withTop(whole, (top) => [{ ...top, x1: 960 }, { ...top, id: 'shelf-6', x0: 960 }])
    expect((await wallMount(atFace)).rails.map((rail) => rail.under)).toEqual([['shelf-5'], ['shelf-6'], ['shelf-6']])
    // And at 984, that panel's right face, where the tower's section starts.
    const atRightFace = withTop(whole, (top) => [{ ...top, x1: 984 }, { ...top, id: 'shelf-6', x0: 984 }])
    expect((await wallMount(atRightFace)).rails.map((rail) => rail.under)).toEqual([['shelf-5'], ['shelf-6'], ['shelf-6']])
    const gap = withTop(whole, (top) => [{ ...top, x1: 1200 }, { ...top, id: 'shelf-6', x0: 1300 }])
    expect((await wallMount(gap)).rails.map((rail) => rail.id + rail.x0)).toEqual(['rail-124', 'rail-21568'])
    const step = withTop(whole, (top) => [{ ...top, x1: 1264 }, { ...top, id: 'shelf-6', x0: 1264, y: 2600 }])
    expect((await wallMount(step)).rails.map((rail) => [rail.x0, rail.under])).toEqual([[24, ['shelf-5']]])
  })

  it('takes the furthest reach when shelves at one height overlap', async () => {
    const whole = await design()
    const parts = [...whole.parts, { id: 'shelf-9', type: 'shelf', x0: 1000, x1: 1100, y: 2688, z: 0, d: 448, contents: 'folded' }]
    expect((await wallMount({ ...whole, parts })).rails.map((rail) => rail.y)).toEqual([2664, 2664, 2664])
  })

  it('gives no rail under a top shelf lifted off the panels: it would meet no panel', async () => {
    const lifted = withTop(await design(), (top) => [{ ...top, y: 2689 }])
    const { ready, rails, notes } = await wallMount(lifted, SET)
    expect([ready, rails]).toEqual([true, []])
    expect(notes).toEqual([{
      what: 'no_shelf',
      sections: [{ x0: 24, x1: 960 }, { x0: 984, x1: 1544 }, { x0: 1568, x1: 2280 }],
      message: '3 sections have no shelf lying on the panels across the top, so no rail goes there.',
    }])
  })

  it('gives no rail under a tower\'s own shelves, which end on the panels\' faces, when the top shelf is gone', async () => {
    const whole = await design()
    const { rails, notes } = await wallMount({ ...whole, parts: whole.parts.filter((part) => part.id !== 'shelf-5') }, SET)
    expect(rails).toEqual([])
    expect(whats({ notes })).toEqual(['no_shelf'])
  })

  it('gives no rail where the shelf stops short of a side, on either side', async () => {
    const whole = await design()
    const right = withTop(whole, (top) => [{ ...top, x1: 2000 }])
    expect((await wallMount(right)).rails.map((rail) => rail.x0)).toEqual([24, 984])
    const left = withTop(whole, (top) => [{ ...top, x0: 300 }])
    const { rails, notes } = await wallMount(left)
    expect(rails.map((rail) => rail.x0)).toEqual([984, 1568])
    expect(notes.find((note) => note.what === 'no_shelf')).toEqual({
      what: 'no_shelf', sections: [{ x0: 24, x1: 960 }], message: '1 section has no shelf lying on the panels across the top, so no rail goes there.',
    })
  })

  it('gives no rail under a shelf, or beside a panel, that stands off the back wall', async () => {
    const whole = await design()
    const shelfOff = withTop(whole, (top) => [{ ...top, z: 1, d: 447 }])
    expect((await wallMount(shelfOff)).rails).toEqual([])
    // The panel at the left wall stands 2 in out: a rail at the back would not meet it.
    const panelOff = { ...whole, parts: whole.parts.map((part) => (part.id === 'panel-3' ? { ...part, z: 64, d: 384 } : part)) }
    expect((await wallMount(panelOff)).rails.map((rail) => rail.x0)).toEqual([984, 1568])
  })

  it('gives no rail beside a panel that is shorter or taller than the shelf\'s underside', async () => {
    const whole = await design()
    for (const h of [2663, 2632, 2665]) {
      const parts = whole.parts.map((part) => (part.id === 'panel-4' ? { ...part, h } : part))
      expect((await wallMount({ ...whole, parts })).rails.map((rail) => rail.x0), String(h)).toEqual([24, 984])
    }
  })
})

describe('wallMount: the rail\'s size', () => {
  it('gives a rail no width until the setting is chosen, and the board thickness always', async () => {
    const unset = await wallMount(await design(), NONE)
    expect(unset.rails.map((rail) => [rail.width, rail.thickness])).toEqual([[null, 24], [null, 24], [null, 24]])
    const set = await wallMount(await design(), SET)
    expect(set.rails.map((rail) => [rail.width, rail.thickness])).toEqual([[112, 24], [112, 24], [112, 24]])
  })

  it('takes a width, or an end distance, only as a whole number of 1/32 in above zero, and never rounds one', async () => {
    for (const bad of [0, -3.5, 3.51, '3.5', NaN, Infinity, null]) {
      const width = await wallMount(await design(), { ...SET, railW: bad })
      expect(width.rails.map((rail) => rail.width), String(bad)).toEqual([null, null, null])
      expect(width.notes[0], String(bad)).toMatchObject({ what: 'settings', names: ['railW'] })
      const end = await wallMount(await design(), { ...SET, screwEnd: bad })
      expect(end.notes[0], String(bad)).toMatchObject({ what: 'settings', names: ['screwEnd'] })
    }
    expect((await wallMount(await design(), { ...SET, railW: 3.53125 })).rails[0].width).toBe(113)
    // undefined is a setting not given, so the starting width stands.
    expect((await wallMount(await design(), { ...SET, railW: undefined })).rails[0].width).toBe(MOUNT_DEFAULTS.railW * 32)
  })

  it('takes the board thickness from the settings', async () => {
    const { parts } = await balanced(zone(72, 96, 24), { drawers: true }, { ...(await import('../solve/balanced.jsx')).BALANCED_DEFAULTS, boardT: 0.5 })
    const { rails } = await wallMount({ zone: zone(72, 96, 24), parts }, { ...SET, boardT: 0.5 })
    expect([rails[0].thickness, rails[0].x0, rails[0].y]).toEqual([16, 16, 2672])
  })

  it('lays the settings it is given over the starting values, so a caller may pass only some', async () => {
    const some = await wallMount(await design(), { railW: 3.5 })
    expect(some.rails.map((rail) => [rail.width, rail.thickness])).toEqual([[112, 24], [112, 24], [112, 24]])
    expect((await wallMount(await design(), {})).rails).toHaveLength(3)
    expect((await wallMount(await design(), null)).rails).toHaveLength(3)
    // A setting given as undefined is one not given.
    const blank = await wallMount(await design(), { ...SET, boardT: undefined, rodR: undefined })
    expect(blank.rails.map((rail) => [rail.x0, rail.thickness])).toEqual([[24, 24], [984, 24], [1568, 24]])
  })
})

describe('wallMount: fixings', () => {
  const studs = [found('stud-1', 16), guess('stud-2', 0), guess('stud-3', 32), found('stud-4', 40), found('stud-5', 64), guess('stud-6', 80)]

  it('places one fixing at each found stud behind a rail, and none at a guessed one', async () => {
    const { rails, fixings } = await wallMount(await design(studs), NONE)
    expect(rails.map((rail) => [rail.studs, rail.guessed, rail.near])).toEqual([
      [['stud-1'], [], []],          // stud-2 is at the wall, behind the panel there
      [['stud-4'], ['stud-3'], []],
      [['stud-5'], [], []],          // stud-6 is past the end of the wall
    ])
    expect(fixings).toEqual([
      { id: 'fixing-1', rail: 'rail-1', stud: 'stud-1', x: 512, y: null, screws: null },
      { id: 'fixing-2', rail: 'rail-2', stud: 'stud-4', x: 1280, y: null, screws: null },
      { id: 'fixing-3', rail: 'rail-3', stud: 'stud-5', x: 2048, y: null, screws: null },
    ])
  })

  it('marks each fixing at the middle of the rail\'s width, with the number of screws from the settings', async () => {
    const { fixings } = await wallMount(await design(studs), SET)
    expect(fixings.map((fixing) => [fixing.y, fixing.screws])).toEqual([[2608, 2], [2608, 2], [2608, 2]])
    // An odd width: the middle is taken to the whole unit above it.
    const odd = await wallMount(await design(studs), { ...SET, railW: 3.53125 })
    expect(odd.fixings[0].y).toBe(2664 - 56)
  })

  it('counts a stud as behind a rail only when its middle is between the rail\'s ends', async () => {
    // Rail 1 runs from 24 to 960. A stud on a panel's face line or inside a panel is behind no rail.
    const at = (id, x) => ({ id, x, source: 'measured' })
    const edge = [at('a', 24), at('b', 25), at('c', 959), at('d', 960), at('e', 972), at('f', 984)]
    const { rails, fixings } = await wallMount(await design(edge), NONE)
    expect(rails.map((rail) => rail.studs)).toEqual([['b', 'c'], [], []])
    expect(fixings.map((fixing) => [fixing.stud, fixing.x])).toEqual([['b', 25], ['c', 959]])
  })

  it('gives no screw to a found stud nearer an end than the end distance, once that is chosen', async () => {
    // With an end distance of 1 in (32): 55 and 929 are too near rail 1's ends at 24 and 960; 56 and 928 are not.
    const at = (id, x) => ({ id, x, source: 'measured' })
    const edge = [at('a', 55), at('b', 56), at('c', 928), at('d', 929)]
    const set = await wallMount(await design(edge), SET)
    expect([set.rails[0].studs, set.rails[0].near]).toEqual([['b', 'c'], ['a', 'd']])
    expect(set.rails.map((rail) => rail.near)).toEqual([['a', 'd'], [], []])
    expect(set.fixings.map((fixing) => fixing.stud)).toEqual(['b', 'c'])
    // A guessed stud near an end is a guess, not a found stud that is too near.
    const nearGuess = await wallMount(await design([guess('stud-1', 1)]), SET)
    expect([nearGuess.rails[0].studs, nearGuess.rails[0].guessed, nearGuess.rails[0].near]).toEqual([[], ['stud-1'], []])
    // Not chosen: every found stud between the ends takes a screw, and the settings note says what is missing.
    const unset = await wallMount(await design(edge), { ...SET, screwEnd: null })
    expect([unset.rails[0].studs, unset.rails[0].near]).toEqual([['a', 'b', 'c', 'd'], []])
    expect(unset.notes[0]).toMatchObject({ what: 'settings', names: ['screwEnd'] })
  })

  it('lists the studs behind a rail by where they are, not by their ids or the order they are stored in', async () => {
    const mixed = [found('stud-1', 26), found('stud-2', 10), found('stud-3', 18)]
    const { rails, fixings } = await wallMount(await design(mixed))
    expect(rails[0].studs).toEqual(['stud-2', 'stud-3', 'stud-1'])
    expect(fixings.map((fixing) => [fixing.id, fixing.stud, fixing.x])).toEqual([['fixing-1', 'stud-2', 320], ['fixing-2', 'stud-3', 576], ['fixing-3', 'stud-1', 832]])
  })

  it('counts two found studs at the same place as one', async () => {
    const twice = [found('stud-1', 16), found('stud-2', 16), guess('stud-3', 16)]
    const { rails, fixings } = await wallMount(await design(twice), SET)
    expect([rails[0].studs, rails[0].guessed]).toEqual([['stud-1'], ['stud-3']])
    expect(fixings).toHaveLength(1)
    // A stud found where a guess was, stored after it as the Studs screen stores it, still takes its screw.
    const after = await wallMount(await design([guess('stud-1', 16), found('stud-2', 16)]), SET)
    expect([after.rails[0].studs, after.rails[0].guessed, after.fixings.length]).toEqual([['stud-2'], ['stud-1'], 1])
  })

  it('takes the studs of the back wall only', async () => {
    const { rails, fixings } = await wallMount(await design(null, { studs: { back: [found('stud-1', 16)], left: [found('stud-9', 40)] } }))
    expect(rails.map((rail) => rail.studs)).toEqual([['stud-1'], [], []])
    expect(fixings).toHaveLength(1)
  })

  it('takes a number of screws only as a whole number above zero', async () => {
    for (const screwsPerStud of [0, -1, 1.5, '2', NaN, null]) {
      const { fixings, notes, screws } = await wallMount(await design(studs), { ...SET, screwsPerStud })
      expect(fixings.map((fixing) => fixing.screws), String(screwsPerStud)).toEqual([null, null, null])
      expect(notes[0], String(screwsPerStud)).toMatchObject({ what: 'settings', names: ['screwsPerStud'] })
      expect(screws, String(screwsPerStud)).toBeNull()
    }
  })
})

describe('wallMount: the screws to buy', () => {
  const studs = [found('stud-1', 16), found('stud-4', 40), found('stud-5', 64), found('stud-7', 20)]

  it('counts the screws for every fixing, under the screw\'s name, once all four settings are chosen', async () => {
    const { fixings, screws } = await wallMount(await design(studs), { ...SET, screw: '  test screw ' })
    expect(fixings).toHaveLength(4)
    expect(screws).toEqual({ name: 'test screw', count: 8 })
    expect((await wallMount(await design(), SET)).screws).toEqual({ name: 'test screw', count: 0 })
  })

  it('counts nothing while any one of the four is not chosen', async () => {
    for (const name of ['railW', 'screw', 'screwsPerStud', 'screwEnd']) {
      const { screws, notes } = await wallMount(await design(studs), { ...SET, [name]: null })
      expect(screws, name).toBeNull()
      expect(notes[0].names, name).toEqual([name])
    }
    expect((await wallMount(await design(studs), NONE)).screws).toBeNull()
  })

  it('takes the screw only as text that is not blank', async () => {
    for (const screw of [8, true, ['#8'], '', '   ']) {
      const { screws, notes } = await wallMount(await design(studs), { ...SET, screw })
      expect(screws, String(screw)).toBeNull()
      expect(notes[0], String(screw)).toMatchObject({ what: 'settings', names: ['screw'] })
    }
  })
})

describe('wallMount: what is in the way of a rail', () => {
  it('names a shelf, a divider, a drawer and a rod in the space a rail needs, once the rail has a width', async () => {
    const whole = await design()
    const parts = [...whole.parts,
      { id: 'rod-9', type: 'rod', x0: 24, x1: 960, y: 2600, z: 30, contents: 'mixed' },
      // A tower shelf 1 in under the top shelf, and the divider the editor stands on a split shelf under it.
      { id: 'shelf-9', type: 'shelf', x0: 984, x1: 1544, y: 2656, z: 0, d: 448, contents: 'folded' },
      { id: 'divider-9', type: 'divider', x: 1252, y0: 2304, h: 360, z: 0, d: 432 },
      { id: 'drawer-9', type: 'drawer', x0: 1568, x1: 2280, y0: 2400, h: 264, z: 0, d: 448, contents: 'folded' }]
    const set = await wallMount({ ...whole, parts }, SET)
    expect(set.rails.map((rail) => rail.inWay.parts)).toEqual([['rod-9'], ['shelf-9', 'divider-9'], ['drawer-9']])
    expect(set.notes.find((note) => note.what === 'in_way')).toEqual({ what: 'in_way', rails: ['rail-1', 'rail-2', 'rail-3'], message: 'Rod 9 is in the way of Rail 1. Shelf 9 and Divider 9 are in the way of Rail 2. Drawer 9 is in the way of Rail 3.' })
    // With no width there is no space to be in the way of.
    const unset = await wallMount({ ...whole, parts }, NONE)
    expect(unset.rails.map((rail) => rail.inWay)).toEqual([CLEAR, CLEAR, CLEAR])
    expect(whats(unset)).toEqual(['settings', 'studs'])
  })

  it('does not count what only touches the rail: the panels at its ends and the shelf over it', async () => {
    const { rails } = await wallMount(await design(), SET)
    expect(rails.map((rail) => rail.inWay)).toEqual([CLEAR, CLEAR, CLEAR])
  })

  it('names an obstacle on the back wall where a rail goes, to 1/32 in, and not one below it or in front of it', async () => {
    const at = (id, y0, y1, z0, z1) => ({ id, kind: 'outlet', source: 'measured', x0: 320, x1: 448, y0, y1, z0, z1 })
    // The rail's space runs from 2552 to 2664 up the wall and 3/4 in out from it.
    const obstacles = [at('o-1', 2600, 2700, 0, 16), at('o-2', 2000, 2552, 0, 16), at('o-3', 2600, 2700, 24, 60), at('o-4', 2000, 2553, 0, 16)]
    const { rails, notes } = await wallMount(await design(null, { obstacles }), SET)
    expect(rails.map((rail) => rail.inWay.obstacles)).toEqual([['o-1', 'o-4'], [], []])
    // Two outlets are in the way of the first rail. The name is said once.
    expect(notes.find((note) => note.what === 'in_way')).toEqual({ what: 'in_way', rails: ['rail-1'], message: 'The outlet is in the way of Rail 1.' })
    const mixed = [at('o-1', 2600, 2700, 0, 16), { ...at('o-7', 2600, 2700, 0, 16), kind: 'vent', x0: 500, x1: 600 }, { ...at('o-8', 2600, 2700, 0, 16), kind: 'gizmo', x0: 700, x1: 800 }]
    expect((await wallMount(await design(null, { obstacles: mixed }), SET)).notes.find((note) => note.what === 'in_way').message)
      .toBe('The outlet, the vent and something you marked are in the way of Rail 1.')
    expect(whats({ notes })).toEqual(['studs', 'in_way'])
    // In only the front 1/32 in of the space, and in only its top 1/32 in.
    const front = await wallMount(await design(null, { obstacles: [at('o-5', 2600, 2640, 23, 60)] }), SET)
    expect(front.rails[0].inWay.obstacles).toEqual(['o-5'])
    const top = await wallMount(await design(null, { obstacles: [at('o-6', 2663, 2700, 0, 16)] }), SET)
    expect(top.rails[0].inWay.obstacles).toEqual(['o-6'])
  })

  it('places an obstacle from the wall it was measured from: the right wall, the ceiling or the front', async () => {
    const base = { kind: 'outlet', source: 'measured', x0: 320, x1: 448, y0: 2600, y1: 2700, z0: 0, z1: 16 }
    const obstacles = [
      { ...base, id: 'o-1', from: { x: 'right' } },                                          // 10 to 14 in from the right wall: behind rail 3
      { ...base, id: 'o-2', from: { y: 'ceiling' }, y0: 420, y1: 500 },                      // 13 1/8 to 15 5/8 in down from the ceiling: behind rail 1
      { ...base, id: 'o-3', from: { z: 'front' }, x0: 1056, x1: 1184, z0: 752, z1: 768 },    // at the back wall, measured from the front: behind rail 2
    ]
    const { rails } = await wallMount(await design(null, { obstacles }), SET)
    expect(rails.map((rail) => rail.inWay.obstacles)).toEqual([['o-2'], ['o-3'], ['o-1']])
  })
})

describe('wallMount: notes', () => {
  const message = 'The rails and their wall screws are not in the cut list or the shopping list yet.'
  // Once the rail has a width it is in the cut list, so only its screws are missing.
  const screwsOnly = 'The wall screws for the rails are not in the shopping list yet.'

  it('says first that the rails and screws are in no list, naming what is still to choose', async () => {
    expect((await wallMount(await design(), NONE)).notes[0]).toEqual({
      what: 'settings',
      names: ['railW', 'screw', 'screwsPerStud', 'screwEnd'],
      choose: 'Still to choose: the width of the rail, the screw, the number of screws at each stud and how near the end of a rail a screw may go.',
      message,
    })
    expect((await wallMount(await design(), { ...SET, railW: null, screwsPerStud: null })).notes[0]).toEqual({
      what: 'settings',
      names: ['railW', 'screwsPerStud'],
      choose: 'Still to choose: the width of the rail and the number of screws at each stud.',
      message,
    })
    expect((await wallMount(await design(), { ...SET, screw: '  ' })).notes[0]).toEqual({ what: 'settings', names: ['screw'], choose: 'Still to choose: the screw.', message: screwsOnly })
    expect((await wallMount(await design(), { ...SET, screwsPerStud: null, screwEnd: null })).notes[0].message).toBe(screwsOnly)
    expect(whats(await wallMount(await design(), SET))).toEqual(['studs'])
  })

  it('says when no stud is marked as found, whether none is marked or all are guesses', async () => {
    const note = { what: 'studs', message: 'No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.' }
    expect((await wallMount(await design(), SET)).notes).toEqual([note])
    expect((await wallMount(await design([guess('stud-1', 16), guess('stud-2', 32)]), SET)).notes).toEqual([note])
    expect((await wallMount(await design([]), SET)).notes).toEqual([note])
  })

  it('names the rails with no stud that takes a screw, once a stud is found somewhere', async () => {
    const one = await wallMount(await design([found('stud-1', 16), guess('stud-2', 40)]), SET)
    expect(one.rails.map((rail) => [rail.studs, rail.guessed])).toEqual([[['stud-1'], []], [[], ['stud-2']], [[], []]])
    expect(one.notes).toEqual([{ what: 'no_stud', rails: ['rail-2', 'rail-3'], message: '2 rails have no found stud a screw can go into.' }])
    const two = await wallMount(await design([found('stud-1', 16), found('stud-2', 60)]), SET)
    expect(two.notes).toEqual([{ what: 'no_stud', rails: ['rail-2'], message: '1 rail has no found stud a screw can go into.' }])
  })

  it('names every rail, and does not say no stud is found, when the only found stud is behind a panel or too near an end', async () => {
    const behindPanel = await wallMount(await design([{ id: 'stud-1', x: 972, source: 'measured' }]), SET)
    expect(behindPanel.fixings).toEqual([])
    expect(behindPanel.notes).toEqual([{ what: 'no_stud', rails: ['rail-1', 'rail-2', 'rail-3'], message: '3 rails have no found stud a screw can go into.' }])
    const nearEnd = await wallMount(await design([{ id: 'stud-1', x: 30, source: 'measured' }]), SET)
    expect([nearEnd.rails[0].near, whats(nearEnd)]).toEqual([['stud-1'], ['no_stud']])
  })

  it('has no notes when every setting is chosen and every rail has a stud that takes a screw', async () => {
    const all = [found('stud-1', 16), found('stud-2', 40), found('stud-3', 60)]
    const { notes, fixings, screws } = await wallMount(await design(all), SET)
    expect([notes, fixings.length, screws]).toEqual([[], 3, { name: 'test screw', count: 6 }])
  })

  it('never stops anything for a note: a design with notes is still ready', async () => {
    const whole = await design([guess('stud-1', 16)])
    const mount = await wallMount(withTop(whole, (top) => [{ ...top, x1: 2000 }]), NONE)
    expect(mount.ready).toBe(true)
    expect(whats(mount)).toEqual(['settings', 'no_shelf', 'studs'])
    expect(Object.keys(mount).sort()).toEqual(['fixings', 'notes', 'rails', 'ready', 'screws'])
  })
})

describe('wallMount', () => {
  it('is not ready, with empty lists, until the space has all three sizes', async () => {
    const whole = await design()
    for (const dim of ['width', 'height', 'depth']) {
      for (const value of [null, 0]) {
        const missing = { ...whole.zone, [dim]: { value, source: null } }
        expect(await wallMount({ ...whole, zone: missing }), `${dim} ${value}`).toEqual(EMPTY)
      }
    }
    expect(await wallMount({ zone: {}, parts: [] })).toEqual(EMPTY)
    expect(await wallMount(null)).toEqual(EMPTY)
    expect(await wallMount(undefined)).toEqual(EMPTY)
  })

  it('is not ready when a part cannot be read', async () => {
    const whole = await design()
    expect(await wallMount({ ...whole, parts: [...whole.parts, { id: 'hook-1', type: 'hook', x: 100, y: 2000 }] })).toEqual(EMPTY)
    expect(await wallMount({ ...whole, parts: undefined })).toEqual(EMPTY)
  })

  it('is ready with no rail for a space with no parts: one section, no shelf', async () => {
    expect(await wallMount({ zone: zone(72, 96, 24), parts: [] }, SET)).toEqual({
      ready: true,
      rails: [],
      fixings: [],
      screws: { name: 'test screw', count: 0 },
      notes: [{ what: 'no_shelf', sections: [{ x0: 0, x1: 2304 }], message: '1 section has no shelf lying on the panels across the top, so no rail goes there.' }],
    })
  })

  it('starts with the four values the owner chose on 2026-12-23, so a design has rails to cut and screws to buy', async () => {
    expect([MOUNT_DEFAULTS.railW, MOUNT_DEFAULTS.screw, MOUNT_DEFAULTS.screwsPerStud, MOUNT_DEFAULTS.screwEnd])
      .toEqual([3.5, '#10 x 2 1/2 in washer-head wood screw', 1, 1])
    const mount = await wallMount(await design([found('stud-1', 16), found('stud-2', 40)]))
    expect(mount.rails.map((rail) => rail.width)).toEqual([112, 112, 112])
    expect(mount.fixings.map((fixing) => [fixing.rail, fixing.screws])).toEqual([['rail-1', 1], ['rail-2', 1]])
    expect(mount.screws).toEqual({ name: '#10 x 2 1/2 in washer-head wood screw', count: 2 })
    expect(whats(mount)).toEqual(['no_stud'])
  })

  it('returns a Promise, changes nothing it is given, and gives the same answer twice', async () => {
    const freeze = (value) => {
      if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze)
      return value
    }
    const whole = freeze(await design([found('stud-9', 26), guess('stud-2', 10), found('stud-5', 18)]))
    const settings = freeze({ ...SET })
    expect(wallMount(whole, settings)).toBeInstanceOf(Promise)
    const first = await wallMount(whole, settings)
    expect(await wallMount(whole, settings)).toEqual(first)
    expect(first.fixings).toHaveLength(2)
  })
})
