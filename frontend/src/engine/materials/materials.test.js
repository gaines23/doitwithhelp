import { describe, expect, it } from 'vitest'
import { MATERIALS_DEFAULTS, cutList, partLabel, sheetPlan, shoppingList } from './index.js'
import { validateParts } from '../schema.js'
import { sections } from '../geometry/sections.jsx'
import { wallMount } from '../mount/index.jsx'
import { BALANCED_DEFAULTS, balanced } from '../solve/balanced.jsx'
import { hanging } from '../solve/hanging.jsx'
import { shelving } from '../solve/shelving.jsx'
import fixtures from '../fixtures/materials.json'
import sheetFixtures from '../fixtures/sheets.json'
import shoppingFixtures from '../fixtures/shopping.json'

const T = 24   // the board thickness in stored units, 3/4 in

// A measured space: every reading is the size itself.
const dimension = (inches, keys) => ({
  value: inches * 32,
  source: 'measured',
  readings: Object.fromEntries(keys.map((key) => [key, inches * 32])),
})
const zone = (w, h, d) => ({
  width: dimension(w, ['top', 'middle', 'bottom']),
  height: dimension(h, ['left', 'right']),
  depth: dimension(d, ['left', 'right']),
})

const LAYOUTS = { balanced, hanging, shelving }
const SIZES = [[36, 60, 19.75], [48, 84, 22], [60, 90, 24], [72, 96, 24], [95.5, 108, 26], [144, 120, 30]]

// Every layout at every size, with drawers and without: [name, design].
async function everyLayout() {
  const designs = []
  for (const [name, layout] of Object.entries(LAYOUTS)) {
    for (const [w, h, d] of SIZES) {
      for (const drawers of [true, false]) {
        const { parts, reason } = await layout(zone(w, h, d), { drawers })
        expect(reason).toBeNull()
        designs.push([`${name} ${w} x ${h} x ${d} in, drawers ${drawers ? 'on' : 'off'}`, { zone: zone(w, h, d), parts }])
      }
    }
  }
  return designs
}

describe('validateParts', () => {
  it('passes every part the layouts make', async () => {
    for (const [, design] of await everyLayout()) expect(validateParts(design.parts)).toEqual([])
  })
})

describe('cutList: golden cases', () => {
  for (const c of fixtures.cases) {
    it(c.name, async () => {
      // A case's settings are laid over the starting ones. A case with none uses those.
      expect(await cutList(c.design, c.options, c.settings && { ...MATERIALS_DEFAULTS, ...c.settings })).toEqual({ screws: null, ...c.result })
    })
  }
})

// The milestone's check. The stored sizes fill the measured space with no gaps, each
// row's cut size and its named allowances come to its stored size, and every stored
// part is a row or is named as left out.
describe('cutList: the list adds up to the measured space', () => {
  it('makes a list for every layout', async () => {
    for (const [name, design] of await everyLayout()) {
      const list = await cutList(design)
      expect(list.blockers, name).toEqual([])
      expect(list.ready, name).toBe(true)
    }
  })

  it('has every stored part in exactly one row, or among the drawers left out', async () => {
    for (const [name, design] of await everyLayout()) {
      const { rows, leftOut } = await cutList(design)
      const drawers = leftOut.find((entry) => entry.what === 'drawers')?.parts ?? []
      const listed = [...rows.flatMap((row) => row.parts), ...drawers]
      expect([...listed].sort(), name).toEqual(design.parts.map((part) => part.id).sort())
      expect(drawers.sort(), name).toEqual(design.parts.filter((part) => part.type === 'drawer').map((part) => part.id).sort())
    }
  })

  it('cuts every row at its stored size less its named allowances', async () => {
    for (const [name, design] of await everyLayout()) {
      const byId = new Map(design.parts.map((part) => [part.id, part]))
      for (const row of (await cutList(design)).rows) {
        const taken = (side) => row.allowances.filter((a) => a.on === side).reduce((sum, a) => sum + a.amount, 0)
        expect(row.length + taken('length'), `${name}, ${row.label}`).toBe(row.nominal.length)
        if (row.width !== null) expect(row.width + taken('width'), `${name}, ${row.label}`).toBe(row.nominal.width)
        for (const a of row.allowances) expect(['length', 'width'], `${name}, ${row.label}`).toContain(a.on)

        // A rail has no stored part: its size is checked with the rails, further down.
        if (row.type === 'rail') {
          expect(row.thickness, `${name}, ${row.label}`).toBe(T)
          continue
        }

        // The stored size is what the parts say, not something the row made up.
        const stored = row.parts.map((id) => byId.get(id))
        const first = stored[0]
        const span = stored.reduce((sum, part) => sum + (part.x1 - part.x0), 0)
        const expected = {
          panel: { length: first.h, width: first.d },
          divider: { length: first.h, width: first.d },
          shelf: { length: span, width: first.d },
          kick: { length: span, width: first.h },
          rod: { length: span, width: null },
        }[row.type]
        expect(row.nominal, `${name}, ${row.label}`).toEqual(expected)
        expect(row.thickness, `${name}, ${row.label}`).toBe(row.type === 'rod' ? null : T)
      }
    }
  })

  it('fills the width with no gaps: every row that runs side to side ends on a wall or a board', async () => {
    for (const [name, design] of await everyLayout()) {
      const W = design.zone.width.value
      const byId = new Map(design.parts.map((part) => [part.id, part]))
      const panels = design.parts.filter((part) => part.type === 'panel')

      // Panels and the open spaces between them come to the width exactly.
      const open = sections(design.parts, W, T).reduce((sum, s) => sum + (s.x1 - s.x0), 0)
      expect(open + panels.length * T, name).toBe(W)

      for (const row of (await cutList(design)).rows) {
        if (!['shelf', 'kick', 'rod'].includes(row.type)) continue
        const stored = row.parts.map((id) => byId.get(id))
        const x0 = stored[0].x0
        const x1 = stored[stored.length - 1].x1
        expect(x1 - x0, `${name}, ${row.label}`).toBe(row.nominal.length)

        // A shelf may also lie on top of the panels it crosses, as a top shelf does.
        const top = row.type === 'shelf' ? stored[0].y - T : null
        const left = x0 === 0 || panels.some((p) => p.x + T === x0 || (p.h === top && p.x <= x0 && x0 < p.x + T))
        const right = x1 === W || panels.some((p) => p.x === x1 || (p.h === top && p.x < x1 && x1 <= p.x + T))
        expect(left, `${name}, ${row.label}, left end`).toBe(true)
        expect(right, `${name}, ${row.label}, right end`).toBe(true)
      }
    }
  })

  it('fills the height of a drawer stack with no gaps: toe kick, drawers, then the shelf', async () => {
    for (const [name, design] of await everyLayout()) {
      const drawers = design.parts.filter((part) => part.type === 'drawer').sort((a, b) => a.y0 - b.y0)
      if (drawers.length === 0) continue
      const kick = design.parts.find((part) => part.type === 'kick')
      const shelf = design.parts
        .filter((part) => part.type === 'shelf' && part.x0 === drawers[0].x0 && part.x1 === drawers[0].x1)
        .sort((a, b) => a.y - b.y)[0]

      const { rows } = await cutList(design)
      const kickRow = rows.find((row) => row.id === kick.id)
      const shelfRow = rows.find((row) => row.id === shelf.id)
      const stack = drawers.reduce((sum, drawer) => sum + drawer.h, 0)
      expect(drawers[0].y0, name).toBe(kickRow.nominal.width)
      expect(kickRow.nominal.width + stack + shelfRow.thickness, name).toBe(shelf.y)
    }
  })

  it('stands every panel from the floor to the underside of the top shelf', async () => {
    for (const [name, design] of await everyLayout()) {
      const { rows } = await cutList(design)
      const top = Math.max(...design.parts.filter((part) => part.type === 'shelf').map((part) => part.y))
      for (const row of rows.filter((r) => r.type === 'panel')) {
        expect(row.nominal.length + row.thickness, `${name}, ${row.label}`).toBe(top)
      }
    }
  })
})

describe('cutList', () => {
  const design = fixtures.cases[0].design

  it('leaves the design it was given unchanged', async () => {
    const before = JSON.stringify(design)
    await cutList(design)
    expect(JSON.stringify(design)).toBe(before)
  })

  it('gives the same list every time', async () => {
    expect(await cutList(design)).toEqual(await cutList(design))
  })

  it('lists nothing at all when it is not ready', async () => {
    for (const c of fixtures.cases.filter((c) => !c.result.ready)) {
      const list = await cutList(c.design, c.options)
      expect(list.blockers.length, c.name).toBeGreaterThan(0)
      expect([list.rows, list.leftOut], c.name).toEqual([[], []])
    }
  })

  it('reads the board thickness from the settings, and checks the design with the same one', async () => {
    const half = { boardT: 0.5 }
    const { parts } = await balanced(zone(72, 96, 24), { drawers: true }, { ...BALANCED_DEFAULTS, ...half })
    const list = await cutList({ zone: zone(72, 96, 24), parts }, {}, { ...MATERIALS_DEFAULTS, ...half })
    expect(list.ready).toBe(true)
    // Ten boards from the stored parts and a rail for each of the three sections.
    expect(list.rows.filter((row) => row.type !== 'rod').map((row) => row.thickness)).toEqual(Array(13).fill(16))
    
    // The same parts at the usual thickness no longer meet, so there is no list.
    expect((await cutList({ zone: zone(72, 96, 24), parts })).ready).toBe(false)
  })

  it('finds what holds an end at a wall with the board thickness from the settings', async () => {
    // At 1/2 in the shelf rests on the panel at the wall. At 3/4 in it would not.
    const parts = [
      { id: 'panel-1', type: 'panel', x: 0, h: 1000, z: 0, d: 448 },
      { id: 'panel-2', type: 'panel', x: 1000, h: 1000, z: 0, d: 448 },
      { id: 'shelf-1', type: 'shelf', x0: 0, x1: 1016, y: 1016, z: 0, d: 448, contents: 'folded' },
    ]
    const list = await cutList({ zone: zone(72, 96, 24), parts }, {}, { ...MATERIALS_DEFAULTS, boardT: 0.5 })
    expect(list.ready).toBe(true)
    expect(list.leftOut.map((entry) => entry.what)).toEqual(['fixings'])
  })

  it('takes the list of what must be measured from the options', async () => {
    const list = await cutList(design, { required: ['width', 'opening.left'] })
    expect(list.blockers).toEqual([{ reason: 'measure', message: 'Measure the space with a tape first.', paths: ['opening.left'] }])
  })

  it('needs width, height and depth measured when the options name nothing', async () => {
    const typed = { ...design, zone: { ...design.zone, height: { value: 3072, source: 'entered' } } }
    expect((await cutList(typed)).blockers.map((b) => b.paths)).toEqual([['height.left', 'height.right']])
  })
})

