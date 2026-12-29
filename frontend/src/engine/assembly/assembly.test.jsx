// The assembly plan: the one thing the screens ask of assembly/.
import { describe, expect, it } from 'vitest'
import { assemblyPlan } from './index.jsx'
import { notCovered } from './notcovered.jsx'
import { buildOrder } from './order.jsx'
import { hungJoints, looseBoards } from './loose.jsx'
import { boardJoints, groundJoints } from './joints.jsx'
import { assemblyNodes } from './nodes.jsx'
import { JOINERY_DEFAULTS, joinery } from './joinery.jsx'
import { joineryLines, joineryTools } from './hardware.jsx'
import * as engine from '../index.js'
import { validateParts, validateZone } from '../schema.js'
import { MATERIALS_DEFAULTS, cutList } from '../materials/index.js'
import { wallMount } from '../mount/index.jsx'
import { balanced } from '../solve/balanced.jsx'
import { hanging } from '../solve/hanging.jsx'
import { shelving } from '../solve/shelving.jsx'
import old from '../fixtures/balanced_before_end_panels.json'
import fixtures from '../fixtures/assembly.json'

const s = { boardT: 24, rodR: 21 }   // 3/4 in and 21/32 in, the starting values in stored units
const inUnits = (inches) => inches * 32   // a setting in inches, in stored units

// A measured space, as the app stores one: every tape reading is the size itself.
const size = (inches, readings) => ({
  value: inches * 32,
  source: 'measured',
  readings: Object.fromEntries(readings.map((key) => [key, inches * 32])),
})
const zone = (w, h, d) => ({
  width: size(w, ['top', 'middle', 'bottom']),
  height: size(h, ['left', 'right']),
  depth: size(d, ['left', 'right']),
})

// A stock layout in a space 72 in wide, 96 in high and 24 in deep, as a design. `change`
// changes its parts, and `more` is added to the space: studs, obstacles or a baseboard.
const asIs = (parts) => parts
async function stock(layout, drawers, change = asIs, more = {}) {
  const { parts, reason } = await layout(zone(72, 96, 24), { drawers })
  expect(reason).toBeNull()
  return { zone: { ...zone(72, 96, 24), ...more }, parts: change(parts) }
}

const STOCK = [['balanced', balanced, true], ['balanced', balanced, false], ['hanging', hanging, false], ['shelving', shelving, true], ['shelving', shelving, false]]

// Studs marked on the back wall. Each is found, but for the ones named as guessed.
const marked = (xs, guessed = []) => ({ studs: { back: xs.map((x, i) => ({ id: `stud-${i + 1}`, x, source: guessed.includes(x) ? 'estimated' : 'measured' })) } })

// An outlet on the back wall, where the first rail of Balanced goes.
const outlet = { id: 'o-1', kind: 'outlet', source: 'measured', x0: 320, x1: 448, y0: 2560, y1: 2650, z0: 0, z1: 16 }

// One drawer of Balanced cut in two side by side, as the editor's split does it: a
// divider between the halves, as high as the drawer.
const splitDrawer = (id) => (parts) => parts.flatMap((part) => (part.id === id
  ? [{ ...part, x1: 1252 }, { ...part, id: 'drawer-9', x0: 1276 }, { id: 'divider-1', type: 'divider', x: 1252, y0: part.y0, h: part.h, z: 0, d: 424 }]
  : [part]))

// One stored part under another id.
const renamed = (from, to) => (parts) => parts.map((part) => (part.id === from ? { ...part, id: to } : part))

// A design saved before panels stood at the walls.
const before = () => structuredClone(old.cases[0].parts)

// A small unit made for boards 1/2 in thick: two panels, a shelf lying on both, and a rod
// between them.
const thin = () => ({
  zone: zone(72, 96, 24),
  parts: [
    { id: 'panel-1', type: 'panel', x: 0, h: 1000, z: 0, d: 448 },
    { id: 'panel-2', type: 'panel', x: 1000, h: 1000, z: 0, d: 448 },
    { id: 'shelf-1', type: 'shelf', x0: 0, x1: 1016, y: 1016, z: 0, d: 448, contents: 'folded' },
    { id: 'rod-1', type: 'rod', x0: 16, x1: 1000, y: 960, z: 300, contents: 'short' },
  ],
})

// The lists of a plan that is not ready: all empty.
const none = { nodes: [], joints: [], steps: [], stuck: [], notCovered: [], tools: [], hardware: [], toolList: [] }

// The words of the blocker made here, and the names of the wall screw and the pocket screw.
const IDS = 'Two boards of this design have the same id, so no steps can be made from it.'
const SCREW = '#10 x 2 1/2 in washer-head wood screw'
const POCKET = '1 1/4 in coarse-thread washer-head pocket-hole screw'

// An object without some of its fields.
const without = (object, ...keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)))

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

// Every object and list in a value, the value itself among them.
const objectsOf = (value, found = new Set()) => {
  if (value !== null && typeof value === 'object') {
    found.add(value)
    Object.values(value).forEach((inner) => objectsOf(inner, found))
  }
  return found
}

// The joints of a plan to the back wall: one for each rail.
const atWall = (plan) => plan.joints.filter((joint) => joint.kind === 'at_back_wall')

describe('assemblyPlan: golden cases', () => {
  for (const c of fixtures.cases) {
    it(c.name, async () => {
      // A case's settings are laid over the starting ones. A case with none uses those.
      expect(await assemblyPlan(c.design, c.options, c.settings && { ...MATERIALS_DEFAULTS, ...c.settings })).toEqual(c.result)
    })
  }

  it('holds only designs the app can store', () => {
    for (const c of fixtures.cases) {
      expect(validateZone(c.design.zone), c.name).toEqual([])
      expect(validateParts(c.design.parts), c.name).toEqual([])
    }
  })
})

