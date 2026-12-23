// The order to put the boards of the assembly graph up in.
import { describe, expect, it } from 'vitest'
import { buildOrder } from './order.jsx'
import { boardJoints, groundJoints } from './joints.jsx'
import { assemblyNodes } from './nodes.jsx'
import { cutList } from '../materials/index.js'
import { wallMount } from '../mount/index.jsx'
import { balanced } from '../solve/balanced.jsx'
import { hanging } from '../solve/hanging.jsx'
import { shelving } from '../solve/shelving.jsx'
import old from '../fixtures/balanced_before_end_panels.json'

const s = { boardT: 24, rodR: 21 }   // 3/4 in and 21/32 in, the starting values in stored units

const size = (inches) => ({ value: inches * 32, source: 'measured' })
const zone = (w, h, d) => ({ width: size(w), height: size(h), depth: size(d) })

// The nodes and all the joints of a stock layout in a space 72 in wide, 96 in high and
// 24 in deep.
async function stock(layout, drawers, change = (parts) => parts) {
  const { parts, reason } = await layout(zone(72, 96, 24), { drawers })
  expect(reason).toBeNull()
  const design = { zone: zone(72, 96, 24), parts: change(parts) }
  const list = await cutList(design)
  expect(list.ready).toBe(true)
  const mount = await wallMount(design)
  const nodes = assemblyNodes(list.rows, design.parts, mount.rails, s)
  return { nodes, joints: [...groundJoints(nodes, 2304), ...boardJoints(nodes)] }
}

const STOCK = [['balanced', balanced, true], ['balanced', balanced, false], ['hanging', hanging, false], ['shelving', shelving, true], ['shelving', shelving, false]]

// Nodes and joints made by hand: only what buildOrder reads. A board is `y0` above the
// floor and `x0` from the left wall.
const board = (id, type, y0 = 0, x0 = 0) => ({ id, type, box: { x0, y0 } })
const on = (part, to) => ({ id: `${part}>${to}`, part, to })              // `part` is held by the board `to`
const grounded = (part) => ({ id: `${part}>floor`, part, to: null })      // `part` is held by the floor

// The boards of an order, first to last.
const parts = (order) => order.steps.map((step) => step.part)

// One drawer of Balanced cut in two side by side, as the editor's split does it: a
// divider between the halves, as high as the drawer.
const splitDrawer = (id) => (all) => all.flatMap((part) => (part.id === id
  ? [{ ...part, x1: 1252 }, { ...part, id: 'drawer-9', x0: 1276 }, { id: 'divider-1', type: 'divider', x: 1252, y0: part.y0, h: part.h, z: 0, d: 424 }]
  : [part]))