// The rails are worked out by wallMount: see mount/mount.test.jsx for where one goes.
// These check that each is a row to cut.
describe('cutList: the rails that fix the unit to the wall', () => {
  // A rail width for these tests only. It is made up, and is not a recommendation.
  const WITH_RAILS = { ...MATERIALS_DEFAULTS, railW: 3.5 }
  const NO_RAILS = { ...MATERIALS_DEFAULTS, railW: null }
  const RAIL_W = 112
  const railsOf = (rows) => rows.filter((row) => row.type === 'rail')

  it('has no rail row while the rail has no width', async () => {
    for (const [name, design] of await everyLayout()) {
      expect(railsOf((await cutList(design, {}, NO_RAILS)).rows), name).toEqual([])
    }
  })

  it('has one row for each rail wallMount gives, at the rail\'s length and the rail width', async () => {
    for (const [name, design] of await everyLayout()) {
      const { rails } = await wallMount(design, WITH_RAILS)
      expect(rails.length, name).toBeGreaterThan(0)
      expect(railsOf((await cutList(design, {}, WITH_RAILS)).rows), name).toEqual(rails.map((rail, i) => ({
        id: `rail-${i + 1}`,
        label: `Rail ${i + 1}`,
        type: 'rail',
        parts: [],
        length: rail.x1 - rail.x0,
        width: RAIL_W,
        thickness: T,
        nominal: { length: rail.x1 - rail.x0, width: RAIL_W },
        allowances: [],
      })))
    }
  })

  it('cuts a rail to fit between the faces of its section: every layout has one in each section', async () => {
    for (const [name, design] of await everyLayout()) {
      const spans = sections(design.parts, design.zone.width.value, T).map((section) => section.x1 - section.x0)
      expect(railsOf((await cutList(design, {}, WITH_RAILS)).rows).map((row) => row.length), name).toEqual(spans)
    }
  })

  it('puts the rails after the other boards and before the rods, and changes no other row', async () => {
    const ORDER = ['panel', 'shelf', 'divider', 'kick', 'rail', 'rod']
    for (const [name, design] of await everyLayout()) {
      const { rows } = await cutList(design, {}, WITH_RAILS)
      const places = rows.map((row) => ORDER.indexOf(row.type))
      expect(places, name).toEqual(places.toSorted((a, b) => a - b))
      expect(rows.filter((row) => row.type !== 'rail'), name).toEqual((await cutList(design, {}, NO_RAILS)).rows)
    }
  })

  it('still has every stored part in exactly one row or among the drawers, and no part in a rail\'s row', async () => {
    for (const [name, design] of await everyLayout()) {
      const { rows, leftOut } = await cutList(design, {}, WITH_RAILS)
      const drawers = leftOut.find((entry) => entry.what === 'drawers')?.parts ?? []
      expect([...rows.flatMap((row) => row.parts), ...drawers].sort(), name).toEqual(design.parts.map((part) => part.id).sort())
      expect(new Set(rows.map((row) => row.id)).size, name).toBe(rows.length)
    }
  })

  it('leaves out what it left out before: a rail is a board, not a fixing', async () => {
    for (const [name, design] of await everyLayout()) {
      expect((await cutList(design, {}, WITH_RAILS)).leftOut, name).toEqual((await cutList(design, {}, NO_RAILS)).leftOut)
    }
  })

  it('lists no rail for a design that is not ready, whatever the rail width', async () => {
    for (const c of fixtures.cases.filter((c) => !c.result.ready)) {
      expect((await cutList(c.design, c.options, WITH_RAILS)).rows, c.name).toEqual([])
    }
  })

  it('has no rail for a section whose top shelf is lifted off the panels', async () => {
    const { parts } = await balanced(zone(72, 96, 24), { drawers: false })
    const top = parts.filter((part) => part.type === 'shelf').reduce((a, b) => (b.y > a.y ? b : a))
    const lifted = parts.map((part) => (part === top ? { ...part, y: part.y + 32 } : part))
    const list = await cutList({ zone: zone(72, 96, 24), parts: lifted }, {}, WITH_RAILS)
    expect(list.ready).toBe(true)
    expect(railsOf(list.rows)).toEqual([])
  })

  it('cuts a rail as thick as the boards in the settings, between the faces that thickness gives', async () => {
    const half = { boardT: 0.5 }
    const { parts } = await balanced(zone(72, 96, 24), { drawers: true }, { ...BALANCED_DEFAULTS, ...half })
    const list = await cutList({ zone: zone(72, 96, 24), parts }, {}, { ...WITH_RAILS, ...half })
    const rails = railsOf(list.rows)
    expect(rails.map((row) => row.thickness)).toEqual([16, 16, 16])
    expect(rails.map((row) => row.length)).toEqual(sections(parts, 2304, 16).map((section) => section.x1 - section.x0))
  })

  it('never rounds a rail width: one that is not a whole number of 1/32 in gives no rail', async () => {
    const design = { zone: zone(72, 96, 24), parts: (await balanced(zone(72, 96, 24), { drawers: false })).parts }
    for (const railW of [3.51, 0, -3.5, '3.5', NaN]) {
      expect(railsOf((await cutList(design, {}, { ...MATERIALS_DEFAULTS, railW })).rows), String(railW)).toEqual([])
    }
    expect(railsOf((await cutList(design, {}, { ...MATERIALS_DEFAULTS, railW: 3.53125 })).rows).map((row) => row.width)).toEqual([113, 113, 113])
  })

  it('lists the rails of every golden design that is ready, whatever else the design holds, and changes nothing else', async () => {
    let listed = 0
    for (const c of fixtures.cases.filter((c) => c.result.ready)) {
      const { rails } = await wallMount(c.design, WITH_RAILS)
      const list = await cutList(c.design, c.options, WITH_RAILS)
      const without = await cutList(c.design, c.options, NO_RAILS)
      expect(railsOf(list.rows).map((row) => [row.id, row.length]), c.name).toEqual(rails.map((rail) => [rail.id, rail.length]))
      expect(list.rows.filter((row) => row.type !== 'rail'), c.name).toEqual(without.rows)
      expect(list.leftOut, c.name).toEqual(without.leftOut)
      listed += rails.length
    }
    // The golden designs with a rail include one with doors and tool answers, one the screen
    // sends a list of what to measure for, one with a divider, one with a split top shelf,
    // one with no rod and one with ends only a wall holds.
    expect(listed).toBeGreaterThan(0)
  })

  it('lists a rail whatever is behind it or in its way: a found stud, a guessed stud, a part, an obstacle', async () => {
    const { parts } = await balanced(zone(72, 96, 24), { drawers: false })
    const plain = railsOf((await cutList({ zone: zone(72, 96, 24), parts }, {}, WITH_RAILS)).rows)
    expect(plain).toHaveLength(3)
    // Each is in the first section, which runs from 3/4 in to 30 in. The rail's space is the
    // 3 1/2 in under the top shelf, 3/4 in out from the wall.
    const shelf = { id: 'shelf-99', type: 'shelf', x0: 24, x1: 960, y: 2656, z: 0, d: 448, contents: 'folded' }
    const outlet = { id: 'o-1', kind: 'outlet', source: 'measured', x0: 320, x1: 448, y0: 2560, y1: 2660, z0: 0, z1: 16 }
    const designs = {
      'a found stud': [{ zone: { ...zone(72, 96, 24), studs: { back: [{ id: 'stud-1', x: 512, source: 'measured' }] } }, parts }, (rail) => rail.studs],
      'a guessed stud': [{ zone: { ...zone(72, 96, 24), studs: { back: [{ id: 'stud-1', x: 512, source: 'estimated' }] } }, parts }, (rail) => rail.guessed],
      'a part in the way': [{ zone: zone(72, 96, 24), parts: [...parts, shelf] }, (rail) => rail.inWay.parts],
      'an obstacle in the way': [{ zone: { ...zone(72, 96, 24), obstacles: [outlet] }, parts }, (rail) => rail.inWay.obstacles],
    }
    for (const [name, [design, what]] of Object.entries(designs)) {
      // The design has what its name says: wallMount names it on the first rail.
      expect(what((await wallMount(design, WITH_RAILS)).rails[0]), name).toHaveLength(1)
      const list = await cutList(design, {}, WITH_RAILS)
      expect(list.ready, name).toBe(true)
      expect(railsOf(list.rows), name).toEqual(plain)
    }
  })

  it('lists one rail, and twelve in order: Rail 10 comes after Rail 9', async () => {
    // Panels 3/4 in thick with the same space between each pair, under one top shelf.
    const design = (count, inches) => {
      const step = (inches * 32 - T) / count
      const panels = Array.from({ length: count + 1 }, (_, i) => ({ id: `panel-${i + 1}`, type: 'panel', x: i * step, h: 2664, z: 0, d: 448 }))
      const shelf = { id: 'shelf-1', type: 'shelf', x0: 0, x1: inches * 32, y: 2688, z: 0, d: 448, contents: 'bins' }
      return { zone: zone(inches, 96, 24), parts: [...panels, shelf] }
    }
    for (const [count, inches] of [[1, 24], [12, 144]]) {
      const list = await cutList(design(count, inches), {}, WITH_RAILS)
      expect(list.ready, `${count}`).toBe(true)
      const numbers = Array.from({ length: count }, (_, i) => i + 1)
      expect(railsOf(list.rows).map((row) => [row.id, row.label]), `${count}`).toEqual(numbers.map((n) => [`rail-${n}`, `Rail ${n}`]))
    }
  })

  it('writes nothing to the design or the settings, even a value that is already there', async () => {
    // A frozen object throws when it is written to, so this also catches a write that changes
    // nothing. The design and the settings are made here: no earlier test has passed them to cutList.
    const frozen = (value) => {
      if (value !== null && typeof value === 'object') {
        Object.values(value).forEach(frozen)
        Object.freeze(value)
      }
      return value
    }
    const design = frozen({ zone: zone(72, 96, 24), parts: (await balanced(zone(72, 96, 24), { drawers: true })).parts })
    // The last has no rail width at all, as a caller from before the rails gives them.
    const older = Object.fromEntries(Object.entries(MATERIALS_DEFAULTS).filter(([name]) => name !== 'railW'))
    for (const settings of [{ ...WITH_RAILS }, { ...NO_RAILS }, older]) {
      expect((await cutList(design, {}, frozen(settings))).ready).toBe(true)
    }
  })
})

