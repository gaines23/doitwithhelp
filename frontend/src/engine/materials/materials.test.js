import { describe, expect, it } from 'vitest'
import { MATERIALS_DEFAULTS, cutList, partLabel } from './index.js'
import { validateParts } from '../schema.js'
import { sections } from '../geometry/sections.jsx'
import { BALANCED_DEFAULTS, balanced } from '../solve/balanced.js'
import { hanging } from '../solve/hanging.jsx'
import { shelving } from '../solve/shelving.jsx'
import fixtures from '../fixtures/materials.json'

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
const SIZES = [[34, 60, 19.75], [48, 84, 22], [60, 90, 24], [72, 96, 24], [95.5, 108, 26], [144, 120, 30]]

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
      expect(await cutList(c.design, c.options)).toEqual(c.result)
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
    expect(list.rows.filter((row) => row.type !== 'rod').map((row) => row.thickness)).toEqual(Array(8).fill(16))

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
