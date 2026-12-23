// The assembly plan: the one thing the screens ask of assembly/.
import { describe, expect, it } from 'vitest'
import { assemblyPlan } from './index.jsx'
import { notCovered } from './notcovered.jsx'
import { buildOrder } from './order.jsx'
import { looseBoards } from './loose.jsx'
import { boardJoints, groundJoints } from './joints.jsx'
import { assemblyNodes } from './nodes.jsx'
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
const none = { nodes: [], joints: [], steps: [], stuck: [], notCovered: [] }

// The words of the blocker made here, and the name of the wall screw.
const IDS = 'Two boards of this design have the same id, so no steps can be made from it.'
const SCREW = '#10 x 2 1/2 in washer-head wood screw'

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
    // A rod has a length only.
    expect(of('rod-3')).toEqual({ id: 'rod-3', length: 712, width: null, thickness: null })
    for (const node of nodes) expect(Object.keys(node), node.id).toEqual(['id', 'type', 'label', 'parts', 'box', 'length', 'width', 'thickness'])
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
        method: null,
        fasteners: [],
        tools: [],
        fixings: [
          { id: 'fixing-1', rail: 'rail-1', stud: 'stud-1', x: 256, y: 2608, screws: 1 },
          { id: 'fixing-2', rail: 'rail-1', stud: 'stud-2', x: 768, y: 2608, screws: 1 },
        ],
        screw: SCREW,
      },
      {
        id: 'rail-2>back_wall',
        kind: 'at_back_wall',
        part: 'rail-2',
        to: null,
        ground: 'back_wall',
        end: null,
        method: null,
        fasteners: [],
        tools: [],
        fixings: [{ id: 'fixing-3', rail: 'rail-2', stud: 'stud-3', x: 1280, y: 2608, screws: 1 }],
        screw: SCREW,
      },
      { id: 'rail-3>back_wall', kind: 'at_back_wall', part: 'rail-3', to: null, ground: 'back_wall', end: null, method: null, fasteners: [], tools: [], fixings: [], screw: SCREW },
    ])
    // They are wallMount's, each on one joint.
    expect(atWall(plan).flatMap((joint) => joint.fixings)).toEqual((await wallMount(design)).fixings)
    // The rail with none is named by an entry of notCovered.
    expect(plan.notCovered.at(-1)).toEqual({ what: 'no_stud', nodes: ['rail-3'], message: '1 rail has no found stud a screw can go into.' })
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
    for (const joint of others) expect(Object.keys(joint), joint.id).toEqual(['id', 'kind', 'part', 'to', 'ground', 'end', 'method', 'fasteners', 'tools'])
    for (const joint of plan.joints) expect([joint.method, joint.fasteners, joint.tools], joint.id).toEqual([null, [], []])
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

    // The entry that says so is in the plan, each time a setting is not chosen.
    const whats = async (unset) => (await assemblyPlan(design, {}, { ...MATERIALS_DEFAULTS, ...unset })).notCovered.map((entry) => entry.what)
    expect(await whats({})).toEqual(['fixings'])
    expect(await whats({ screw: null })).toEqual(['fixings', 'settings'])
    expect(await whats({ railW: null })).toEqual(['no_rail', 'fixings', 'settings'])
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
    ]
    for (const design of designs) {
      const plan = await assemblyPlan(design)
      const list = await cutList(design)
      const mount = await wallMount(design)
      const nodes = assemblyNodes(list.rows, design.parts, mount.rails, s)
      const all = [...groundJoints(nodes, 2304), ...boardJoints(nodes)]
      const joints = nodes.flatMap((node) => all.filter((joint) => joint.part === node.id))

      expect(plan.nodes.map((node) => without(node, 'length', 'width', 'thickness'))).toEqual(nodes)
      expect(plan.joints.map((joint) => without(joint, 'fixings', 'screw'))).toEqual(joints)
      expect({ steps: plan.steps, stuck: plan.stuck }).toEqual(buildOrder(nodes, joints))
      expect(plan.notCovered).toEqual(notCovered(nodes, joints, looseBoards(nodes, joints), list.leftOut, mount.notes))
    }
    // The four designs say most of what the entries can say.
    const whats = []
    for (const design of designs) whats.push((await assemblyPlan(design)).notCovered.map((entry) => entry.what))
    expect(whats).toEqual([
      ['loose', 'on_loose', 'drawers', 'fixings', 'no_stud'],
      ['drawers', 'walls', 'fixings', 'studs', 'in_way'],
      ['no_rail', 'walls', 'fixings', 'no_shelf'],
      ['drawers', 'fixings', 'studs'],
    ])
  })

  it('has a step for every node and every joint in one step, and names only its own nodes and joints', async () => {
    const designs = [await stock(balanced, true, splitDrawer('drawer-1')), await stock(balanced, true, before)]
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

  it('gives ready, blockers, nodes, joints, steps, stuck and notCovered, as plain JSON in whole stored units', async () => {
    const plans = [
      await assemblyPlan(await stock(balanced, true, splitDrawer('drawer-3'), { ...marked([512, 1280]), obstacles: [outlet] })),
      await assemblyPlan(await stock(hanging, false), {}, { ...MATERIALS_DEFAULTS, screwsPerStud: null }),
      await assemblyPlan(await stock(hanging, false, renamed('rod-3', 'rail-1'))),
      await assemblyPlan(undefined),
    ]
    expect(plans.map((plan) => plan.ready)).toEqual([true, true, false, false])
    for (const plan of plans) {
      expect(Object.keys(plan)).toEqual(['ready', 'blockers', 'nodes', 'joints', 'steps', 'stuck', 'notCovered'])
      // Nothing is lost or changed on the way through JSON: no undefined and no NaN.
      expect(JSON.parse(JSON.stringify(plan))).toStrictEqual(plan)
      for (const node of plan.nodes) {
        const lengths = [...Object.values(node.box), node.length, ...(node.type === 'rod' ? [] : [node.width, node.thickness])]
        for (const length of lengths) expect(Number.isSafeInteger(length), node.id).toBe(true)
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

  it("is reached through the engine's one entry point, and the files behind it are not", () => {
    expect(engine.assemblyPlan).toBe(assemblyPlan)
    for (const name of ['assemblyNodes', 'boardJoints', 'groundJoints', 'looseBoards', 'buildOrder', 'notCovered']) {
      expect(Object.keys(engine), name).not.toContain(name)
    }
  })
})