// The screws are counted by wallMount: see mount/mount.test.jsx for which studs take one.
// These check that the cut list carries the count for the shopping list.
describe('cutList: the screws that fix the rails to the wall', () => {
  // Values for these tests only. They are made up, and are not a recommendation.
  const CHOSEN = { ...MATERIALS_DEFAULTS, railW: 3.5, screw: 'a made-up screw', screwsPerStud: 2, screwEnd: 1 }
  // Found studs at 16 in, 40 in and 60 in from the left wall, and a guessed one at 20 in.
  const studs = [[16, 'measured'], [20, 'estimated'], [40, 'measured'], [60, 'measured']]
    .map(([inches, source], i) => ({ id: `stud-${i + 1}`, x: inches * 32, source }))
  const withStuds = async () => {
    const { parts } = await balanced(zone(72, 96, 24), { drawers: false })
    return { zone: { ...zone(72, 96, 24), studs: { back: studs } }, parts }
  }

  it('carries the name and the count wallMount gives: the screws at each found stud a rail crosses', async () => {
    const design = await withStuds()
    const list = await cutList(design, {}, CHOSEN)
    expect(list.ready).toBe(true)
    expect(list.screws).toEqual({ name: 'a made-up screw', count: 6 })
    expect(list.screws).toEqual((await wallMount(design, CHOSEN)).screws)
  })

  it('counts none while no stud is found, and has no row for a screw', async () => {
    const { parts } = await balanced(zone(72, 96, 24), { drawers: false })
    const list = await cutList({ zone: zone(72, 96, 24), parts }, {}, CHOSEN)
    expect(list.screws).toEqual({ name: 'a made-up screw', count: 0 })
    expect(list.rows.map((row) => row.type).filter((type) => !['panel', 'shelf', 'divider', 'kick', 'rail', 'rod'].includes(type))).toEqual([])
  })

  it('has no screws while any of the four settings is not chosen', async () => {
    const design = await withStuds()
    for (const name of ['railW', 'screw', 'screwsPerStud', 'screwEnd']) {
      expect((await cutList(design, {}, { ...CHOSEN, [name]: null })).screws, name).toBeNull()
    }
    // The starting values are all chosen, so a list made with them has its screws: one at
    // each of the three found studs.
    expect((await cutList(design)).screws).toEqual({ name: '#10 x 2 1/2 in washer-head wood screw', count: 3 })
  })

  it('has no screws for a design that is not ready, whatever the settings', async () => {
    for (const c of fixtures.cases.filter((c) => !c.result.ready)) {
      expect((await cutList(c.design, c.options, CHOSEN)).screws, c.name).toBeNull()
    }
  })
})

describe('partLabel', () => {
  it('is the part\'s name and the number in its id', () => {
    expect(partLabel({ id: 'shelf-3', type: 'shelf' })).toBe('Shelf 3')
    expect(partLabel({ id: 'kick-1', type: 'kick' })).toBe('Toe kick 1')
    expect(partLabel({ id: 'drawer-12', type: 'drawer' })).toBe('Drawer 12')
  })

  it('uses an id of another form whole', () => {
    expect(partLabel({ id: 'a7f3', type: 'rod' })).toBe('Rod a7f3')
    expect(partLabel({ id: 'shelf-3', type: 'panel' })).toBe('Panel shelf-3')
  })
})

describe('sheetPlan: golden cases', () => {
  for (const c of sheetFixtures.cases) {
    it(c.name, async () => {
      expect(await sheetPlan(c.rows, { ...MATERIALS_DEFAULTS, ...c.settings })).toEqual(c.result)
    })
  }
})

// The rows of every layout's cut list and of every golden case that gives a plan:
// [name, rows, settings].
async function everyRowList() {
  const lists = []
  for (const [name, design] of await everyLayout()) {
    lists.push([name, (await cutList(design)).rows, MATERIALS_DEFAULTS])
    // And with its rails as rows. The rail width is made up for these tests.
    lists.push([`${name}, with rails`, (await cutList(design, {}, { ...MATERIALS_DEFAULTS, railW: 3.5 })).rows, MATERIALS_DEFAULTS])
  }
  for (const c of sheetFixtures.cases.filter((c) => c.result.ready)) lists.push([c.name, c.rows, { ...MATERIALS_DEFAULTS, ...c.settings }])
  return lists
}

// The sheet plan's check. Every board of the cut list is on exactly one sheet at its cut
// size or is named as left out, and no two boards on a sheet are less than a saw cut
// apart. These tests share no code with the plan: they read only what it returns.
describe('sheetPlan: every board is on one sheet, at its cut size, clear of the others', () => {
  const BOARDS = ['panel', 'shelf', 'divider', 'kick', 'rail']

  it('makes a plan for every layout', async () => {
    for (const [name, design] of await everyLayout()) {
      const plan = await sheetPlan((await cutList(design)).rows)
      expect([plan.ready, plan.blockers], name).toEqual([true, []])
      expect(plan.sheets.length, name).toBeGreaterThan(0)
    }
  })

  it('has every row on exactly one sheet, or named once as left out', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      const { sheets, leftOut } = await sheetPlan(rows, settings)
      const placed = sheets.flatMap((sheet) => sheet.boards.map((board) => board.row))
      const named = leftOut.flatMap((entry) => entry.rows)
      expect([...placed, ...named].sort(), name).toEqual(rows.map((row) => row.id).sort())
    }
  })

  it('leaves a row out only for what it is or for being bigger than the sheet', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      const { sheets, leftOut } = await sheetPlan(rows, settings)
      const [L, W] = [settings.sheetL * 32, settings.sheetW * 32]
      const out = (what) => leftOut.find((entry) => entry.what === what)?.rows ?? []
      const ids = (keep) => rows.filter(keep).map((row) => row.id)
      const board = (row) => BOARDS.includes(row.type)
      expect(out('rods'), name).toEqual(ids((row) => row.type === 'rod'))
      expect(out('other'), name).toEqual(ids((row) => row.type !== 'rod' && !board(row)))
      expect(out('size'), name).toEqual(ids((row) => board(row) && (row.length > L || row.width > W)))
      expect(leftOut.every((entry) => entry.rows.length > 0 && ['rods', 'other', 'size'].includes(entry.what)), name).toBe(true)
      expect(sheets.flatMap((sheet) => sheet.boards).length, name).toBe(rows.length - leftOut.flatMap((entry) => entry.rows).length)
    }
  })

  it('lays each board at its cut size, not turned, inside a sheet of its thickness', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      const byId = new Map(rows.map((row) => [row.id, row]))
      for (const sheet of (await sheetPlan(rows, settings)).sheets) {
        expect([sheet.length, sheet.width], name).toEqual([settings.sheetL * 32, settings.sheetW * 32])
        for (const board of sheet.boards) {
          const row = byId.get(board.row)
          const where = `${name}, ${board.label}`
          expect([board.length, board.width, board.label], where).toEqual([row.length, row.width, row.label])
          expect(sheet.thickness, where).toBe(row.thickness)
          expect(board.x >= 0 && board.y >= 0, where).toBe(true)
          expect(board.x + board.length <= sheet.length && board.y + board.width <= sheet.width, where).toBe(true)
        }
      }
    }
  })

  it('keeps a saw cut or more between any two boards on a sheet', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      const { sheets, kerf } = await sheetPlan(rows, settings)
      expect(kerf, name).toBe(settings.kerf * 32)
      for (const sheet of sheets) {
        for (const a of sheet.boards) {
          for (const b of sheet.boards) {
            if (a === b) continue
            const alongClear = a.x + a.length + kerf <= b.x || b.x + b.length + kerf <= a.x
            const acrossClear = a.y + a.width + kerf <= b.y || b.y + b.width + kerf <= a.y
            expect(alongClear || acrossClear, `${name}, ${a.label} and ${b.label}`).toBe(true)
          }
        }
      }
    }
  })

  it('makes a strip one width, at one place across one sheet, under a name used once', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      const { sheets } = await sheetPlan(rows, settings)
      const strips = new Map()   // name -> { sheet, y, width }
      for (const sheet of sheets) {
        for (const board of sheet.boards) {
          const strip = { sheet: sheet.n, y: board.y, width: board.width }
          if (!strips.has(board.strip)) strips.set(board.strip, strip)
          expect(strip, `${name}, strip ${board.strip}`).toEqual(strips.get(board.strip))
        }
        // Two strips on a sheet never start at the same place across it.
        const starts = [...strips.values()].filter((strip) => strip.sheet === sheet.n).map((strip) => strip.y)
        expect(new Set(starts).size, name).toBe(starts.length)
      }
      for (const stripName of strips.keys()) expect(stripName, name).toMatch(/^[A-Z]+$/)
    }
  })

  it('numbers the sheets from 1, leaves none empty, and counts the ones to buy by thickness, thickest first', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      const { sheets, buy } = await sheetPlan(rows, settings)
      expect(sheets.map((sheet) => sheet.n), name).toEqual(sheets.map((_, i) => i + 1))
      expect(sheets.every((sheet) => sheet.boards.length > 0), name).toBe(true)
      const thicknesses = sheets.map((sheet) => sheet.thickness)
      expect(thicknesses, name).toEqual([...thicknesses].sort((a, b) => b - a))
      expect(buy.map((line) => line.thickness), name).toEqual([...new Set(thicknesses)])
      for (const line of buy) {
        expect(line.count, name).toBe(thicknesses.filter((thickness) => thickness === line.thickness).length)
        expect([line.length, line.width], name).toEqual([settings.sheetL * 32, settings.sheetW * 32])
      }
    }
  })

  it('names in its note exactly the boards with less than a saw cut to the far end or side', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      const { sheets, notes, kerf } = await sheetPlan(rows, settings)
      const tight = sheets.flatMap((sheet) => sheet.boards
        .filter((board) => sheet.length - (board.x + board.length) < kerf || sheet.width - (board.y + board.width) < kerf)
        .map((board) => board.row))
      expect(notes.flatMap((note) => note.rows), name).toEqual(tight)
      expect(notes.map((note) => note.what), name).toEqual(tight.length > 0 ? ['sheet_edge'] : [])
    }
  })
})