describe('buildOrder', () => {
  it('puts up Balanced with drawers: each rail as soon as its panels stand, the tower from the floor up, the rods last', async () => {
    const { nodes, joints } = await stock(balanced, true)
    // Panel 3 is first: no rail is ready before its panels stand, the four panels are all
    // on the floor, and Panel 3 is the one at the left wall. Rod 2 is before Rod 1: both
    // hang in the left section, and Rod 2 is the lower one.
    const order = buildOrder(nodes, joints)
    expect(parts(order)).toEqual([
      'panel-3', 'panel-1', 'rail-1', 'panel-2', 'rail-2', 'panel-4', 'rail-3',
      'kick-1', 'shelf-1', 'shelf-2', 'shelf-3', 'shelf-4', 'shelf-5',
      'rod-2', 'rod-3', 'rod-1',
    ])
    expect(order.stuck).toEqual([])
  })

  it('puts up Hanging', async () => {
    const { nodes, joints } = await stock(hanging, false)
    // Here the panel at the left wall is Panel 2, and Panel 1 is the one in the middle.
    expect(parts(buildOrder(nodes, joints))).toEqual(['panel-2', 'panel-1', 'rail-1', 'panel-3', 'rail-2', 'shelf-1', 'rod-2', 'rod-3', 'rod-1'])
  })

  it('puts up Shelving with drawers', async () => {
    const { nodes, joints } = await stock(shelving, true)
    // The shelves of the two towers go in together, by height: at one height the left
    // one first. The top shelf lies on every panel and rail, and is the highest.
    expect(parts(buildOrder(nodes, joints))).toEqual([
      'panel-3', 'panel-1', 'rail-1', 'panel-2', 'rail-2', 'panel-4', 'rail-3',
      'kick-1', 'shelf-1', 'shelf-2', 'shelf-3', 'shelf-4', 'shelf-5', 'shelf-6', 'shelf-7', 'shelf-8', 'shelf-9', 'shelf-10', 'shelf-11',
      'rod-1',
    ])
  })

  it('puts up a design saved before panels stood at the walls', async () => {
    const { nodes, joints } = await stock(balanced, true, () => structuredClone(old.cases[0].parts))
    // The first and the last rail each have one end at a side wall, so each waits for
    // one panel only. Rail 3 is ready at the same time as Rail 2, and is further right.
    const order = buildOrder(nodes, joints)
    expect(parts(order)).toEqual([
      'panel-1', 'rail-1', 'panel-2', 'rail-2', 'rail-3',
      'kick-1', 'shelf-1', 'shelf-2', 'shelf-3', 'shelf-4', 'shelf-5',
      'rod-2', 'rod-3', 'rod-1',
    ])
    // A joint to a wall is made at the step, but a wall is nothing to wait for.
    expect(order.steps[11]).toEqual({ part: 'rod-2', phase: 'rods', joints: ['rod-2.left>left_wall', 'rod-2.right>panel-1'], after: ['panel-1'] })
  })

  it('says for each step the board, its phase, the joints made and the boards it comes after', async () => {
    const { nodes, joints } = await stock(balanced, true)
    const { steps } = buildOrder(nodes, joints)
    expect(steps[0]).toEqual({ part: 'panel-3', phase: 'frame', joints: ['panel-3>floor'], after: [] })
    expect(steps[7]).toEqual({ part: 'kick-1', phase: 'shelves', joints: ['kick-1>floor', 'kick-1.left>panel-1', 'kick-1.right>panel-2'], after: ['panel-1', 'panel-2'] })
    // The top shelf lies on all four panels and all three rails.
    expect(steps[12]).toEqual({
      part: 'shelf-5',
      phase: 'shelves',
      joints: ['shelf-5>panel-1', 'shelf-5>panel-2', 'shelf-5>panel-3', 'shelf-5>panel-4', 'shelf-5>rail-1', 'shelf-5>rail-2', 'shelf-5>rail-3'],
      after: ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'rail-1', 'rail-2', 'rail-3'],
    })
  })

  it('has every board once, after every board that holds it, and every joint once', async () => {
    for (const [name, layout, drawers] of STOCK) {
      const { nodes, joints } = await stock(layout, drawers)
      const { steps, stuck } = buildOrder(nodes, joints)
      const about = `${name}, drawers ${drawers ? 'on' : 'off'}`
      expect(stuck, about).toEqual([])
      expect(steps.map((step) => step.part).toSorted(), about).toEqual(nodes.map((node) => node.id).toSorted())
      expect(steps.flatMap((step) => step.joints).toSorted(), about).toEqual(joints.map((joint) => joint.id).toSorted())
      const place = (id) => steps.findIndex((step) => step.part === id)
      for (const joint of joints) {
        if (joint.to !== null) expect(place(joint.to), `${about}: ${joint.id}`).toBeLessThan(place(joint.part))
      }
    }
  })

  it('keeps each phase in one run: the frame, then the shelves, then the rods', async () => {
    for (const [name, layout, drawers] of STOCK) {
      const { nodes, joints } = await stock(layout, drawers)
      const phases = buildOrder(nodes, joints).steps.map((step) => step.phase)
      // The phases with the repeats taken out.
      const runs = phases.filter((phase, i) => phase !== phases[i - 1])
      expect(runs, `${name}, drawers ${drawers ? 'on' : 'off'}`).toEqual(['frame', 'shelves', 'rods'])
    }
  })

  it('puts a divider between the shelf it stands on and the shelf that lies on it', async () => {
    // A divider on the lowest tower shelf of Balanced without drawers, up to the next shelf.
    const divider = { id: 'divider-1', type: 'divider', x: 1252, y0: 384, h: 360, z: 0, d: 448 }
    const { nodes, joints } = await stock(balanced, false, (all) => [...all, divider])
    const { steps } = buildOrder(nodes, joints)
    expect(steps.slice(7, 10)).toEqual([
      { part: 'shelf-1', phase: 'shelves', joints: ['shelf-1.left>panel-1', 'shelf-1.right>panel-2'], after: ['panel-1', 'panel-2'] },
      { part: 'divider-1', phase: 'shelves', joints: ['divider-1>shelf-1'], after: ['shelf-1'] },
      { part: 'shelf-2', phase: 'shelves', joints: ['shelf-2.left>panel-1', 'shelf-2.right>panel-2', 'shelf-2>divider-1'], after: ['panel-1', 'panel-2', 'divider-1'] },
    ])
  })

  it('gives a board nothing holds its place, and puts the shelf that lies on it after it', async () => {
    // The top drawer split: nothing holds the divider between the halves, and the shelf
    // over the stack lies on it.
    const top = await stock(balanced, true, splitDrawer('drawer-3'))
    const { steps, stuck } = buildOrder(top.nodes, top.joints)
    expect(stuck).toEqual([])
    expect(steps).toHaveLength(top.nodes.length)
    expect(steps.slice(7, 10)).toEqual([
      { part: 'kick-1', phase: 'shelves', joints: ['kick-1>floor', 'kick-1.left>panel-1', 'kick-1.right>panel-2'], after: ['panel-1', 'panel-2'] },
      { part: 'divider-1', phase: 'shelves', joints: [], after: [] },
      { part: 'shelf-1', phase: 'shelves', joints: ['shelf-1.left>panel-1', 'shelf-1.right>panel-2', 'shelf-1>divider-1'], after: ['panel-1', 'panel-2', 'divider-1'] },
    ])
    // The bottom drawer split: the divider touches no shelf, and still goes in by its height.
    const bottom = await stock(balanced, true, splitDrawer('drawer-1'))
    expect(parts(buildOrder(bottom.nodes, bottom.joints)).slice(7, 10)).toEqual(['kick-1', 'divider-1', 'shelf-1'])
  })

  it('takes a rail first, then a panel, then a shelf, a toe kick or a divider, and a rod last', () => {
    // Each board is higher, further right and later in the nodes than the one that goes
    // in after it, so only what kind of board it is can put them in this order.
    const nodes = [board('rail', 'rail', 300, 300), board('panel', 'panel', 200, 200), board('shelf', 'shelf', 100, 100), board('rod', 'rod', 0, 0)].toReversed()
    expect(buildOrder(nodes, []).steps).toEqual([
      { part: 'rail', phase: 'frame', joints: [], after: [] },
      { part: 'panel', phase: 'frame', joints: [], after: [] },
      { part: 'shelf', phase: 'shelves', joints: [], after: [] },
      { part: 'rod', phase: 'rods', joints: [], after: [] },
    ])
    for (const type of ['kick', 'divider']) {
      const others = [board('rail', 'rail', 300, 300), board('panel', 'panel', 200, 200), board(type, type, 100, 100), board('rod', 'rod', 0, 0)].toReversed()
      expect(buildOrder(others, []).steps.map((step) => [step.part, step.phase]), type).toEqual([['rail', 'frame'], ['panel', 'frame'], [type, 'shelves'], ['rod', 'rods']])
    }
  })

  it('does not choose between a shelf, a toe kick and a divider by what they are', () => {
    // The lowest goes first, whichever of the three it is.
    for (const [low, middle, high] of [['shelf', 'kick', 'divider'], ['divider', 'kick', 'shelf'], ['kick', 'divider', 'shelf']]) {
      const nodes = [board(high, high, 300), board(middle, middle, 200), board(low, low, 100)]
      expect(parts(buildOrder(nodes, [])), low).toEqual([low, middle, high])
    }
  })

  it('takes the lower of two boards of one kind, though the other is nearer the left wall and earlier in the nodes', () => {
    expect(parts(buildOrder([board('high', 'shelf', 200, 0), board('low', 'shelf', 100, 500)], []))).toEqual(['low', 'high'])
    expect(parts(buildOrder([board('high', 'rod', 200, 0), board('low', 'rod', 100, 500)], []))).toEqual(['low', 'high'])
    // Lower by one stored unit, 1/32 in, is lower.
    expect(parts(buildOrder([board('high', 'shelf', 101, 0), board('low', 'shelf', 100, 500)], []))).toEqual(['low', 'high'])
  })

  it('takes the one nearer the left wall of two boards at one height, though the other is earlier in the nodes', () => {
    expect(parts(buildOrder([board('right', 'shelf', 100, 500), board('left', 'shelf', 100, 0)], []))).toEqual(['left', 'right'])
    expect(parts(buildOrder([board('right', 'panel', 0, 500), board('left', 'panel', 0, 0)], []))).toEqual(['left', 'right'])
    expect(parts(buildOrder([board('right', 'shelf', 100, 501), board('left', 'shelf', 100, 500)], []))).toEqual(['left', 'right'])
  })

  it('takes the earlier in the nodes of two boards in one place', () => {
    const a = board('a', 'shelf', 100, 200)
    const b = board('b', 'shelf', 100, 200)
    const c = board('c', 'shelf', 100, 200)
    expect(parts(buildOrder([a, b, c], []))).toEqual(['a', 'b', 'c'])
    expect(parts(buildOrder([c, a, b], []))).toEqual(['c', 'a', 'b'])
    // Not by the number in the id either.
    expect(parts(buildOrder([board('rod-2', 'rod', 100, 200), board('rod-1', 'rod', 100, 200)], []))).toEqual(['rod-2', 'rod-1'])
  })

  it('puts a board after every board that holds it, wherever its place would be', () => {
    // A rail goes before a panel, but not before a panel that holds it: it goes in as
    // soon as the last of them stands, before the panels left.
    const panels = [board('panel-1', 'panel', 0, 0), board('panel-2', 'panel', 0, 500), board('panel-3', 'panel', 0, 900), board('panel-4', 'panel', 0, 1300)]
    const rail = board('rail', 'rail', 800, 24)
    expect(parts(buildOrder([rail, ...panels], [on('rail', 'panel-2')]))).toEqual(['panel-1', 'panel-2', 'rail', 'panel-3', 'panel-4'])
    expect(parts(buildOrder([rail, ...panels], [on('rail', 'panel-1'), on('rail', 'panel-3')]))).toEqual(['panel-1', 'panel-2', 'panel-3', 'rail', 'panel-4'])
    expect(parts(buildOrder([rail, ...panels], [on('rail', 'panel-3'), on('rail', 'panel-1')]))).toEqual(['panel-1', 'panel-2', 'panel-3', 'rail', 'panel-4'])
    // A chain from the top down: the lowest board waits for the one over it, which waits
    // for the highest.
    const chain = [board('low', 'shelf', 100), board('middle', 'shelf', 200), board('high', 'shelf', 300), board('other', 'shelf', 250)]
    expect(parts(buildOrder(chain, [on('low', 'middle'), on('middle', 'high')]))).toEqual(['other', 'high', 'middle', 'low'])
    // A rail with one end on a divider waits for the shelf and the divider, and is still
    // part of the frame.
    const nodes = [board('panel', 'panel'), board('rail', 'rail', 800, 24), board('shelf', 'shelf', 100, 24), board('divider', 'divider', 124, 300)]
    const joints = [grounded('panel'), on('rail', 'panel'), on('rail', 'divider'), on('shelf', 'panel'), on('divider', 'shelf')]
    const order = buildOrder(nodes, joints)
    expect(order.steps.map((step) => [step.part, step.phase])).toEqual([['panel', 'frame'], ['shelf', 'shelves'], ['divider', 'shelves'], ['rail', 'frame']])
    expect(order.stuck).toEqual([])
  })

  it('names each board that holds a board once in `after`, in the order of the nodes', () => {
    const nodes = [board('panel-1', 'panel', 0, 0), board('panel-2', 'panel', 0, 500), board('shelf', 'shelf', 300, 24)]
    // Two joints to one panel, and the joint to the second panel before them.
    const joints = [on('shelf', 'panel-2'), { ...on('shelf', 'panel-1'), id: 'shelf.left>panel-1' }, on('shelf', 'panel-1'), grounded('shelf')]
    expect(buildOrder(nodes, joints).steps[2]).toEqual({
      part: 'shelf',
      phase: 'shelves',
      joints: ['shelf>panel-2', 'shelf.left>panel-1', 'shelf>panel-1', 'shelf>floor'],
      after: ['panel-1', 'panel-2'],
    })
  })

  it('gives the same steps whatever the order of the joints, but for the order of the joints in a step', async () => {
    for (const [name, layout, drawers] of STOCK) {
      const { nodes, joints } = await stock(layout, drawers)
      const { steps } = buildOrder(nodes, joints)
      const turned = buildOrder(nodes, joints.toReversed())
      expect(turned, name).toEqual({ steps: steps.map((step) => ({ ...step, joints: step.joints.toReversed() })), stuck: [] })
    }
  })

  it('leaves boards that wait for each other in a ring with no step, and the boards that wait for them', () => {
    // `a` and `b` hold each other. `c` lies on `a` and on the panel, `d` stands on `c`,
    // and one end of the rod `hung` is on `b`. The other shelf and rod are on the panel only.
    const nodes = [
      board('d', 'divider', 400), board('panel', 'panel'), board('c', 'shelf', 300), board('rod', 'rod', 50), board('hung', 'rod', 250),
      board('b', 'divider', 200), board('a', 'shelf', 100), board('shelf', 'shelf', 500),
    ]
    const joints = [
      grounded('panel'), on('a', 'b'), on('b', 'a'), on('c', 'a'), on('c', 'panel'), on('d', 'c'), on('hung', 'b'), on('hung', 'panel'),
      on('rod', 'panel'), on('shelf', 'panel'),
    ]
    expect(buildOrder(nodes, joints)).toEqual({
      steps: [
        { part: 'panel', phase: 'frame', joints: ['panel>floor'], after: [] },
        { part: 'shelf', phase: 'shelves', joints: ['shelf>panel'], after: ['panel'] },
        { part: 'rod', phase: 'rods', joints: ['rod>panel'], after: ['panel'] },
      ],
      stuck: ['d', 'c', 'hung', 'b', 'a'],
    })
    // A ring of three, and a board that is said to hold itself.
    expect(buildOrder([board('a', 'shelf'), board('b', 'shelf'), board('c', 'shelf')], [on('a', 'b'), on('b', 'c'), on('c', 'a')])).toEqual({ steps: [], stuck: ['a', 'b', 'c'] })
    expect(buildOrder([board('a', 'shelf')], [on('a', 'a')])).toEqual({ steps: [], stuck: ['a'] })
    expect(buildOrder([board('a', 'shelf'), board('panel', 'panel')], [on('a', 'a'), grounded('panel')])).toEqual({
      steps: [{ part: 'panel', phase: 'frame', joints: ['panel>floor'], after: [] }],
      stuck: ['a'],
    })
  })

  it('does not wait for a board that is not among the nodes', () => {
    const nodes = [board('panel', 'panel'), board('shelf', 'shelf', 100)]
    const joints = [grounded('panel'), on('shelf', 'gone'), on('shelf', 'panel'), on('gone', 'panel'), on('gone', 'shelf')]
    expect(buildOrder(nodes, joints)).toEqual({
      steps: [
        { part: 'panel', phase: 'frame', joints: ['panel>floor'], after: [] },
        { part: 'shelf', phase: 'shelves', joints: ['shelf>gone', 'shelf>panel'], after: ['panel'] },
      ],
      stuck: [],
    })
  })

  it('gives no steps for no nodes', () => {
    expect(buildOrder([], [])).toEqual({ steps: [], stuck: [] })
    expect(buildOrder([], [grounded('a'), on('a', 'b')])).toEqual({ steps: [], stuck: [] })
  })

  it('gives steps and stuck, and for each step its part, phase, joints and after', async () => {
    const { nodes, joints } = await stock(hanging, false)
    const order = buildOrder(nodes, joints)
    expect(Object.keys(order)).toEqual(['steps', 'stuck'])
    for (const step of order.steps) expect(Object.keys(step), step.part).toEqual(['part', 'phase', 'joints', 'after'])
  })

  it('leaves what it was given unchanged, and gives a new answer each time', async () => {
    const graph = await stock(balanced, true, splitDrawer('drawer-2'))
    const before = JSON.stringify(graph)
    const first = buildOrder(graph.nodes, graph.joints)
    expect(JSON.stringify(graph)).toBe(before)
    // Changing one answer changes neither what was given nor the next answer.
    // Not even a list that is empty: the first panel comes after no board, and no joint
    // holds the divider between the halves.
    const copy = structuredClone(first)
    const divider = first.steps.find((step) => step.part === 'divider-1')
    expect([first.steps[0].after, divider.joints, first.stuck]).toEqual([[], [], []])
    first.steps[0].after.push('changed')
    divider.joints.push('changed')
    first.steps[2].joints.push('changed')
    first.steps[2].after.length = 0
    first.steps.reverse()
    first.stuck.push('changed')
    expect(JSON.stringify(graph)).toBe(before)
    expect(buildOrder(graph.nodes, graph.joints)).toEqual(copy)
  })
})