describe('assemblyPlan', () => {
  it("is not ready when the cut list is not, and gives the cut list's blockers and no list", async () => {
    const design = await stock(hanging, false)
    const typed = { ...design.zone, height: { value: 3072, source: 'entered' } }
    const short = design.parts.map((part) => (part.id === 'rod-2' ? { ...part, x1: 1100 } : part))
    const notReady = [
      // The height is typed in, not measured with a tape.
      [['measure'], { ...design, zone: typed }],
      // The right end of a rod stops short of its panel.
      [['problems'], { ...design, parts: short }],
      // A part of a kind that is not known.
      [['parts'], { ...design, parts: [...design.parts, { id: 'hook-1', type: 'hook' }] }],
      // Two at once. Parts that cannot be read are not checked for problems.
      [['measure', 'problems'], { zone: typed, parts: short }],
      [['parts', 'measure'], { zone: typed, parts: [...short, { id: 'hook-1', type: 'hook' }] }],
    ]
    for (const [reasons, each] of notReady) {
      const list = await cutList(each)
      expect(list.blockers.map((blocker) => blocker.reason)).toEqual(reasons)
      expect(await assemblyPlan(each), reasons.join()).toEqual({ ready: false, blockers: list.blockers, ...none })
    }
  })

  it('passes on to the cut list what else must be measured', async () => {
    const design = await stock(hanging, false)
    expect((await assemblyPlan(design)).ready).toBe(true)
    expect(await assemblyPlan(design, { required: ['width', 'opening.left'] })).toEqual({
      ready: false,
      blockers: [{ reason: 'measure', message: 'Measure the space with a tape first.', paths: ['opening.left'] }],
      ...none,
    })
  })

  it('returns a Promise', async () => {
    expect(assemblyPlan(await stock(hanging, false))).toBeInstanceOf(Promise)
    expect(assemblyPlan(undefined)).toBeInstanceOf(Promise)
  })

  it('gives a plan that is not ready, and no error, for a design that is missing, or has no space or no parts list', async () => {
    for (const design of [undefined, null, {}, { zone: zone(72, 96, 24) }, { parts: [] }]) {
      const plan = await assemblyPlan(design)
      expect(plan).toEqual({ ready: false, blockers: (await cutList(design)).blockers, ...none })
      expect(plan.blockers.length).toBeGreaterThan(0)
    }
  })

  it('makes a plan with no steps for a space with no parts', async () => {
    expect(await assemblyPlan({ zone: zone(72, 96, 24), parts: [] })).toEqual({
      ready: true,
      blockers: [],
      nodes: [],
      joints: [],
      steps: [],
      stuck: [],
      notCovered: [{ what: 'no_shelf', nodes: [], message: '1 section has no shelf lying on the panels across the top, so no rail goes there.' }],
      tools: [],
      hardware: [],
      toolList: [],
    })
  })

  it('is not ready when a stored part has the id of a rail: two boards would have one id', async () => {
    // The third rod of Hanging stored as "rail-1". The cut list is ready, and has a row
    // for the rail and a row for the rod, both with that id.
    const design = await stock(hanging, false, renamed('rod-3', 'rail-1'))
    const list = await cutList(design)
    expect(list.ready).toBe(true)
    expect(list.rows.filter((row) => row.id === 'rail-1').map((row) => row.type)).toEqual(['rail', 'rod'])
    expect(await assemblyPlan(design)).toEqual({ ready: false, blockers: [{ reason: 'ids', message: IDS, ids: ['rail-1'] }], ...none })
  })

  it('names each id that two boards have once, in the order of the nodes', async () => {
    // Two tower shelves of Balanced stored as "rail-2" and "rail-1", in that order. The
    // nodes are then: ..., rail-2, rail-1 (the shelves), rail-1, rail-2, rail-3 (the rails).
    const design = await stock(balanced, false, (parts) => renamed('shelf-2', 'rail-1')(renamed('shelf-1', 'rail-2')(parts)))
    expect((await assemblyPlan(design)).blockers).toEqual([{ reason: 'ids', message: IDS, ids: ['rail-2', 'rail-1'] }])
  })

  it('makes a plan for a stored part named like a rail when no rail has its id', async () => {
    // Hanging has two rails, so "rail-3" is the id of the rod alone.
    const third = await assemblyPlan(await stock(hanging, false, renamed('rod-3', 'rail-3')))
    expect(third.ready).toBe(true)
    expect(third.nodes.map((node) => [node.id, node.type]).slice(4)).toEqual([['rail-1', 'rail'], ['rail-2', 'rail'], ['rod-1', 'rod'], ['rod-2', 'rod'], ['rail-3', 'rod']])
    // With no width a rail is no row of the cut list, so "rail-1" is the id of the rod alone.
    const noRails = await assemblyPlan(await stock(hanging, false, renamed('rod-3', 'rail-1')), {}, { ...MATERIALS_DEFAULTS, railW: null })
    expect(noRails.ready).toBe(true)
    expect(noRails.nodes.filter((node) => node.id === 'rail-1').map((node) => node.type)).toEqual(['rod'])
  })

  it('gives each node the size its board is cut at, from its row of the cut list', async () => {
    const design = await stock(balanced, true)
    const { nodes } = await assemblyPlan(design)
    const { rows } = await cutList(design)
    const cut = ({ id, length, width, thickness }) => ({ id, length, width, thickness })
    expect(nodes.map(cut)).toEqual(rows.map(cut))
    const of = (id) => cut(nodes.find((node) => node.id === id))
    expect(of('panel-1')).toEqual({ id: 'panel-1', length: 2664, width: 448, thickness: 24 })
    expect(of('shelf-5')).toEqual({ id: 'shelf-5', length: 2304, width: 448, thickness: 24 })
    expect(of('kick-1')).toEqual({ id: 'kick-1', length: 560, width: 112, thickness: 24 })
    expect(of('rail-1')).toEqual({ id: 'rail-1', length: 936, width: 112, thickness: 24 })
    // A rod has a length only. It hangs between two panels 22 1/4 in apart, in a socket at
    // each end, so it is cut 1/4 in shorter than that.
    expect(of('rod-3')).toEqual({ id: 'rod-3', length: 704, width: null, thickness: null })
    for (const node of nodes) expect(Object.keys(node), node.id).toEqual(['id', 'type', 'label', 'parts', 'box', 'length', 'width', 'thickness'])
  })

  it('keeps the box of a rod as the space it hangs in, from face to face, though the rod is cut shorter', async () => {
    const { nodes, joints } = await assemblyPlan(await stock(balanced, true))
    const rod = nodes.find((node) => node.id === 'rod-3')
    expect(rod.box.x1 - rod.box.x0).toBe(712)
    expect(rod.length).toBe(712 - 2 * inUnits(MATERIALS_DEFAULTS.rodSocketGap))
    // Its supports are still on the two faces of that space, at the middle of the box.
    const supports = joints.filter((joint) => joint.part === 'rod-3').map((joint) => joint.support)
    expect(supports.map((support) => [support.face, support.up, support.out])).toEqual([
      ['right', (rod.box.y0 + rod.box.y1) / 2, (rod.box.z0 + rod.box.z1) / 2],
      ['left', (rod.box.y0 + rod.box.y1) / 2, (rod.box.z0 + rod.box.z1) / 2],
    ])
  })

  // The cut list and the steps go by one rule for which ends hang in a socket, so they
  // cannot disagree: a rod is cut shorter than the space it hangs in by rodSocketGap for
  // each of its joints that has a support, and for no other.
  it('cuts every rod of every golden design to its space less the socket gap for each support its steps screw on', async () => {
    const gap = inUnits(MATERIALS_DEFAULTS.rodSocketGap)
    expect(gap).toBe(4)
    const seen = new Set()
    let rods = 0
    for (const c of fixtures.cases.filter((each) => each.result.ready)) {
      const plan = await assemblyPlan(c.design, c.options, c.settings && { ...MATERIALS_DEFAULTS, ...c.settings })
      const list = await cutList(c.design, c.options, c.settings && { ...MATERIALS_DEFAULTS, ...c.settings })
      const walls = list.leftOut.find((entry) => entry.what === 'walls')?.ends ?? []
      for (const node of plan.nodes.filter((each) => each.type === 'rod')) {
        const ends = plan.joints.filter((joint) => joint.part === node.id)
        const supports = ends.filter((joint) => (joint.support ?? null) !== null)
        const space = node.box.x1 - node.box.x0
        expect(node.length, `${c.name}, ${node.id}`).toBe(space - gap * supports.length)
        // The row of the cut list says the same, and names what was taken off.
        const row = list.rows.find((each) => each.id === node.id)
        expect([row.length, row.nominal.length], `${c.name}, ${node.id}`).toEqual([node.length, space])
        expect(row.allowances, `${c.name}, ${node.id}`).toEqual(supports.length === 0 ? [] : [{ name: 'rod_sockets', on: 'length', amount: gap * supports.length }])
        // Every end has a support, or is one the cut list names as held only by a wall.
        const bare = walls.filter((end) => end.row === node.id).map((end) => end.end)
        expect(ends.filter((joint) => joint.kind === 'end_at_wall').map((joint) => joint.end), `${c.name}, ${node.id}`).toEqual(bare)
        expect(supports.length + bare.length, `${c.name}, ${node.id}`).toBe(2)
        seen.add(supports.length)
        rods += 1
      }
    }
    // The golden designs have rods with two supports and rods with one.
    expect([...seen].sort()).toEqual([1, 2])
    expect(rods).toBeGreaterThan(20)
  })

  it('cuts a rod from wall to wall, with no panel at either wall, at the width of the space: no socket is in its steps', async () => {
    // A shelf on two short panels, and a rod above them that runs from wall to wall.
    const parts = [
      { id: 'panel-1', type: 'panel', x: 600, h: 1000, z: 0, d: 448 },
      { id: 'panel-2', type: 'panel', x: 1200, h: 1000, z: 0, d: 448 },
      { id: 'shelf-1', type: 'shelf', x0: 600, x1: 1224, y: 1024, z: 0, d: 448, contents: 'folded' },
      { id: 'rod-1', type: 'rod', x0: 0, x1: 2304, y: 2000, z: 352, contents: 'mixed' },
    ]
    const plan = await assemblyPlan({ zone: zone(72, 96, 24), parts })
    expect(plan.ready).toBe(true)
    const rod = plan.nodes.find((node) => node.id === 'rod-1')
    expect(rod.length).toBe(2304)
    expect(plan.joints.filter((joint) => joint.part === 'rod-1').map((joint) => [joint.kind, joint.support])).toEqual([['end_at_wall', null], ['end_at_wall', null]])
  })

  it('gives a split shelf one node, with the length of the whole board', async () => {
    // The top shelf of a design saved before panels stood at the walls, cut in two.
    const halves = () => before().flatMap((part) => (part.id === 'shelf-5' ? [{ ...part, x1: 1152 }, { ...part, id: 'shelf-6', x0: 1152 }] : [part]))
    const { nodes } = await assemblyPlan(await stock(balanced, true, halves))
    expect(nodes.filter((node) => node.parts.length > 1)).toEqual([{
      id: 'shelf-5',
      type: 'shelf',
      label: 'Shelf 5',
      parts: ['shelf-5', 'shelf-6'],
      box: { x0: 0, x1: 2304, y0: 2664, y1: 2688, z0: 0, z1: 448 },
      length: 2304,
      width: 448,
      thickness: 24,
    }])
  })

  it('lists the joints by the board that is held, in the order of the nodes: its joints to the floor and the walls, then to boards', async () => {
    const plan = await assemblyPlan(await stock(balanced, true))
    const ids = plan.nodes.map((node) => node.id)
    const places = plan.joints.map((joint) => ids.indexOf(joint.part))
    expect(places).toEqual(places.toSorted((a, b) => a - b))
    const of = (id) => plan.joints.filter((joint) => joint.part === id).map((joint) => joint.id)
    expect(of('kick-1')).toEqual(['kick-1>floor', 'kick-1.left>panel-1', 'kick-1.right>panel-2'])
    expect(of('rail-1')).toEqual(['rail-1>back_wall', 'rail-1.right>panel-1', 'rail-1.left>panel-3'])
    // The joints to boards of one board are in the order of the nodes that hold it.
    expect(of('shelf-5')).toEqual(['shelf-5>panel-1', 'shelf-5>panel-2', 'shelf-5>panel-3', 'shelf-5>panel-4', 'shelf-5>rail-1', 'shelf-5>rail-2', 'shelf-5>rail-3'])

    // An end at a wall comes before a joint to a board, the left end before the right.
    const saved = await assemblyPlan(await stock(balanced, true, before))
    expect(saved.joints.filter((joint) => joint.part === 'shelf-5').map((joint) => joint.id)).toEqual([
      'shelf-5.left>left_wall', 'shelf-5.right>right_wall', 'shelf-5>panel-1', 'shelf-5>panel-2', 'shelf-5>rail-1', 'shelf-5>rail-2', 'shelf-5>rail-3',
    ])
  })

  it('takes the width of the space from the design', async () => {
    // A space 60 in wide: a panel in the middle, a shelf from wall to wall lying on it,
    // and a rod from the left wall to the panel.
    const narrow = {
      zone: zone(60, 96, 24),
      parts: [
        { id: 'panel-1', type: 'panel', x: 948, h: 2000, z: 0, d: 448 },
        { id: 'shelf-1', type: 'shelf', x0: 0, x1: 1920, y: 2024, z: 0, d: 448, contents: 'folded' },
        { id: 'rod-1', type: 'rod', x0: 0, x1: 948, y: 1800, z: 300, contents: 'short' },
      ],
    }
    const plan = await assemblyPlan(narrow)
    expect(plan.joints.filter((joint) => joint.to === null).map((joint) => joint.id)).toEqual([
      'panel-1>floor', 'shelf-1.left>left_wall', 'shelf-1.right>right_wall', 'rail-1>back_wall', 'rail-2>back_wall', 'rod-1.left>left_wall',
    ])
  })

  it("puts wallMount's fixings on the joint of each rail to the back wall, with the name of the screw", async () => {
    // The rails of Balanced run from 24 to 960, from 984 to 1544 and from 1568 to 2280.
    // Two found studs are behind the first and one behind the second. The stud behind
    // the third is a guess.
    const design = await stock(balanced, false, asIs, marked([256, 768, 1280, 2048], [2048]))
    const plan = await assemblyPlan(design)
    expect(atWall(plan)).toEqual([
      {
        id: 'rail-1>back_wall',
        kind: 'at_back_wall',
        part: 'rail-1',
        to: null,
        ground: 'back_wall',
        end: null,
        method: 'wall_screws',
        tools: ['drill'],
        fixings: [
          { id: 'fixing-1', rail: 'rail-1', stud: 'stud-1', x: 256, y: 2608, screws: 1 },
          { id: 'fixing-2', rail: 'rail-1', stud: 'stud-2', x: 768, y: 2608, screws: 1 },
        ],
        screw: SCREW,
        holes: null,
        support: null,
      },
      {
        id: 'rail-2>back_wall',
        kind: 'at_back_wall',
        part: 'rail-2',
        to: null,
        ground: 'back_wall',
        end: null,
        method: 'wall_screws',
        tools: ['drill'],
        fixings: [{ id: 'fixing-3', rail: 'rail-2', stud: 'stud-3', x: 1280, y: 2608, screws: 1 }],
        screw: SCREW,
        holes: null,
        support: null,
      },
      { id: 'rail-3>back_wall', kind: 'at_back_wall', part: 'rail-3', to: null, ground: 'back_wall', end: null, method: 'wall_screws', tools: ['drill'], fixings: [], screw: SCREW, holes: null, support: null },
    ])
    // They are wallMount's, each on one joint.
    expect(atWall(plan).flatMap((joint) => joint.fixings)).toEqual((await wallMount(design)).fixings)
    // The rail with none is named by an entry of notCovered.
    expect(plan.notCovered.find((entry) => entry.what === 'no_stud')).toEqual({ what: 'no_stud', nodes: ['rail-3'], message: '1 rail has no found stud a screw can go into.' })
  })

  it('gives every rail an empty list of fixings, and still the name of the screw, while no stud is found', async () => {
    for (const more of [{}, marked([256, 1280], [256, 1280])]) {
      const plan = await assemblyPlan(await stock(balanced, true, asIs, more))
      expect(atWall(plan).map((joint) => [joint.id, joint.fixings, joint.screw])).toEqual([
        ['rail-1>back_wall', [], SCREW], ['rail-2>back_wall', [], SCREW], ['rail-3>back_wall', [], SCREW],
      ])
    }
  })

  it('gives fixings and a screw to no joint but the ones to the back wall', async () => {
    // A design saved before panels stood at the walls, with a divider on the lowest tower
    // shelf, up to the next one. Every other kind of joint is in it.
    const divider = { id: 'divider-1', type: 'divider', x: 1252, y0: 1152, h: 360, z: 0, d: 448 }
    const plan = await assemblyPlan(await stock(balanced, true, () => [...before(), divider], marked([256, 1280, 2048])))
    expect(atWall(plan).map((joint) => joint.fixings.length)).toEqual([1, 1, 1])
    const others = plan.joints.filter((joint) => joint.kind !== 'at_back_wall')
    expect([...new Set(others.map((joint) => joint.kind))].toSorted()).toEqual(['end_at_wall', 'end_on_face', 'on_floor', 'on_top', 'stands_on'])
    for (const joint of others) expect(Object.keys(joint), joint.id).toEqual(['id', 'kind', 'part', 'to', 'ground', 'end', 'method', 'tools', 'holes', 'support'])
    // The wall screws are the method of a joint to the back wall, and of no other. They
    // are neither pocket holes nor a support.
    for (const joint of atWall(plan)) expect([joint.method, joint.tools, joint.holes, joint.support], joint.id).toEqual(['wall_screws', ['drill'], null, null])
    for (const joint of others) expect(joint.method, joint.id).not.toBe('wall_screws')
  })

  it('names no screw while a setting for the rails is not chosen', async () => {
    const design = await stock(hanging, false, asIs, marked([512, 1536]))
    const fixing = (n, x, screws) => ({ id: `fixing-${n}`, rail: `rail-${n}`, stud: `stud-${n}`, x, y: 2608, screws })
    const walls = async (unset) => atWall(await assemblyPlan(design, {}, { ...MATERIALS_DEFAULTS, ...unset })).map((joint) => [joint.fixings, joint.screw])
    expect(await walls({})).toEqual([[[fixing(1, 512, 1)], SCREW], [[fixing(2, 1536, 1)], SCREW]])
    // The fixings are still there: a found stud is a place for a screw, whatever the screw.
    expect(await walls({ screw: null })).toEqual([[[fixing(1, 512, 1)], null], [[fixing(2, 1536, 1)], null]])
    expect(await walls({ screwEnd: null })).toEqual([[[fixing(1, 512, 1)], null], [[fixing(2, 1536, 1)], null]])
    // With no number of screws for a stud, a fixing has none either.
    expect(await walls({ screwsPerStud: null })).toEqual([[[fixing(1, 512, null)], null], [[fixing(2, 1536, null)], null]])
    // With no width a rail is no board, so there is no joint to carry anything.
    expect(await walls({ railW: null })).toEqual([])

    // The entry that says so is in the plan, each time a setting is not chosen. The two
    // rails end on the two faces of the middle panel, and the joinery moves their holes
    // apart, so it has no entry of its own.
    const whats = async (unset) => (await assemblyPlan(design, {}, { ...MATERIALS_DEFAULTS, ...unset })).notCovered.map((entry) => entry.what)
    expect(await whats({})).toEqual([])
    expect(await whats({ screw: null })).toEqual(['settings'])
    expect(await whats({ railW: null })).toEqual(['no_rail', 'settings'])
    // With the holes left where they were, the joinery's entry is last.
    expect(await whats({ pocketStagger: 0 })).toEqual(['opposed'])
    expect(await whats({ screw: null, pocketStagger: 0 })).toEqual(['settings', 'opposed'])
  })

  it('reads the settings as the cut list does: in inches, and for the rails too', async () => {
    // A unit made for boards 1/2 in thick, with a rod 1 in across. With the starting
    // settings its boards overlap, and it is not ready.
    expect((await assemblyPlan(thin())).blockers.map((blocker) => blocker.reason)).toEqual(['problems'])
    const plan = await assemblyPlan(thin(), {}, { ...MATERIALS_DEFAULTS, boardT: 0.5, rodR: 0.5, railW: 2, screw: 'another screw' })
    expect(plan.ready).toBe(true)
    expect(plan.nodes.map((node) => [node.id, node.box, node.thickness])).toEqual([
      ['panel-1', { x0: 0, x1: 16, y0: 0, y1: 1000, z0: 0, z1: 448 }, 16],
      ['panel-2', { x0: 1000, x1: 1016, y0: 0, y1: 1000, z0: 0, z1: 448 }, 16],
      ['shelf-1', { x0: 0, x1: 1016, y0: 1000, y1: 1016, z0: 0, z1: 448 }, 16],
      ['rail-1', { x0: 16, x1: 1000, y0: 936, y1: 1000, z0: 0, z1: 16 }, 16],
      ['rod-1', { x0: 16, x1: 1000, y0: 944, y1: 976, z0: 284, z1: 316 }, null],
    ])
    expect(atWall(plan).map((joint) => joint.screw)).toEqual(['another screw'])
    expect(plan.steps.map((step) => step.part)).toEqual(['panel-1', 'panel-2', 'rail-1', 'shelf-1', 'rod-1'])
  })

  it('is put together from the nodes, the joints, the order and the entries of the files beside it', async () => {
    const designs = [
      await stock(balanced, true, splitDrawer('drawer-3'), marked([512, 1280])),
      await stock(balanced, true, before, { obstacles: [outlet] }),
      await stock(hanging, false, (parts) => parts.map((part) => (part.id === 'shelf-1' ? { ...part, y: part.y + 96 } : part))),
      await stock(shelving, true),
      await stock(balanced, true, splitDrawer('drawer-2')),
    ]
    for (const design of designs) {
      const plan = await assemblyPlan(design)
      const list = await cutList(design)
      const mount = await wallMount(design)
      const nodes = assemblyNodes(list.rows, design.parts, mount.rails, s)
      const all = [...groundJoints(nodes, 2304), ...boardJoints(nodes)]
      const joints = nodes.flatMap((node) => all.filter((joint) => joint.part === node.id))

      expect(plan.nodes.map((node) => without(node, 'length', 'width', 'thickness'))).toEqual(nodes)
      // The joints as joints.jsx gives them, before how each is made is filled in.
      const bare = (joint) => ({ ...without(joint, 'holes', 'support'), method: null, tools: [] })
      expect(plan.joints.map((joint) => without(bare(joint), 'fixings', 'screw'))).toEqual(joints)
      // The order and the loose boards read the joints by which a board hangs the other
      // way round.
      const hung = hungJoints(nodes, joints)
      expect({ steps: plan.steps, stuck: plan.stuck }).toEqual(buildOrder(nodes, joints, hung))
      // The joinery is joinery's, for the plan as it is before it: these joints, and the
      // entries of notcovered.jsx.
      const entries = notCovered(nodes, joints, looseBoards(nodes, joints, hung), list.leftOut, mount.notes)
      const before = { ...without(plan, 'tools', 'hardware', 'toolList'), joints: plan.joints.map(bare), notCovered: entries }
      expect(without(plan, 'hardware', 'toolList')).toEqual(joinery(before))
      expect(plan.notCovered.filter((entry) => !['opposed', 'no_room', 'covered', 'seam', 'on_seam', 'part_end'].includes(entry.what))).toEqual(entries.filter((entry) => entry.what !== 'fixings'))
      // And what it needs bought, and its tools, are hardware.jsx's.
      expect(plan.hardware).toEqual(joineryLines(plan))
      expect(plan.toolList).toEqual(joineryTools(plan, design.tool_profile))
    }
    // The five designs say most of what the entries can say. The first has a divider that
    // hangs under a shelf, which is not loose. The last has one with a drawer over it.
    const whats = []
    for (const design of designs) whats.push((await assemblyPlan(design)).notCovered.map((entry) => entry.what))
    expect(whats).toEqual([
      ['drawers', 'no_stud'],
      ['drawers', 'walls', 'studs', 'in_way'],
      ['no_rail', 'walls', 'no_shelf'],
      ['drawers', 'studs'],
      ['loose', 'drawers', 'studs'],
    ])
    // Only the first has a joint that is read the other way round.
    const hung = []
    for (const design of designs) {
      const plan = await assemblyPlan(design)
      hung.push(plan.steps.flatMap((step) => step.joints.filter((id) => plan.joints.find((joint) => joint.id === id).part !== step.part)))
    }
    expect(hung).toEqual([['shelf-1>divider-1'], [], [], [], []])
  })

  it('has a step for every node and every joint in one step, and names only its own nodes and joints', async () => {
    const designs = [await stock(balanced, true, splitDrawer('drawer-1')), await stock(balanced, true, splitDrawer('drawer-3')), await stock(balanced, true, before)]
    for (const [, layout, drawers] of STOCK) designs.push(await stock(layout, drawers, asIs, marked([512, 1280, 2048], [2048])))
    for (const [i, design] of designs.entries()) {
      const plan = await assemblyPlan(design)
      const nodes = plan.nodes.map((node) => node.id)
      const joints = plan.joints.map((joint) => joint.id)
      expect(plan.ready, i).toBe(true)
      expect(plan.blockers, i).toEqual([])
      expect(plan.stuck, i).toEqual([])
      expect(new Set(nodes).size, i).toBe(nodes.length)
      expect(new Set(joints).size, i).toBe(joints.length)
      expect(plan.steps.map((step) => step.part).toSorted(), i).toEqual(nodes.toSorted())
      expect(plan.steps.flatMap((step) => step.joints).toSorted(), i).toEqual(joints.toSorted())
      for (const joint of plan.joints) {
        expect(nodes, joint.id).toContain(joint.part)
        expect([...nodes, null], joint.id).toContain(joint.to)
      }
      for (const step of plan.steps) expect(nodes, step.part).toEqual(expect.arrayContaining(step.after))
      for (const entry of plan.notCovered) expect(nodes, entry.what).toEqual(expect.arrayContaining(entry.nodes))
    }
  })

  it('gives ready, blockers, nodes, joints, steps, stuck, notCovered, tools, hardware and toolList, as plain JSON in whole stored units', async () => {
    const plans = [
      await assemblyPlan(await stock(balanced, true, splitDrawer('drawer-3'), { ...marked([512, 1280]), obstacles: [outlet] })),
      await assemblyPlan(await stock(hanging, false), {}, { ...MATERIALS_DEFAULTS, screwsPerStud: null }),
      await assemblyPlan(await stock(hanging, false, renamed('rod-3', 'rail-1'))),
      await assemblyPlan(undefined),
    ]
    expect(plans.map((plan) => plan.ready)).toEqual([true, true, false, false])
    for (const plan of plans) {
      expect(Object.keys(plan)).toEqual(['ready', 'blockers', 'nodes', 'joints', 'steps', 'stuck', 'notCovered', 'tools', 'hardware', 'toolList'])
      // Nothing is lost or changed on the way through JSON: no undefined and no NaN.
      expect(JSON.parse(JSON.stringify(plan))).toStrictEqual(plan)
      for (const node of plan.nodes) {
        const lengths = [...Object.values(node.box), node.length, ...(node.type === 'rod' ? [] : [node.width, node.thickness])]
        for (const length of lengths) expect(Number.isSafeInteger(length), node.id).toBe(true)
      }
      // The places of the holes and of the supports are whole stored units too.
      for (const joint of plan.joints) {
        const lengths = [...(joint.holes?.at ?? []), ...(joint.support === null ? [] : [joint.support.up, joint.support.out])]
        for (const length of lengths) expect(Number.isSafeInteger(length), joint.id).toBe(true)
      }
    }
  })

  it('shares nothing with the design, which may be one that cannot be changed', async () => {
    const baseboard = { height: { value: 128, source: 'measured' }, thickness: { value: 16, source: 'measured' } }
    const ready = await stock(balanced, true, splitDrawer('drawer-3'), { ...marked([512, 1280]), obstacles: [outlet], baseboard })
    const designs = [
      ready,
      // Not ready: by each blocker of the cut list, and by the ids.
      { ...ready, zone: { ...ready.zone, depth: { value: 768, source: 'entered' } } },
      { ...ready, parts: ready.parts.map((part) => (part.id === 'rod-2' ? { ...part, x1: 900 } : part)) },
      { ...ready, parts: [...ready.parts, { id: 'hook-1', type: 'hook' }] },
      { ...ready, parts: renamed('shelf-2', 'rail-1')(ready.parts) },
    ]
    const reasons = []
    for (const design of designs) {
      const plan = await assemblyPlan(design)
      reasons.push(plan.blockers.map((blocker) => blocker.reason))
      // The same plan from a design that cannot be changed, and no error.
      const frozen = freeze(structuredClone(design))
      const again = await assemblyPlan(frozen)
      expect(again).toEqual(plan)
      // No object or list of the plan is one of the design's.
      const given = objectsOf(frozen)
      expect([...objectsOf(again)].filter((object) => given.has(object))).toEqual([])
    }
    expect(reasons).toEqual([[], ['measure'], ['problems'], ['parts'], ['ids']])
  })

  it('gives an equal plan each time, and a new one', async () => {
    const design = await stock(balanced, true, splitDrawer('drawer-2'), marked([512]))
    const start = JSON.stringify(design)
    const first = await assemblyPlan(design)
    const second = await assemblyPlan(design)
    expect(second).toEqual(first)
    expect(JSON.stringify(design)).toBe(start)
    // No object or list of one plan is in the other, so changing one changes nothing else.
    const firsts = objectsOf(first)
    expect([...objectsOf(second)].filter((object) => firsts.has(object))).toEqual([])
    const copy = structuredClone(first)
    first.nodes[0].box.x0 = -1
    first.nodes[0].parts.push('changed')
    atWall(first)[0].fixings[0].x = -1
    first.steps[2].joints.length = 0
    first.notCovered[0].nodes.push('changed')
    first.joints.reverse()
    expect(JSON.stringify(design)).toBe(start)
    expect(second).toEqual(copy)
    expect(await assemblyPlan(design)).toEqual(copy)

    // The same for a plan that is not ready: its empty lists are its own.
    const none1 = await assemblyPlan(undefined)
    const none2 = await assemblyPlan(undefined)
    const empties = objectsOf(none1)
    expect([...objectsOf(none2)].filter((object) => empties.has(object))).toEqual([])
  })

  it('has the joinery in the plan: how each joint is made, with its holes, its supports and its tools', async () => {
    const plan = await assemblyPlan(await stock(balanced, true))
    const joint = (id) => plan.joints.find((each) => each.id === id)
    expect(joint('shelf-1.left>panel-1')).toMatchObject({
      method: 'pocket_screws',
      tools: ['pocket_hole_jig', 'drill'],
      holes: { board: 'shelf-1', end: 'left', face: 'under', from: 'back', at: [32, 224, 416], screw: POCKET },
      support: null,
    })
    expect(joint('rod-1.left>panel-3')).toMatchObject({ method: 'rod_supports', tools: ['drill'], holes: null })
    expect(joint('rod-1.left>panel-3').support).toMatchObject({ board: 'panel-3', face: 'right', support: 'closed' })
    expect(joint('panel-1>floor')).toMatchObject({ method: 'rests', tools: [], holes: null, support: null })
    expect(plan.tools).toEqual(['drill', 'pocket_hole_jig'])
    // The note that the joinery is not in the steps is not in the plan, and the joinery
    // has none of its own for a stock layout.
    expect(plan.notCovered.map((entry) => entry.what)).toEqual(['drawers', 'studs'])
    // No joint has a field for fasteners: the screws are named by its holes and its support.
    for (const each of plan.joints) expect(Object.keys(each), each.id).not.toContain('fasteners')
  })

  it('says what the joinery cannot cover for three designs the editor accepts, each on the board whose step carries it', async () => {
    const whats = (plan) => plan.notCovered.slice(2).map((entry) => [entry.what, entry.nodes])
    // The top shelf of Balanced cut in two over the middle of Panel 1, the right half less
    // deep: two boards, which meet on the top of that panel.
    const halves = (parts) => parts.flatMap((part) => (part.id === 'shelf-5' ? [{ ...part, x1: 972 }, { ...part, id: 'shelf-9', x0: 972, d: 384 }] : [part]))
    const cut = await assemblyPlan(await stock(balanced, true, halves))
    expect(cut.ready).toBe(true)
    expect(cut.joints.filter((joint) => joint.holes?.board === 'panel-1' && joint.holes.end === 'top').map((joint) => joint.id)).toEqual(['shelf-5>panel-1', 'shelf-9>panel-1'])
    expect(whats(cut)).toEqual([['seam', ['panel-1']]])
    // Halves of one depth are one board, so its panel is not named.
    const equal = (parts) => halves(parts).map((part) => (part.id === 'shelf-9' ? { ...part, d: 448 } : part))
    expect(whats(await assemblyPlan(await stock(balanced, true, equal)))).toEqual([])

    // Shelf 2 of the tower moved down until it lies on Shelf 1, which goes up before it.
    const down = (parts) => parts.map((part) => (part.id === 'shelf-2' ? { ...part, y: parts.find((one) => one.id === 'shelf-1').y + 24 } : part))
    const stacked = await assemblyPlan(await stock(balanced, true, down))
    expect(stacked.ready).toBe(true)
    expect(stacked.steps.map((step) => step.part).filter((id) => ['shelf-1', 'shelf-2'].includes(id))).toEqual(['shelf-1', 'shelf-2'])
    expect(whats(stacked)).toEqual([['covered', ['shelf-2']]])

    // Shelf 1 typed in 1/2 in deep: no hole at either end, and six screws fewer to buy.
    const thinned = await assemblyPlan(await stock(balanced, true, (parts) => parts.map((part) => (part.id === 'shelf-1' ? { ...part, d: 16 } : part))))
    expect(thinned.ready).toBe(true)
    expect(thinned.joints.filter((joint) => joint.method === 'pocket_screws' && joint.holes === null).map((joint) => joint.id)).toEqual(['shelf-1.left>panel-1', 'shelf-1.right>panel-2'])
    expect(whats(thinned)).toEqual([['no_room', ['shelf-1']]])
    expect(thinned.hardware[0].count).toBe((await assemblyPlan(await stock(balanced, true))).hardware[0].count - 6)
    // No hole of any of the three is measured from an edge its face does not have.
    for (const plan of [cut, stacked, thinned]) {
      for (const joint of plan.joints.filter((each) => each.holes !== null)) expect(joint.holes.from, joint.id).toBe(joint.holes.face === 'front' || joint.holes.face === 'back' ? 'bottom' : 'back')
    }
  })

  it('moves the pocket holes that face each other through a panel apart, in every stock layout, and has nothing left to say of them', async () => {
    // Where every hole of an end is, in the room: up from the floor or out from the back wall.
    const inRoom = (plan, joint) => {
      const { box } = plan.nodes.find((node) => node.id === joint.holes.board)
      return joint.holes.at.map((along) => (joint.holes.from === 'back' ? box.z0 : box.y0) + along)
    }
    for (const [name, layout, drawers] of STOCK) {
      const about = `${name}, drawers ${drawers ? 'on' : 'off'}`
      const design = await stock(layout, drawers)
      const plan = await assemblyPlan(design)
      expect(plan.notCovered.map((entry) => entry.what), about).not.toContain('opposed')
      // Two ends of one kind of board on the two faces of one panel share no place, and
      // none of their holes is nearer than 1/2 in to one of the other's.
      const ends = plan.joints.filter((joint) => joint.kind === 'end_on_face' && joint.holes !== null)
      const boxOf = (id) => plan.nodes.find((node) => node.id === id).box
      // Whether two boards share some of the panel across the edge their holes are
      // measured from: height for shelves, depth for rails.
      const share = (a, b) => {
        const across = a.holes.from === 'back' ? 'y' : 'z'
        return Math.min(boxOf(a.part)[`${across}1`], boxOf(b.part)[`${across}1`]) > Math.max(boxOf(a.part)[`${across}0`], boxOf(b.part)[`${across}0`])
      }
      let pairs = 0
      for (const a of ends.filter((joint) => joint.end === 'right')) {
        for (const b of ends.filter((joint) => joint.end === 'left' && joint.to === a.to && joint.holes.from === a.holes.from && share(a, joint))) {
          pairs++
          const apart = inRoom(plan, a).flatMap((at) => inRoom(plan, b).map((other) => Math.abs(at - other)))
          expect(Math.min(...apart), `${about}: ${a.id} ${b.id}`).toBe(16)
        }
      }
      // The rails at each middle panel, and in Shelving the shelves of its two towers.
      expect(pairs, about).toBeGreaterThanOrEqual(name === 'hanging' ? 1 : 2)
      // Moving a hole takes none away: as many screws as with no hole moved.
      const unmoved = await assemblyPlan(design, {}, { ...MATERIALS_DEFAULTS, pocketStagger: 0 })
      expect(plan.hardware, about).toEqual(unmoved.hardware)
      expect(unmoved.notCovered.map((entry) => entry.what), about).toContain('opposed')
      // And nothing else in the plan differs but the places of those holes and that entry.
      const bare = (each) => ({ ...each, joints: each.joints.map((joint) => (joint.holes === null ? joint : { ...joint, holes: { ...joint.holes, at: joint.holes.at.length } })), notCovered: each.notCovered.filter((entry) => entry.what !== 'opposed') })
      expect(bare(plan), about).toEqual(bare(unmoved))
    }
    // The rails of Balanced: 3/4 and 2 1/4 in up at a right end that faces another rail,
    // 1 1/4 and 2 3/4 in up at such a left end, and 1 and 2 1/2 in at the side walls.
    const plan = await assemblyPlan(await stock(balanced, true))
    expect(plan.joints.filter((joint) => joint.holes !== null && joint.part.startsWith('rail')).map((joint) => [joint.id, joint.holes.at])).toEqual([
      ['rail-1.right>panel-1', [24, 72]], ['rail-1.left>panel-3', [32, 80]],
      ['rail-2.left>panel-1', [40, 88]], ['rail-2.right>panel-2', [24, 72]],
      ['rail-3.left>panel-2', [40, 88]], ['rail-3.right>panel-4', [32, 80]],
    ])
  })

  it('hangs a divider that nothing holds under the shelf on its top: its step comes after the shelf\'s, with the joint between the two', async () => {
    const plan = await assemblyPlan(await stock(balanced, true, splitDrawer('drawer-3')))
    expect(plan.ready).toBe(true)
    // The shelf over the drawer stack goes up on its two panels, and then the divider.
    const at = plan.steps.findIndex((step) => step.part === 'shelf-1')
    expect(plan.steps.slice(at, at + 2)).toEqual([
      { part: 'shelf-1', phase: 'shelves', joints: ['shelf-1.left>panel-1', 'shelf-1.right>panel-2'], after: ['panel-1', 'panel-2'] },
      { part: 'divider-1', phase: 'shelves', joints: ['shelf-1>divider-1'], after: ['shelf-1'] },
    ])
    // The joint is as it is for any shelf on the top of a divider: the shelf is its
    // `part`, and the holes are in the top end of the divider.
    expect(plan.joints.find((joint) => joint.id === 'shelf-1>divider-1')).toEqual({
      id: 'shelf-1>divider-1',
      kind: 'on_top',
      part: 'shelf-1',
      to: 'divider-1',
      ground: null,
      end: null,
      method: 'pocket_screws',
      tools: ['pocket_hole_jig', 'drill'],
      holes: { board: 'divider-1', end: 'top', face: 'left', from: 'back', at: [32, 212, 392], screw: POCKET },
      support: null,
    })
    // The shelf holds the divider, so no entry says that a board is loose.
    expect(plan.notCovered.map((entry) => entry.what)).toEqual(['drawers', 'studs'])
    expect(plan.stuck).toEqual([])
    // Every joint is made at one step, and every board but the hanging one comes after
    // the boards its joints name as holding it.
    expect(plan.steps.flatMap((step) => step.joints).toSorted()).toEqual(plan.joints.map((joint) => joint.id).toSorted())
    const place = (id) => plan.steps.findIndex((step) => step.part === id)
    for (const joint of plan.joints.filter((each) => each.to !== null && each.id !== 'shelf-1>divider-1')) expect(place(joint.to), joint.id).toBeLessThan(place(joint.part))
  })

  it('leaves a divider that no board lies on as it was: loose, with its own step in its place and no joint', async () => {
    for (const id of ['drawer-1', 'drawer-2']) {
      const plan = await assemblyPlan(await stock(balanced, true, splitDrawer(id)))
      expect(plan.steps.find((step) => step.part === 'divider-1'), id).toEqual({ part: 'divider-1', phase: 'shelves', joints: [], after: [] })
      expect(plan.steps.map((step) => step.part).slice(7, 11), id).toEqual(['shelf-5', 'kick-1', 'divider-1', 'shelf-1'])
      expect(plan.notCovered[0], id).toMatchObject({ what: 'loose', nodes: ['divider-1'] })
      expect(plan.notCovered.map((entry) => entry.what), id).toEqual(['loose', 'drawers', 'studs'])
    }
  })

  it('leaves a divider loose when it is all that holds one end of the shelf on its top, and says so on both steps', async () => {
    // Shelving without the two lowest shelves of its first tower. In their place, 24 in
    // up, are these shelves, and under them a divider with nothing under it, 34 3/8 to
    // 35 1/8 in from the left wall.
    const shelf = (id, x0, x1, d = 448) => ({ id, type: 'shelf', x0, x1, y: 768, z: 0, d, contents: 'bins' })
    const over = (...shelves) => (parts) => [...parts.filter((part) => !['shelf-1', 'shelf-3'].includes(part.id)), ...shelves, { id: 'divider-1', type: 'divider', x: 1100, y0: 400, h: 344, z: 0, d: 448 }]
    const stepsOf = (plan, ...ids) => plan.steps.filter((step) => ids.includes(step.part))
    const first = (plan) => plan.notCovered.slice(0, 2).map((entry) => [entry.what, entry.nodes])

    // A shelf from Panel 1 that stops on the top of the divider: its right end is held by
    // nothing else. The check of the design passes that end only because of the divider.
    const plan = await assemblyPlan(await stock(shelving, false, over(shelf('shelf-30', 792, 1124))))
    expect(plan.ready).toBe(true)
    expect(plan.joints.filter((joint) => joint.part === 'shelf-30').map((joint) => joint.id)).toEqual(['shelf-30.left>panel-1', 'shelf-30>divider-1'])
    // The divider goes up first, held by nothing, and the shelf is put on it.
    expect(stepsOf(plan, 'shelf-30', 'divider-1')).toEqual([
      { part: 'divider-1', phase: 'shelves', joints: [], after: [] },
      { part: 'shelf-30', phase: 'shelves', joints: ['shelf-30.left>panel-1', 'shelf-30>divider-1'], after: ['panel-1', 'divider-1'] },
    ])
    expect(first(plan)).toEqual([['loose', ['divider-1']], ['on_loose', ['shelf-30']]])
    expect(plan.notCovered.map((entry) => entry.what)).toEqual(['loose', 'on_loose', 'studs'])

    // Two shelves of unlike depth that meet over the divider: it carries an end of each.
    const two = await assemblyPlan(await stock(shelving, false, over(shelf('shelf-30', 792, 1112), shelf('shelf-31', 1112, 1524, 400))))
    expect(two.ready).toBe(true)
    expect(stepsOf(two, 'shelf-30', 'shelf-31', 'divider-1').map((step) => [step.part, step.after])).toEqual([
      ['divider-1', []], ['shelf-30', ['panel-1', 'divider-1']], ['shelf-31', ['panel-2', 'divider-1']],
    ])
    expect(first(two)).toEqual([['loose', ['divider-1']], ['on_loose', ['shelf-30', 'shelf-31']]])

    // A shelf that runs on to Panel 2 is held at both of its ends without the divider,
    // which is under its middle: that one hangs under it, and nothing is loose.
    const through = await assemblyPlan(await stock(shelving, false, over(shelf('shelf-30', 792, 1524))))
    expect(through.ready).toBe(true)
    expect(stepsOf(through, 'shelf-30', 'divider-1')).toEqual([
      { part: 'shelf-30', phase: 'shelves', joints: ['shelf-30.left>panel-1', 'shelf-30.right>panel-2'], after: ['panel-1', 'panel-2'] },
      { part: 'divider-1', phase: 'shelves', joints: ['shelf-30>divider-1'], after: ['shelf-30'] },
    ])
    expect(through.notCovered.map((entry) => entry.what)).toEqual(['studs'])
  })

  it('counts an end as held without the divider only by a face that covers the whole end, or by another held board under it', async () => {
    const loose = (plan) => plan.notCovered.filter((entry) => ['loose', 'on_loose'].includes(entry.what)).map((entry) => [entry.what, entry.nodes])
    const order = (plan, ...ids) => plan.steps.filter((step) => ids.includes(step.part)).map((step) => [step.part, step.joints])

    // A shelf from Panel 1 to the face of a low panel, with a divider that nothing holds
    // under that end. The low panel's top is `h` from the floor and the shelf's is 756.
    const low = (h) => assemblyPlan({ zone: zone(72, 96, 24), parts: [
      { id: 'panel-1', type: 'panel', x: 768, h: 2664, z: 0, d: 448 },
      { id: 'panel-2', type: 'panel', x: 1200, h, z: 0, d: 448 },
      { id: 'shelf-30', type: 'shelf', x0: 792, x1: 1200, y: 756, z: 0, d: 448, contents: 'folded' },
      { id: 'divider-2', type: 'divider', x: 1176, y0: 432, h: 300, z: 0, d: 448 },
    ] })
    // The face covers half of the end, or all of it but 1/32 in: no screw goes in there,
    // so the divider is all that holds the end. It stays loose and goes up first.
    for (const h of [744, 755]) {
      const plan = await low(h)
      expect(plan.ready, `${h}`).toBe(true)
      expect(plan.joints.find((joint) => joint.id === 'shelf-30.right>panel-2').holes, `${h}`).toBeNull()
      expect(order(plan, 'shelf-30', 'divider-2'), `${h}`).toEqual([['divider-2', []], ['shelf-30', ['shelf-30.left>panel-1', 'shelf-30.right>panel-2', 'shelf-30>divider-2']]])
      expect(loose(plan), `${h}`).toEqual([['loose', ['divider-2']], ['on_loose', ['shelf-30']]])
    }
    // The face covers the whole end: the shelf is screwed to the panel there, and the
    // divider hangs under it.
    const whole = await low(756)
    expect(whole.joints.find((joint) => joint.id === 'shelf-30.right>panel-2').holes).not.toBeNull()
    expect(order(whole, 'shelf-30', 'divider-2')).toEqual([['shelf-30', ['shelf-30.left>panel-1', 'shelf-30.right>panel-2']], ['divider-2', ['shelf-30>divider-2']]])
    expect(loose(whole)).toEqual([])

    // Shelving again, with the shelf stopping on a divider that nothing holds and, right
    // behind that divider, on a short panel that stands on the floor: the end is held
    // without the divider, which hangs.
    const behind = (parts) => [
      ...parts.filter((part) => !['shelf-1', 'shelf-3'].includes(part.id)),
      { id: 'shelf-30', type: 'shelf', x0: 792, x1: 1124, y: 768, z: 0, d: 448, contents: 'bins' },
      { id: 'divider-1', type: 'divider', x: 1100, y0: 400, h: 344, z: 200, d: 248 },
      { id: 'panel-9', type: 'panel', x: 1100, h: 744, z: 0, d: 200 },
    ]
    const plan = await assemblyPlan(await stock(shelving, false, behind))
    expect(plan.ready).toBe(true)
    expect(order(plan, 'shelf-30', 'divider-1')).toEqual([['shelf-30', ['shelf-30.left>panel-1', 'shelf-30>panel-9']], ['divider-1', ['shelf-30>divider-1']]])
    expect(loose(plan)).toEqual([])
  })

  it('still puts the top shelf up first of the shelves when a divider hangs under it', async () => {
    // A divider under the top shelf of Balanced without drawers, in front of the rail and
    // stopping short of the tower shelf under it.
    const divider = { id: 'divider-1', type: 'divider', x: 1252, y0: 2464, h: 200, z: 24, d: 424 }
    const plan = await assemblyPlan(await stock(balanced, false, (parts) => [...parts, divider]))
    expect(plan.ready).toBe(true)
    expect(plan.steps.map((step) => step.part)).toEqual([
      'panel-3', 'panel-1', 'rail-1', 'panel-2', 'rail-2', 'panel-4', 'rail-3',
      'shelf-7', 'shelf-1', 'shelf-2', 'shelf-3', 'shelf-4', 'shelf-5', 'shelf-6', 'divider-1',
      'rod-2', 'rod-3', 'rod-1',
    ])
    // The top shelf waits for its panels and rails only, and the divider for the top shelf.
    expect(plan.steps[7]).toEqual({
      part: 'shelf-7',
      phase: 'shelves',
      joints: ['shelf-7>panel-1', 'shelf-7>panel-2', 'shelf-7>panel-3', 'shelf-7>panel-4', 'shelf-7>rail-1', 'shelf-7>rail-2', 'shelf-7>rail-3'],
      after: ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'rail-1', 'rail-2', 'rail-3'],
    })
    expect(plan.steps[14]).toEqual({ part: 'divider-1', phase: 'shelves', joints: ['shelf-7>divider-1'], after: ['shelf-7'] })
    expect(plan.notCovered.map((entry) => entry.what)).toEqual(['studs'])
  })

  it('gives the plan `joinery` gives for it: going through the joinery again changes nothing', async () => {
    const designs = [
      await stock(balanced, true, splitDrawer('drawer-3'), marked([512, 1280])),
      await stock(balanced, true, before, { obstacles: [outlet] }),
      await stock(shelving, true),
      { zone: zone(72, 96, 24), parts: [] },
      undefined,
    ]
    for (const [i, design] of designs.entries()) {
      const plan = await assemblyPlan(design)
      const start = JSON.stringify(plan)
      const again = joinery(plan)
      expect(again, i).toEqual(plan)
      // One entry about screws that would meet, not two, and so for each of the joinery's own.
      for (const what of ['opposed', 'no_room', 'covered', 'seam', 'on_seam', 'part_end']) expect(again.notCovered.filter((entry) => entry.what === what).length, `${i} ${what}`).toBeLessThan(2)
      expect(JSON.stringify(plan), i).toBe(start)
    }
  })

  it('puts the top shelf up before the toe kick and the shelves between the panels, with all four panels and the rails up', async () => {
    const plan = await assemblyPlan(await stock(balanced, true))
    expect(plan.steps.map((step) => step.part)).toEqual([
      'panel-3', 'panel-1', 'rail-1', 'panel-2', 'rail-2', 'panel-4', 'rail-3',
      'shelf-5', 'kick-1', 'shelf-1', 'shelf-2', 'shelf-3', 'shelf-4',
      'rod-2', 'rod-3', 'rod-1',
    ])
    // The screws that fix it go through the tops of the panels, drilled in a face that
    // is inside a bay.
    const tops = plan.joints.filter((joint) => joint.part === 'shelf-5' && joint.holes !== null)
    expect(tops.map((joint) => [joint.holes.board, joint.holes.end])).toEqual([['panel-1', 'top'], ['panel-2', 'top'], ['panel-3', 'top'], ['panel-4', 'top']])
  })

  it('gives what the joinery needs bought, and its tools against the tool answers of the design', async () => {
    const design = await stock(balanced, true)
    // 52 pocket holes: see hardware.test.jsx.
    const hardware = [{ id: 'pocket_screws', what: 'pocket_screws', count: 52, name: POCKET }]
    const profile = (tools) => ({ tools, cutting: 'store', experience: 'none' })
    // No tool answers, or "I don't know yet": the jig is listed, and not known.
    for (const tool_profile of [undefined, null, {}, profile('unknown')]) {
      const plan = await assemblyPlan({ ...design, tool_profile })
      expect(plan.hardware).toEqual(hardware)
      expect(plan.toolList).toEqual([{ tool: 'pocket_hole_jig', status: 'unknown' }])
    }
    expect((await assemblyPlan({ ...design, tool_profile: profile(['drill']) })).toolList).toEqual([{ tool: 'pocket_hole_jig', status: 'get' }])
    expect((await assemblyPlan({ ...design, tool_profile: profile(['pocket_hole_jig', 'drill']) })).toolList).toEqual([{ tool: 'pocket_hole_jig', status: 'have' }])
    // The tool answers change nothing else in the plan.
    const owned = await assemblyPlan({ ...design, tool_profile: profile(['pocket_hole_jig']) })
    expect(without(owned, 'toolList')).toEqual(without(await assemblyPlan(design), 'toolList'))
    // They are what hardware.jsx gives for the plan.
    expect(owned.hardware).toEqual(joineryLines(owned))
    expect(owned.toolList).toEqual(joineryTools(owned, profile(['pocket_hole_jig'])))
  })

  it('has no hardware and lists no tool for a design with no joint that takes one', async () => {
    // A space with no parts, and a rod between two walls: nothing in the plan holds its ends.
    const rod = { zone: zone(72, 96, 24), parts: [{ id: 'rod-1', type: 'rod', x0: 0, x1: 2304, y: 2000, z: 352, contents: 'short' }] }
    for (const design of [{ zone: zone(72, 96, 24), parts: [] }, rod]) {
      const plan = await assemblyPlan(design)
      expect(plan.ready).toBe(true)
      expect([plan.tools, plan.hardware, plan.toolList]).toEqual([[], [], []])
    }
  })

  it("reads the joinery's settings from the same settings, and uses the starting value of one that is not there", async () => {
    const design = await stock(hanging, false)
    // The starting settings of the cut list name none of the joinery's.
    expect(Object.keys(MATERIALS_DEFAULTS).filter((name) => name in JOINERY_DEFAULTS)).toEqual([])
    const plain = await assemblyPlan(design)
    expect(await assemblyPlan(design, {}, MATERIALS_DEFAULTS)).toEqual(plain)
    expect(await assemblyPlan(design, {}, { ...MATERIALS_DEFAULTS, ...JOINERY_DEFAULTS })).toEqual(plain)
    expect(plain.hardware).toEqual([{ id: 'pocket_screws', what: 'pocket_screws', count: 17, name: POCKET }])
    expect(plain.joints.find((joint) => joint.id === 'rod-1.left>panel-2').support.screws).toBe(JOINERY_DEFAULTS.supportScrews)

    // Another screw, and holes no more than 3 in apart: five in the top of each of the
    // three panels where there were three, by another name. The rails keep their two.
    const changed = await assemblyPlan(design, {}, { ...MATERIALS_DEFAULTS, pocketScrew: 'a short screw', pocketSpacing: 3 })
    expect(changed.hardware).toEqual([{ id: 'pocket_screws', what: 'pocket_screws', count: 23, name: 'a short screw' }])
    expect(changed.joints.find((joint) => joint.id === 'shelf-1>panel-1').holes).toMatchObject({ at: [32, 128, 224, 320, 416], screw: 'a short screw' })
    expect(changed.joints).toEqual(joinery(plain, { ...JOINERY_DEFAULTS, pocketScrew: 'a short screw', pocketSpacing: 3 }).joints)
  })

  it("is reached through the engine's one entry point, and the files behind it are not", () => {
    expect(engine.assemblyPlan).toBe(assemblyPlan)
    for (const name of ['assemblyNodes', 'boardJoints', 'groundJoints', 'looseBoards', 'hungJoints', 'holdOf', 'buildOrder', 'notCovered', 'endRun', 'pocketHoles']) {
      expect(Object.keys(engine), name).not.toContain(name)
    }
  })
})