// The cuts' check: a saw on a bench. It starts from the sheet as bought and makes each cut
// in order, straight through one piece from edge to edge, the saw taking `kerf`. It gives
// back what is wrong, as a list of sentences: none when every cut can be made as written
// and the pieces left at the end are exactly the sheet's boards and offcuts. It shares no
// code with the plan: it reads only what the plan returns.
function replay(sheet, kerf) {
  const wrong = []
  const KEYS = ['kind', 'strip', 'row', 'label', 'x', 'y', 'length', 'width']
  const KINDS = ['sheet', 'rest', 'strip', 'board', 'offcut']
  // What each kind of cut can take off a piece, and what it can leave.
  const MAKES = {
    rip: { gives: ['strip', 'board'], leaves: ['rest', 'strip', 'board', 'offcut'] },
    crosscut: { gives: ['board'], leaves: ['rest', 'board', 'offcut'] },
  }
  const where = (piece) => ({ x: piece.x, y: piece.y, length: piece.length, width: piece.width })
  const same = (a, b) => a.x === b.x && a.y === b.y && a.length === b.length && a.width === b.width
  const alike = (a, b) => KEYS.every((key) => a[key] === b[key])
  const wellFormed = (piece) => Object.keys(piece).sort().join() === [...KEYS].sort().join() && KINDS.includes(piece.kind)
    && [piece.x, piece.y, piece.length, piece.width].every(Number.isInteger) && piece.length > 0 && piece.width > 0
    && (piece.kind === 'board') === (piece.row !== null) && (piece.row === null) === (piece.label === null)
    && (piece.kind !== 'strip' || piece.strip !== null)

  // The pieces on the bench: where each lies, what the cut that made it called it (null
  // for the sheet as bought), and the strips it has been said to be part of.
  let bench = [{ x: 0, y: 0, length: sheet.length, width: sheet.width, name: null, strips: [] }]

  sheet.cuts.forEach((cut, i) => {
    const say = (what) => wrong.push(`cut ${i + 1} ${what}`)
    if (cut.n !== i + 1) say(`is numbered ${cut.n}`)
    if (!['rip', 'crosscut'].includes(cut.type)) return say('is neither a rip nor a crosscut')
    if (![cut.on, cut.gives, ...(cut.leaves === null ? [] : [cut.leaves])].every((piece) => piece && wellFormed(piece))) return say('names a piece badly')
    const on = bench.find((piece) => same(piece, cut.on))
    if (!on) return say('is made on a piece that is not on the bench')
    if (on.name === null ? cut.on.kind !== 'sheet' : !alike(on.name, cut.on)) say('calls its piece something the cut before did not')
    if (['board', 'offcut'].includes(cut.on.kind)) say('is made on a finished piece')

    // A rip is made on the sheet or on what is left of it, and a crosscut inside one strip.
    // What a crosscut makes stays in that strip. What a rip makes is a strip or its one
    // board, under the strip's name, or wood of no strip.
    const made = [cut.gives, ...(cut.leaves === null ? [] : [cut.leaves])]
    if (!MAKES[cut.type].gives.includes(cut.gives.kind) || (cut.leaves !== null && !MAKES[cut.type].leaves.includes(cut.leaves.kind))) say('gives or leaves a piece that kind of cut does not make')
    if ((cut.type === 'rip') !== (cut.on.strip === null)) say('is a rip inside a strip, or a crosscut on a piece of no strip')
    if (cut.type === 'crosscut' && made.some((piece) => piece.strip !== cut.on.strip)) say('names a piece for a strip it is not cut from')
    if (cut.type === 'rip' && made.some((piece) => (piece.strip === null) !== ['rest', 'offcut'].includes(piece.kind))) say('names a strip on wood of no strip, or none on a strip')

    const [at, size] = cut.type === 'rip' ? ['y', 'width'] : ['x', 'length']
    if (!Number.isInteger(cut.measure) || cut.measure <= 0) return say('has no measure')
    const left = on[size] - cut.measure - kerf
    if (left < 0) return say('has no room for the whole saw cut')
    const near = { ...where(on), [size]: cut.measure }
    const far = left === 0 ? null : { ...where(on), [at]: on[at] + cut.measure + kerf, [size]: left }
    if (!same(cut.gives, near)) say('does not give the piece on the near side of the saw')
    if (far === null ? cut.leaves !== null : cut.leaves === null || !same(cut.leaves, far)) say('does not leave the piece on the far side of the saw')

    const strips = cut.on.strip === null ? on.strips : [...on.strips, cut.on.strip]
    bench = bench.filter((piece) => piece !== on)
    bench.push({ ...near, name: cut.gives, strips })
    if (far) bench.push({ ...far, name: cut.leaves ?? {}, strips })
  })

  // What is left on the bench: each board once, where the plan lays it, and the offcuts.
  const loose = [...bench]
  for (const board of sheet.boards) {
    const found = loose.filter((piece) => piece.x === board.x && piece.y === board.y)
    if (found.length !== 1) { wrong.push(`${board.label} is not a piece on the bench`); continue }
    const [piece] = found
    loose.splice(loose.indexOf(piece), 1)
    // At its size, or up to a saw cut bigger where it runs to the sheet's far end or side.
    const fits = (size, end) => piece[size] === board[size] || (piece[size] > board[size] && piece[size] - board[size] < kerf && end)
    if (!fits('length', piece.x + piece.length === sheet.length) || !fits('width', piece.y + piece.width === sheet.width)) wrong.push(`${board.label} comes out at the wrong size`)
    if (piece.name !== null && !(piece.name.kind === 'board' && piece.name.row === board.row && piece.name.label === board.label && piece.name.strip === board.strip)) wrong.push(`${board.label} comes out under another name`)
    if (piece.strips.some((strip) => strip !== board.strip)) wrong.push(`${board.label} is cut from a piece of another strip`)
  }
  for (const piece of loose) {
    if (piece.name?.kind !== 'offcut') wrong.push(`a piece ${piece.length} x ${piece.width} is left on the bench and is neither a board nor an offcut`)
    else if (piece.name.strip !== (piece.strips.at(-1) ?? null)) wrong.push('an offcut is named for a strip it is not cut from')
  }
  const offcuts = loose.filter((piece) => piece.name?.kind === 'offcut').map((piece) => piece.name)
  if (offcuts.length !== sheet.offcuts.length || offcuts.some((piece, i) => !alike(piece, sheet.offcuts[i]))) wrong.push('the offcuts are not the ones the cuts leave, in order')
  return wrong
}

// A list of rows from a seed, the same every run: sizes that sit on and around the
// sheet's edges and a saw cut inside them, where the cuts change.
function seededRows(seed, L, W, kerf) {
  let state = seed
  // state * 48271 stays far below 2^53, so every step is exact.
  const next = (n) => { state = (state * 48271) % 2147483647; return state % n }
  const lengths = [L, L - 1, L - kerf, L - kerf - 1, L - kerf + 1, L - 2 * kerf, (L - kerf) / 2, (L - kerf) / 2 - 1, (L - 2 * kerf) / 3, 600, 696, 2304, 2664]
  const widths = [W, W - 1, W - kerf, W - kerf + 1, (W - kerf) / 2, (W - 2 * kerf) / 3, (W - 2 * kerf) / 3 - 1, 448, 448, 384, 112]
  const whole = (list) => list.filter((size) => Number.isInteger(size) && size > 0)
  const pick = (list) => list[next(list.length)]
  // One list in three is all one width, so its boards share strips.
  const oneWidth = next(3) === 0 ? pick(whole(widths)) : null
  return Array.from({ length: 1 + next(14) }, (_, i) => ({
    id: `shelf-${i + 1}`, label: `Shelf ${i + 1}`, type: 'shelf', parts: [`shelf-${i + 1}`],
    length: pick(whole(lengths)), width: oneWidth ?? pick(whole(widths)), thickness: next(5) === 0 ? 16 : T,
  }))
}

describe('sheetPlan: the cuts, made in order, leave exactly the boards and the offcuts', () => {
  const tenBoards = sheetFixtures.cases.find((c) => c.name.startsWith('ten boards')).result

  it('can make every cut of every plan: each straight through one piece, with room for the saw', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      const { sheets, kerf } = await sheetPlan(rows, settings)
      for (const sheet of sheets) expect(replay(sheet, kerf), `${name}, sheet ${sheet.n}`).toEqual([])
    }
  })

  it('can make every cut of 600 more lists, on three sheet sizes and four saw cuts', async () => {
    let cuts = 0
    const seen = new Set()
    for (let seed = 1; seed <= 600; seed++) {
      const settings = { ...MATERIALS_DEFAULTS, ...[{}, { sheetL: 48, sheetW: 48 }, { sheetL: 60, sheetW: 60 }][seed % 3], kerf: [0.125, 0.03125, 0.09375, 0.25][seed % 4] }
      const rows = seededRows(seed, settings.sheetL * 32, settings.sheetW * 32, settings.kerf * 32)
      const { sheets, leftOut, kerf } = await sheetPlan(rows, settings)
      expect(sheets.flatMap((sheet) => sheet.boards).length + leftOut.flatMap((entry) => entry.rows).length, `seed ${seed}`).toBe(rows.length)
      for (const sheet of sheets) {
        expect(replay(sheet, kerf), `seed ${seed}, sheet ${sheet.n}`).toEqual([])
        cuts += sheet.cuts.length
        if (sheet.cuts.length > 2 && sheet.cuts.every((cut) => cut.type === 'crosscut')) seen.add('three boards or more along a sheet that is never ripped')
        for (const cut of sheet.cuts) {
          seen.add(`${cut.type} leaves ${cut.leaves?.kind ?? 'nothing'}`)
          const board = cut.leaves?.kind === 'board' ? sheet.boards.find((each) => each.row === cut.leaves.row) : null
          if (board && (cut.leaves.length > board.length || cut.leaves.width > board.width)) seen.add(`${cut.type} leaves a board that runs past its size`)
        }
      }
    }
    expect(cuts).toBeGreaterThan(4000)
    // The lists must reach every way a cut can end, or the check above proves less than it says.
    expect([...seen].sort()).toEqual([
      'crosscut leaves a board that runs past its size', 'crosscut leaves board', 'crosscut leaves nothing', 'crosscut leaves offcut', 'crosscut leaves rest',
      'rip leaves a board that runs past its size', 'rip leaves board', 'rip leaves nothing', 'rip leaves offcut', 'rip leaves rest', 'rip leaves strip',
      'three boards or more along a sheet that is never ripped',
    ])
  })

  it('makes every rip first, then the crosscuts strip by strip in the order of the strips', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      for (const sheet of (await sheetPlan(rows, settings)).sheets) {
        const types = sheet.cuts.map((cut) => cut.type)
        expect(types, name).toEqual([...types.filter((type) => type === 'rip'), ...types.filter((type) => type === 'crosscut')])
        const crosscut = sheet.cuts.filter((cut) => cut.type === 'crosscut').map((cut) => cut.on.strip)
        const strips = [...new Set(sheet.boards.map((board) => board.strip))]
        expect(crosscut, name).toEqual(strips.flatMap((strip) => crosscut.filter((each) => each === strip)))
        // A crosscut takes off the next board along its strip, at the board's length.
        const taken = sheet.cuts.filter((cut) => cut.type === 'crosscut').map((cut) => [cut.gives.row, cut.measure])
        const inOrder = sheet.boards.map((board) => [board.row, board.length])
        expect(inOrder.filter(([row]) => taken.some(([each]) => each === row)), name).toEqual(taken)
        // A rip takes off the next strip across the sheet, at the strip's width.
        const ripped = sheet.cuts.filter((cut) => cut.type === 'rip').map((cut) => [cut.gives.strip, cut.measure])
        const across = strips.map((strip) => [strip, sheet.boards.find((board) => board.strip === strip).width])
        expect(across.slice(0, ripped.length), name).toEqual(ripped)
      }
    }
  })

  it('makes no cut where a board runs to the far end or side of its sheet, and a cut everywhere else', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      const { sheets, kerf } = await sheetPlan(rows, settings)
      for (const sheet of sheets) {
        const strips = [...new Set(sheet.boards.map((board) => board.strip))]
        const last = sheet.boards.find((board) => board.strip === strips.at(-1))
        const rips = strips.length - (sheet.width - (last.y + last.width) < kerf ? 1 : 0)
        const crosscuts = strips.map((strip) => {
          const boards = sheet.boards.filter((board) => board.strip === strip)
          const end = boards.at(-1)
          return boards.length - (sheet.length - (end.x + end.length) < kerf ? 1 : 0)
        })
        expect(sheet.cuts.filter((cut) => cut.type === 'rip').length, name).toBe(rips)
        expect(sheet.cuts.filter((cut) => cut.type === 'crosscut').length, name).toBe(crosscuts.reduce((sum, n) => sum + n, 0))
      }
    }
  })

  it('leaves the last board of a strip running to the sheet\'s end when it stops less than a saw cut short of it', async () => {
    const rows = [1534, 1533].map((length, i) => ({ id: `shelf-${i + 1}`, label: `Shelf ${i + 1}`, type: 'shelf', length, width: 448, thickness: T }))
    const { sheets: [sheet], notes, kerf } = await sheetPlan(rows)
    expect(replay(sheet, kerf)).toEqual([])
    // Shelf 2 ends 1/32 in short of the sheet: its piece is 1534 long, the board 1533.
    const crosscuts = sheet.cuts.filter((cut) => cut.type === 'crosscut')
    expect(crosscuts.map(({ measure, leaves }) => [measure, leaves.kind, leaves.label, leaves.x, leaves.length])).toEqual([[1534, 'board', 'Shelf 2', 1538, 1534]])
    expect(sheet.boards.map((board) => [board.label, board.x, board.length])).toEqual([['Shelf 1', 0, 1534], ['Shelf 2', 1538, 1533]])
    expect(notes.map((note) => note.rows)).toEqual([['shelf-2']])
  })

  it('gives every cut pieces of its own: no two in a plan are one object', async () => {
    for (const [name, rows, settings] of await everyRowList()) {
      const { sheets } = await sheetPlan(rows, settings)
      const pieces = sheets.flatMap((sheet) => [...sheet.cuts.flatMap((cut) => [cut.on, cut.gives, cut.leaves]), ...sheet.offcuts, ...sheet.boards]).filter(Boolean)
      expect(new Set(pieces).size, name).toBe(pieces.length)
    }
  })

  it('needs 16 cuts for ten boards on two sheets, and rips the toe kick strip from the 5 5/8 in that is left', async () => {
    const { sheets } = await sheetPlan(sheetFixtures.cases.find((c) => c.name.startsWith('ten boards')).rows)
    expect(sheets.map((sheet) => sheet.cuts.length)).toEqual([9, 7])
    const [, , , fourth] = sheets[0].cuts
    expect([fourth.type, fourth.on.kind, fourth.on.width, fourth.measure, fourth.leaves.kind, fourth.leaves.width]).toEqual(['rip', 'rest', 180, 112, 'offcut', 64])
  })

  // The check must be able to fail. Each of these is a plan with one thing wrong.
  it('refuses a plan whose cuts cannot be made as written, or leave something else', () => {
    const good = tenBoards.sheets[0]
    const kerf = tenBoards.kerf
    expect(replay(good, kerf)).toEqual([])
    const copy = () => structuredClone(good)
    const renumber = (sheet) => sheet.cuts.forEach((cut, i) => { cut.n = i + 1 })
    // Each is [what to break, the sentence the check must say].
    const broken = {
      'a crosscut of a strip before the rip that makes it': [(sheet) => { sheet.cuts.unshift(...sheet.cuts.splice(5, 1)); renumber(sheet) }, 'cut 1 is made on a piece that is not on the bench'],
      'a cut left out': [(sheet) => { sheet.cuts.splice(7, 1); renumber(sheet) }, 'Shelf 6 comes out at the wrong size'],
      'the last cut left out, and its offcut with it': [(sheet) => { sheet.cuts.pop(); sheet.offcuts.pop() }, 'Toe kick 1 comes out at the wrong size'],
      'no cuts at all': [(sheet) => { sheet.cuts = []; sheet.offcuts = [] }, 'Panel 2 is not a piece on the bench'],
      'one cut through two pieces': [(sheet) => { sheet.cuts[4].on.width = 900 }, 'cut 5 is made on a piece that is not on the bench'],
      'a cut that forgets the saw cut': [(sheet) => { sheet.cuts[0].leaves.y -= kerf; sheet.cuts[0].leaves.width += kerf; sheet.cuts[1].on = { ...sheet.cuts[0].leaves } }, 'cut 1 does not leave the piece on the far side of the saw'],
      'a cut with no room for the saw': [(sheet) => { sheet.cuts[3].measure = 178; sheet.cuts[3].gives.width = 178; sheet.cuts[3].leaves = null }, 'cut 4 has no room for the whole saw cut'],
      'a cut with no measure': [(sheet) => { sheet.cuts[4].measure = 0 }, 'cut 5 has no measure'],
      'a cut that gives a piece of another size': [(sheet) => { sheet.cuts[4].gives.length = 2000 }, 'cut 5 does not give the piece on the near side of the saw'],
      'a cut that leaves nothing where wood is left': [(sheet) => { sheet.cuts[8].leaves = null; sheet.offcuts.pop() }, 'cut 9 does not leave the piece on the far side of the saw'],
      'a cut on a finished board': [(sheet) => { const { gives } = sheet.cuts[4]; sheet.cuts.push({ n: 10, type: 'crosscut', on: { ...gives }, measure: 1000, gives: { ...gives, length: 1000 }, leaves: { ...gives, x: 1004, length: 1660 } }) }, 'cut 10 is made on a finished piece'],
      'a cut that calls its piece by another strip\'s name': [(sheet) => { sheet.cuts[5].on.strip = 'A' }, 'cut 6 calls its piece something the cut before did not'],
      'a piece with a field of its own': [(sheet) => { sheet.cuts[0].gives.note = 'mine' }, 'cut 1 names a piece badly'],
      'a piece of no known kind': [(sheet) => { sheet.cuts[3].leaves.kind = 'scrap' }, 'cut 4 names a piece badly'],
      'a piece at half a unit': [(sheet) => { sheet.cuts[0].gives.width = 448.5 }, 'cut 1 names a piece badly'],
      'a piece of no size': [(sheet) => { sheet.cuts[3].leaves.width = 0 }, 'cut 4 names a piece badly'],
      'a board with no row or label': [(sheet) => { sheet.cuts[4].gives.row = null; sheet.cuts[4].gives.label = null }, 'cut 5 names a piece badly'],
      'a board with no label': [(sheet) => { sheet.cuts[4].gives.label = null }, 'cut 5 names a piece badly'],
      'a strip with no name': [(sheet) => { sheet.cuts[0].gives.strip = null }, 'cut 1 names a piece badly'],
      'an offcut the list does not name': [(sheet) => { sheet.offcuts.splice(1, 1) }, 'the offcuts are not the ones the cuts leave, in order'],
      'an offcut that is not there': [(sheet) => { sheet.offcuts.push({ ...sheet.offcuts[0], y: 1500, width: 36 }) }, 'the offcuts are not the ones the cuts leave, in order'],
      'an offcut at another size in the list': [(sheet) => { sheet.offcuts[1].length -= 1 }, 'the offcuts are not the ones the cuts leave, in order'],
      'the offcuts in another order': [(sheet) => { sheet.offcuts.reverse() }, 'the offcuts are not the ones the cuts leave, in order'],
      'an offcut named for another strip': [(sheet) => { sheet.cuts[4].leaves.strip = 'B'; sheet.offcuts[1].strip = 'B' }, 'an offcut is named for a strip it is not cut from'],
      'a board the cuts do not free': [(sheet) => { sheet.boards[3].x += 1 }, 'Shelf 6 is not a piece on the bench'],
      'a board at another size': [(sheet) => { sheet.boards[0].length -= 1 }, 'Panel 1 comes out at the wrong size'],
      'a board under another board\'s row': [(sheet) => { sheet.cuts[4].gives.row = 'panel-2' }, 'Panel 1 comes out under another name'],
      'a board under another board\'s label': [(sheet) => { sheet.cuts[4].gives.label = 'Panel 2' }, 'Panel 1 comes out under another name'],
      'a board named for another strip': [(sheet) => { sheet.cuts[4].gives.strip = 'B' }, 'Panel 1 comes out under another name'],
      'a board cut from a piece named for another strip': [(sheet) => { sheet.cuts[0].gives.strip = 'B'; sheet.cuts[4].on.strip = 'B' }, 'Panel 1 is cut from a piece of another strip'],
      'a piece called a strip that is never cut again': [(sheet) => { sheet.cuts[8].leaves.kind = 'strip' }, 'a piece 2468 x 112 is left on the bench and is neither a board nor an offcut'],
      'a cut numbered out of order': [(sheet) => { sheet.cuts[2].n = 7 }, 'cut 3 is numbered 7'],
      'a cut of no known type': [(sheet) => { sheet.cuts[0].type = 'mitre' }, 'cut 1 is neither a rip nor a crosscut'],
      'a rip written as a crosscut': [(sheet) => { sheet.cuts[0].type = 'crosscut' }, 'cut 1 does not give the piece on the near side of the saw'],
      'a piece of no length': [(sheet) => { sheet.cuts[3].leaves.length = 0 }, 'cut 4 names a piece badly'],
      'a first cut on a piece not called the sheet': [(sheet) => { sheet.cuts[0].on.kind = 'rest' }, 'cut 1 calls its piece something the cut before did not'],
      'a cut on an offcut': [(sheet) => { const [offcut] = sheet.offcuts; sheet.cuts.push({ n: 10, type: 'crosscut', on: { ...offcut }, measure: 1000, gives: { ...offcut, length: 1000 }, leaves: { ...offcut, x: 1004, length: 2068 } }) }, 'cut 10 is made on a finished piece'],
      'a cut measured at half a unit': [(sheet) => { sheet.cuts[4].measure = 2664.5 }, 'cut 5 has no measure'],
      'a cut that leaves wood where the saw takes it all': [(sheet) => { sheet.cuts[3].measure = 176; sheet.cuts[3].gives.width = 176 }, 'cut 4 does not leave the piece on the far side of the saw'],
      'a board at another width': [(sheet) => { sheet.boards[0].width -= 1 }, 'Panel 1 comes out at the wrong size'],
      'an offcut under another strip\'s name in the list': [(sheet) => { sheet.offcuts[1].strip = 'B' }, 'the offcuts are not the ones the cuts leave, in order'],
      'what is left of a strip under no strip\'s name': [(sheet) => { sheet.cuts[6].leaves.strip = null; sheet.cuts[7].on.strip = null }, 'cut 7 names a piece for a strip it is not cut from'],
      'what is left of a strip called a strip': [(sheet) => { sheet.cuts[6].leaves.kind = 'strip'; sheet.cuts[7].on.kind = 'strip' }, 'cut 7 gives or leaves a piece that kind of cut does not make'],
      'what is left of the sheet called the sheet': [(sheet) => { sheet.cuts[0].leaves.kind = 'sheet'; sheet.cuts[1].on.kind = 'sheet' }, 'cut 1 gives or leaves a piece that kind of cut does not make'],
      'a strip called what is left': [(sheet) => { sheet.cuts[0].gives.kind = 'rest'; sheet.cuts[4].on.kind = 'rest' }, 'cut 1 gives or leaves a piece that kind of cut does not make'],
      'a rip on a piece named for a strip': [(sheet) => { sheet.cuts[0].on.strip = 'A' }, 'cut 1 is a rip inside a strip, or a crosscut on a piece of no strip'],
      'the offcut beside the strips named for a strip': [(sheet) => { sheet.cuts[3].leaves.strip = 'D'; sheet.offcuts[0].strip = 'D' }, 'cut 4 names a strip on wood of no strip, or none on a strip'],
    }
    for (const [name, [breakIt, sentence]] of Object.entries(broken)) {
      const sheet = copy()
      breakIt(sheet)
      expect(replay(sheet, kerf), name).toContain(sentence)
    }
    // A saw that takes more, or less, than the plan allowed for is refused too.
    expect(replay(good, kerf + 1)).toContain('cut 1 does not leave the piece on the far side of the saw')
    expect(replay(good, kerf - 1)).toContain('cut 1 does not leave the piece on the far side of the saw')
  })

  it('refuses a board that would need a cut it does not get: up to a saw cut too big is allowed only at the sheet\'s far end or side', () => {
    const fills = sheetFixtures.cases.find((c) => c.name.startsWith('two boards that fill a strip')).result
    expect(replay(fills.sheets[0], fills.kerf)).toEqual([])
    const short = structuredClone(fills.sheets[0])
    short.boards[0].length -= 2    // Shelf 1 is not at the sheet's end: its piece must be its size
    expect(replay(short, fills.kerf)).toContain('Shelf 1 comes out at the wrong size')
    const edge = structuredClone(fills.sheets[0])
    edge.boards[1].length -= 2     // Shelf 2 runs to the sheet's end: 1/16 in over is the trusted edge
    expect(replay(edge, fills.kerf)).toEqual([])
    edge.boards[1].length -= 2     // a whole saw cut over is not
    expect(replay(edge, fills.kerf)).toContain('Shelf 2 comes out at the wrong size')
  })
})

describe('sheetPlan', () => {
  const rows = sheetFixtures.cases.find((c) => c.name.startsWith('Balanced')).rows

  it('returns a Promise', () => {
    expect(sheetPlan([])).toBeInstanceOf(Promise)
  })

  it('leaves the rows it was given unchanged, and gives the same plan every time', async () => {
    // Its own rows, in an order the plan changes, so no earlier test has been through them.
    const mine = [
      { id: 'kick-1', label: 'Toe kick 1', type: 'kick', length: 560, width: 112, thickness: T },
      { id: 'shelf-1', label: 'Shelf 1', type: 'shelf', length: 2664, width: 448, thickness: T },
    ]
    const before = JSON.stringify(mine)
    const plan = await sheetPlan(mine)
    expect(JSON.stringify(mine)).toBe(before)
    expect(await sheetPlan(mine)).toEqual(plan)
  })

  it('plans the rows of a real cut list: the Balanced design of the cut list cases needs two sheets', async () => {
    const list = await cutList(fixtures.cases[0].design)
    const plan = await sheetPlan(list.rows)
    expect(plan.buy).toEqual([{ thickness: T, length: 3072, width: 1536, count: 2 }])
    expect(plan.leftOut.map((entry) => entry.what)).toEqual(['rods'])
  })

  it('has no sheets for a cut list that is not ready', async () => {
    const list = await cutList(fixtures.cases.find((c) => !c.result.ready).design)
    expect(await sheetPlan(list.rows)).toEqual({ ready: true, blockers: [], sheets: [], buy: [], leftOut: [], notes: [], kerf: 4 })
  })

  it('places a board at its cut size, not the size the design stores', async () => {
    const trimmed = { id: 'shelf-1', label: 'Shelf 1', type: 'shelf', parts: ['shelf-1'], length: 3072, width: 448, thickness: T,
      nominal: { length: 3080, width: 448 }, allowances: [{ name: 'a made-up allowance', on: 'length', amount: 8 }] }
    const { sheets, leftOut } = await sheetPlan([trimmed])
    expect(leftOut).toEqual([])
    expect(sheets[0].boards).toEqual([{ row: 'shelf-1', label: 'Shelf 1', strip: 'A', x: 0, y: 0, length: 3072, width: 448 }])
  })

  it('lays a rail of any width on a sheet, and leaves one out only when it is bigger than the sheet', async () => {
    const rail = (n, length, width) => ({ id: `rail-${n}`, label: `Rail ${n}`, type: 'rail', parts: [], length, width, thickness: T })
    // 2 in, 3 in, 3 1/2 in and 5 in wide: each is a strip of its own, widest first, one saw cut apart.
    const plan = await sheetPlan([64, 96, 112, 160].map((width, i) => rail(i + 1, 1116, width)))
    expect(plan.leftOut).toEqual([])
    expect(plan.buy).toEqual([{ thickness: T, length: 3072, width: 1536, count: 1 }])
    expect(plan.sheets[0].boards.map((board) => [board.row, board.y, board.width])).toEqual([['rail-4', 0, 160], ['rail-3', 164, 112], ['rail-2', 280, 96], ['rail-1', 380, 64]])
    expect(replay(plan.sheets[0], plan.kerf)).toEqual([])
    // One too long and one too wide are named as too big, and the rail that fits is still laid.
    const big = await sheetPlan([rail(1, 3200, 112), rail(2, 1116, 1600), rail(3, 1116, 112)])
    expect(big.leftOut).toEqual([{ what: 'size', rows: ['rail-1', 'rail-2'], message: '2 boards are bigger than a sheet, so they are not in this plan.' }])
    expect(big.sheets.flatMap((sheet) => sheet.boards.map((board) => board.row))).toEqual(['rail-3'])
  })

  it('takes a rail as long as the sheet off as its strip, with no crosscut, and names it in the note', async () => {
    const rows = [
      { id: 'shelf-1', label: 'Shelf 1', type: 'shelf', length: 2304, width: 448, thickness: T },
      { id: 'rail-1', label: 'Rail 1', type: 'rail', length: 3072, width: 112, thickness: T },
    ]
    const { sheets: [sheet], leftOut, notes, kerf } = await sheetPlan(rows)
    expect(leftOut).toEqual([])
    expect(replay(sheet, kerf)).toEqual([])
    expect(sheet.boards[1]).toEqual({ row: 'rail-1', label: 'Rail 1', strip: 'B', x: 0, y: 452, length: 3072, width: 112 })
    expect(sheet.cuts.filter((cut) => cut.type === 'crosscut').map((cut) => cut.gives.row)).toEqual(['shelf-1'])
    expect(notes.map((note) => [note.what, note.rows])).toEqual([['sheet_edge', ['rail-1']]])
  })

  it('orders and packs a rail as it does any board: widest first, then longest, in a strip it shares, on the first sheet with room', async () => {
    const row = (type, n, label, length, width) => ({ id: `${type}-${n}`, label: `${label} ${n}`, type, length, width, thickness: T })
    const rows = [
      row('shelf', 1, 'Shelf', 3000, 1400),   // leaves 4 1/8 in beside it: room for a 3 1/2 in strip, not for a 5 in one
      row('kick', 1, 'Toe kick', 600, 112),
      row('rail', 1, 'Rail', 500, 160),
      row('rail', 2, 'Rail', 500, 112),
      row('rail', 3, 'Rail', 900, 112),
      row('rail', 4, 'Rail', 700, 112),
    ]
    const { sheets, kerf } = await sheetPlan(rows)
    const where = (sheet) => sheet.boards.map((board) => [board.row, board.strip, board.x, board.y])
    expect(sheets.map(where)).toEqual([
      [['shelf-1', 'A', 0, 0], ['rail-3', 'B', 0, 1404], ['rail-4', 'B', 904, 1404], ['kick-1', 'B', 1608, 1404], ['rail-2', 'B', 2212, 1404]],
      [['rail-1', 'C', 0, 0]],
    ])
    for (const sheet of sheets) expect(replay(sheet, kerf)).toEqual([])
  })

  it('names strips past the 26th with two letters, and no two strips alike', async () => {
    const many = Array.from({ length: 54 }, (_, i) => ({ id: `shelf-${i + 1}`, label: `Shelf ${i + 1}`, type: 'shelf', length: 3000, width: 448, thickness: T }))
    const names = (await sheetPlan(many)).sheets.flatMap((sheet) => sheet.boards.map((board) => board.strip))
    expect(names.slice(24, 28)).toEqual(['Y', 'Z', 'AA', 'AB'])
    expect(names.slice(51)).toEqual(['AZ', 'BA', 'BB'])
    expect(new Set(names).size).toBe(54)
  })

  it('refuses a sheet size or a saw cut that is not a whole number of 1/32 in above zero, and never rounds one', async () => {
    const bad = [
      [{ kerf: 0.1 }, ['kerf']],          // 3.2 thirty-seconds: rounding it would plan a cut thinner than the blade
      [{ kerf: 0 }, ['kerf']],
      [{ kerf: -0.125 }, ['kerf']],
      [{ kerf: '0.125' }, ['kerf']],
      [{ kerf: undefined }, ['kerf']],
      [{ sheetL: 96.02 }, ['sheetL']],
      [{ sheetL: 0, sheetW: NaN }, ['sheetL', 'sheetW']],
    ]
    for (const [settings, names] of bad) {
      const plan = await sheetPlan(rows, { ...MATERIALS_DEFAULTS, ...settings })
      expect(plan.ready, JSON.stringify(settings)).toBe(false)
      expect(plan.blockers.map((blocker) => [blocker.reason, blocker.names]), JSON.stringify(settings)).toEqual([['settings', names]])
      expect([plan.sheets, plan.buy, plan.leftOut, plan.notes, plan.kerf], JSON.stringify(settings)).toEqual([[], [], [], [], null])
    }
    expect((await sheetPlan(rows, { ...MATERIALS_DEFAULTS, kerf: 0.09375 })).kerf).toBe(3)
  })
})

describe('shoppingList: golden cases', () => {
  for (const c of shoppingFixtures.cases) {
    it(c.name, async () => {
      expect(await shoppingList(c.list, c.finish, { ...MATERIALS_DEFAULTS, ...c.settings })).toEqual(c.result)
    })
  }
})

// The shopping list's check. Every row of the cut list is bought for, or named as left
// out, and nothing is counted twice. These tests share no code with the list: they read
// only what it returns, the cut list and the sheet plan.
describe('shoppingList: every row is bought for, once', () => {
  const FINISH = { color: 'birch', rod: 'metal' }
  const total = (lengths) => lengths.reduce((sum, length) => sum + length, 0)

  // Every layout's cut list, and each golden case's: [name, list, settings].
  async function everyList() {
    const lists = []
    for (const [name, design] of await everyLayout()) {
      lists.push([name, await cutList(design), MATERIALS_DEFAULTS])
      // And with its rails as rows. The rail width is made up for these tests.
      lists.push([`${name}, with rails`, await cutList(design, {}, { ...MATERIALS_DEFAULTS, railW: 3.5 }), MATERIALS_DEFAULTS])
    }
    for (const c of shoppingFixtures.cases) lists.push([c.name, c.list, { ...MATERIALS_DEFAULTS, ...c.settings }])
    return lists
  }

  it('buys the sheets the sheet plan buys, in its order', async () => {
    let sheets = 0
    for (const [name, list, settings] of await everyList()) {
      const shop = await shoppingList(list, FINISH, settings)
      const plan = await sheetPlan(list.rows, settings)
      if (!shop.ready) continue
      const lines = shop.lines.filter((line) => line.what === 'sheets')
      expect(lines.map((line) => [line.count, line.thickness, line.length, line.width]), name)
        .toEqual(plan.buy.map((line) => [line.count, line.thickness, line.length, line.width]))
      for (const line of lines) expect(line.color, name).toBe('birch')
      sheets += total(lines.map((line) => line.count))
    }
    expect(sheets).toBeGreaterThan(40)
  })

  it('bands the front edge of every panel, divider and shelf once, and of nothing else', async () => {
    let edges = 0
    for (const [name, list, settings] of await everyList()) {
      const shop = await shoppingList(list, FINISH, settings)
      if (!shop.ready) continue
      const lines = shop.lines.filter((line) => line.what === 'edge_banding')
      const boards = list.rows.filter((row) => ['panel', 'divider', 'shelf'].includes(row.type))
      // Each board is in one line, the line for its thickness.
      expect(lines.flatMap((line) => line.rows).sort(), name).toEqual(boards.map((row) => row.id).sort())
      for (const line of lines) {
        const mine = list.rows.filter((row) => line.rows.includes(row.id))
        expect(mine.map((row) => row.id), name).toEqual(line.rows)
        expect(new Set(mine.map((row) => row.thickness)), name).toEqual(new Set([line.thickness]))
        expect(line.length, name).toBe(total(mine.map((row) => row.length)))
        expect(line.length, name).toBeGreaterThan(0)
        expect(line.color, name).toBe('birch')
      }
      const thicknesses = lines.map((line) => line.thickness)
      expect(thicknesses, name).toEqual([...new Set(thicknesses)].sort((a, b) => b - a))
      edges += boards.length
    }
    expect(edges).toBeGreaterThan(250)
  })

  it('lists every rod at its cut length, with two sockets each', async () => {
    let seen = 0
    for (const [name, list, settings] of await everyList()) {
      const shop = await shoppingList(list, FINISH, settings)
      if (!shop.ready) continue
      const rods = list.rows.filter((row) => row.type === 'rod')
      const line = shop.lines.filter((entry) => entry.what === 'rods')
      const sockets = shop.lines.filter((entry) => entry.what === 'rod_sockets')
      if (rods.length === 0) {
        expect([line, sockets], name).toEqual([[], []])
        continue
      }
      expect(line, name).toEqual([{
        id: 'rods',
        what: 'rods',
        count: rods.length,
        lengths: rods.map((row) => row.length),
        length: total(rods.map((row) => row.length)),
        diameter: 42,
        material: 'metal',
        rows: rods.map((row) => row.id),
      }])
      expect(sockets, name).toEqual([{ id: 'rod_sockets', what: 'rod_sockets', count: 2 * rods.length, diameter: 42 }])
      seen += rods.length
    }
    expect(seen).toBeGreaterThan(50)
  })

  it('gives each line its own id, in the order sheets, edge banding, rods, sockets, wall screws', async () => {
    const ORDER = ['sheets', 'edge_banding', 'rods', 'rod_sockets', 'wall_screws']
    for (const [name, list, settings] of await everyList()) {
      const { lines } = await shoppingList(list, FINISH, settings)
      expect(new Set(lines.map((line) => line.id)).size, name).toBe(lines.length)
      const places = lines.map((line) => ORDER.indexOf(line.what))
      expect(places.includes(-1), name).toBe(false)
      expect(places, name).toEqual([...places].sort((a, b) => a - b))
    }
  })

  it('names what it leaves out: first the boards the plan put on no sheet, then the cut list\'s entries', async () => {
    let offSheet = 0
    for (const [name, list, settings] of await everyList()) {
      const shop = await shoppingList(list, FINISH, settings)
      if (!shop.ready) continue
      const plan = await sheetPlan(list.rows, settings)
      const fromPlan = plan.leftOut.filter((entry) => entry.what === 'size' || entry.what === 'other')
      const mine = shop.leftOut.slice(0, fromPlan.length)
      expect(mine.map((entry) => [entry.what, entry.rows]), name).toEqual(fromPlan.map((entry) => [entry.what, entry.rows]))
      for (const entry of mine) {
        // Said for a shopping list: the plan's own words name a plan the reader is not looking at.
        expect(Object.keys(entry).sort(), name).toEqual(['message', 'rows', 'what'])
        expect(entry.message, name).not.toMatch(/plan/)
        expect(entry.message.startsWith(entry.rows.length === 1 ? '1 ' : `${entry.rows.length} `), name).toBe(true)
      }
      expect(shop.leftOut.slice(fromPlan.length), name).toEqual(list.leftOut)
      const whats = shop.leftOut.map((entry) => entry.what)
      expect(new Set(whats).size, name).toBe(whats.length)
      // Every board is on a bought sheet or in an entry, so none is missing unsaid.
      const placed = plan.sheets.flatMap((sheet) => sheet.boards.map((board) => board.row))
      const said = shop.leftOut.flatMap((entry) => entry.rows ?? [])
      for (const row of list.rows.filter((row) => row.type !== 'rod')) {
        expect(placed.includes(row.id) !== said.includes(row.id), `${name}: ${row.id}`).toBe(true)
      }
      offSheet += mine.length
    }
    expect(offSheet).toBeGreaterThan(3)
  })

  it('says how many boards are bigger than a sheet, for one and for more', async () => {
    const shelf = (n, length) => ({ id: `shelf-${n}`, label: `Shelf ${n}`, type: 'shelf', length, width: 448, thickness: 24 })
    const part = (n) => ({ id: `door-${n}`, label: `Door ${n}`, type: 'door', length: 600, width: 448, thickness: 24 })
    const messages = async (rows) => (await shoppingList({ ready: true, blockers: [], rows, leftOut: [] })).leftOut.map((entry) => entry.message)
    expect(await messages([shelf(1, 3200)])).toEqual(['1 board is bigger than a sheet, so no sheet is bought for it.'])
    expect(await messages([shelf(1, 3200), shelf(2, 3300)])).toEqual(['2 boards are bigger than a sheet, so no sheet is bought for them.'])
    expect(await messages([part(1)])).toEqual(['1 part is not cut from a sheet, so nothing in this list is for it.'])
    expect(await messages([part(1), part(2), shelf(1, 3200)])).toEqual([
      '1 board is bigger than a sheet, so no sheet is bought for it.',
      '2 parts are not cut from a sheet, so nothing in this list is for them.',
    ])
  })

  it('lists a board and a rod at the size to cut, not the size the design stores', async () => {
    const rows = [
      { id: 'shelf-1', label: 'Shelf 1', type: 'shelf', length: 592, width: 448, thickness: 24, nominal: { length: 600, width: 448 }, allowances: [{ name: 'made up', on: 'length', amount: 8 }] },
      { id: 'rod-1', label: 'Rod 1', type: 'rod', length: 952, width: null, thickness: null, nominal: { length: 960, width: null }, allowances: [{ name: 'made up', on: 'length', amount: 8 }] },
    ]
    const { lines } = await shoppingList({ ready: true, blockers: [], rows, leftOut: [] }, FINISH)
    expect(lines.find((line) => line.what === 'edge_banding').length).toBe(592)
    expect(lines.find((line) => line.what === 'rods')).toMatchObject({ lengths: [952], length: 952 })
  })

  it('takes the diameter from the rod radius setting: twice the radius in whole units', async () => {
    const list = shoppingFixtures.cases.find((c) => c.name.startsWith('one rod')).list
    // 0.64 in is 20.48 units: the radius comes to 20 and the diameter to 40, not to 41.
    for (const [rodR, diameter] of [[0.5, 32], [0.64, 40], [0.65, 42], [0.03125, 2]]) {
      const { lines } = await shoppingList(list, FINISH, { ...MATERIALS_DEFAULTS, rodR })
      expect(lines.filter((line) => 'diameter' in line).map((line) => [line.what, line.diameter]), String(rodR)).toEqual([['rods', diameter], ['rod_sockets', diameter]])
    }
  })

  it('refuses a rod radius it can\'t use when there is a rod, and only then', async () => {
    const withRod = shoppingFixtures.cases.find((c) => c.name.startsWith('one rod')).list
    const noRod = shoppingFixtures.cases.find((c) => c.name.startsWith('a toe kick alone')).list
    const sheetOnly = { sheetL: 96, sheetW: 48, kerf: 0.125 }
    const bad = [sheetOnly, ...[undefined, null, NaN, Infinity, -0.65, 0, 0.01, '0.65'].map((rodR) => ({ ...MATERIALS_DEFAULTS, rodR }))]
    for (const settings of bad) {
      const shop = await shoppingList(withRod, FINISH, settings)
      expect(shop, JSON.stringify(settings)).toEqual({
        ready: false,
        blockers: [{ reason: 'rod', message: 'The rod radius must be 1/32 in or more.', names: ['rodR'] }],
        lines: [],
        leftOut: [],
      })
      const without = await shoppingList(noRod, FINISH, settings)
      expect(without.ready, JSON.stringify(settings)).toBe(true)
      for (const line of without.lines) for (const value of Object.values(line)) expect(Number.isNaN(value)).toBe(false)
    }
  })

  it('gives whole numbers for every size and count', async () => {
    for (const [name, list, settings] of await everyList()) {
      const { lines } = await shoppingList(list, FINISH, settings)
      for (const line of lines) {
        const numbers = Object.values(line).flat().filter((value) => typeof value === 'number')
        for (const value of numbers) expect(Number.isSafeInteger(value) && value > 0, `${name}: ${JSON.stringify(line)}`).toBe(true)
      }
    }
  })

  it('uses the starting settings and birch and metal when given only a list', async () => {
    const c = shoppingFixtures.cases.find((c) => c.name.startsWith('the same closet with no finish stored'))
    expect(await shoppingList(c.list)).toEqual(c.result)
    const { lines } = await shoppingList(c.list)
    expect(lines.map((line) => line.color ?? line.material ?? null)).toEqual(['birch', 'birch', 'metal', null])
  })

  it('changes nothing it is given, and gives the same list twice', async () => {
    const freeze = (value) => {
      if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze)
      return value
    }
    for (const c of shoppingFixtures.cases) {
      const list = freeze(structuredClone(c.list))
      const finish = freeze(structuredClone(c.finish))
      const settings = freeze({ ...MATERIALS_DEFAULTS, ...c.settings })
      const first = await shoppingList(list, finish, settings)
      expect(await shoppingList(list, finish, settings), c.name).toEqual(first)
      expect(first, c.name).toEqual(c.result)
    }
  })

  it('shares no object with what it is given, or between two results', async () => {
    const objects = (value, found = new Set()) => {
      if (value && typeof value === 'object') {
        found.add(value)
        Object.values(value).forEach((inner) => objects(inner, found))
      }
      return found
    }
    for (const c of shoppingFixtures.cases) {
      const settings = { ...MATERIALS_DEFAULTS, ...c.settings }
      const given = objects([c.list, c.finish, settings])
      const first = objects(await shoppingList(c.list, c.finish, settings))
      const second = objects(await shoppingList(c.list, c.finish, settings))
      for (const object of first) {
        expect(given.has(object), `${c.name}: ${JSON.stringify(object)}`).toBe(false)
        expect(second.has(object), `${c.name}: ${JSON.stringify(object)}`).toBe(false)
      }
    }
    // Within one result no list is used twice.
    const shop = await shoppingList(shoppingFixtures.cases[0].list, shoppingFixtures.cases[0].finish)
    const lists = [...shop.lines.flatMap((line) => [line.rows, line.lengths]), ...shop.leftOut.flatMap((entry) => [entry.rows, entry.parts])].filter(Boolean)
    expect(new Set(lists).size).toBe(lists.length)
  })

  it('names a rail that is bigger than a sheet, and counts it, as it does any board', async () => {
    const rail = (n, length) => ({ id: `rail-${n}`, label: `Rail ${n}`, type: 'rail', parts: [], length, width: 112, thickness: 24 })
    const leftOut = async (rows) => (await shoppingList({ ready: true, blockers: [], rows, leftOut: [] })).leftOut
    expect(await leftOut([rail(1, 3200)])).toEqual([{ what: 'size', rows: ['rail-1'], message: '1 board is bigger than a sheet, so no sheet is bought for it.' }])
    expect(await leftOut([rail(1, 3200), rail(2, 3300), rail(3, 1116)])).toEqual([{ what: 'size', rows: ['rail-1', 'rail-2'], message: '2 boards are bigger than a sheet, so no sheet is bought for them.' }])
  })

  it('buys one sheet and nothing else for rails alone, with or without a rod radius', async () => {
    const rows = [1, 2].map((n) => ({ id: `rail-${n}`, label: `Rail ${n}`, type: 'rail', parts: [], length: 1116, width: 112, thickness: 24 }))
    const list = { ready: true, blockers: [], rows, leftOut: [] }
    const shop = { ready: true, blockers: [], lines: [{ id: 'sheets-24', what: 'sheets', count: 1, thickness: 24, length: 3072, width: 1536, color: 'birch' }], leftOut: [] }
    expect(await shoppingList(list, FINISH)).toEqual(shop)
    // A rail is not a rod: a list with no rod needs no rod radius.
    expect(await shoppingList(list, FINISH, { sheetL: 96, sheetW: 48, kerf: 0.125 })).toEqual(shop)
  })

  it('still names the ends only a wall holds when the list has rails', async () => {
    const settings = { ...MATERIALS_DEFAULTS, railW: 3.5 }
    let seen = 0
    for (const c of fixtures.cases.filter((c) => c.result.ready && c.result.leftOut.some((entry) => entry.what === 'walls'))) {
      const list = await cutList(c.design, c.options, settings)
      if (!list.rows.some((row) => row.type === 'rail')) continue
      const shop = await shoppingList(list, FINISH, settings)
      expect(shop.leftOut.filter((entry) => 'parts' in entry), c.name).toEqual(list.leftOut)
      expect(shop.leftOut.map((entry) => entry.what), c.name).toContain('walls')
      seen += 1
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('lists the wall screws last, by the name and the count the cut list carries', async () => {
    const c = shoppingFixtures.cases.find((c) => c.name.startsWith('a closet of two panels'))
    const before = (await shoppingList(c.list, c.finish)).lines
    const { lines, leftOut } = await shoppingList({ ...c.list, screws: { name: 'a made-up screw', count: 6 } }, c.finish)
    expect(lines).toEqual([...before, { id: 'wall_screws', what: 'wall_screws', count: 6, name: 'a made-up screw' }])
    expect(lines.map((line) => line.what)).toEqual(['sheets', 'edge_banding', 'rods', 'rod_sockets', 'wall_screws'])
    expect(leftOut).toEqual(c.list.leftOut)
  })

  it('has no line for wall screws when none is counted', async () => {
    const c = shoppingFixtures.cases.find((c) => c.name.startsWith('a closet of two panels'))
    const plain = await shoppingList(c.list, c.finish)
    // No screws at all (a list from before they were carried), none chosen yet, none to buy.
    for (const screws of [undefined, null, { name: 'a made-up screw', count: 0 }]) {
      expect(await shoppingList({ ...c.list, screws }, c.finish), JSON.stringify(screws)).toEqual(plain)
    }
  })
})