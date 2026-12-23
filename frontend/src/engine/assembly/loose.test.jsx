// The boards of the assembly graph that nothing holds.
import { describe, expect, it } from 'vitest'
import { looseBoards } from './loose.jsx'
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

// Nodes and joints made by hand: only what looseBoards reads.
const nodes = (...ids) => ids.map((id) => ({ id }))
const on = (part, to) => ({ part, to, ground: null })               // `part` is held by the board `to`
const grounded = (part, ground = 'floor') => ({ part, to: null, ground })

// One drawer of Balanced cut in two side by side, as the editor's split does it: a
// divider between the halves, as high as the drawer.
const splitDrawer = (id) => (parts) => parts.flatMap((part) => (part.id === id
  ? [{ ...part, x1: 1252 }, { ...part, id: 'drawer-9', x0: 1276 }, { id: 'divider-1', type: 'divider', x: 1252, y0: part.y0, h: part.h, z: 0, d: 424 }]
  : [part]))

describe('looseBoards', () => {
  it('finds no loose board in any stock layout', async () => {
    for (const [name, layout, drawers] of [['balanced', balanced, true], ['balanced', balanced, false], ['hanging', hanging, false], ['shelving', shelving, true], ['shelving', shelving, false]]) {
      const graph = await stock(layout, drawers)
      expect(looseBoards(graph.nodes, graph.joints), `${name}, drawers ${drawers ? 'on' : 'off'}`).toEqual([])
    }
  })

  it('names a board with no joint', () => {
    expect(looseBoards(nodes('a'), [])).toEqual(['a'])
    expect(looseBoards(nodes('a', 'b'), [grounded('b')])).toEqual(['a'])
  })

  it('holds a board by the floor or by any of the three walls', () => {
    for (const ground of ['floor', 'back_wall', 'left_wall', 'right_wall']) {
      expect(looseBoards(nodes('a'), [grounded('a', ground)]), ground).toEqual([])
    }
  })

  it('follows a chain of boards down to the floor', () => {
    const chain = [on('d', 'c'), on('c', 'b'), on('b', 'a')]
    expect(looseBoards(nodes('d', 'c', 'b', 'a'), [...chain, grounded('a')])).toEqual([])
    expect(looseBoards(nodes('d', 'c', 'b', 'a'), [grounded('a'), ...chain.toReversed()])).toEqual([])
    expect(looseBoards(nodes('d', 'c', 'b', 'a'), chain)).toEqual(['d', 'c', 'b', 'a'])
  })

  it('follows a long chain whatever the order of the joints and of the nodes', () => {
    const joints = [on('f', 'e'), on('e', 'd'), on('d', 'c'), on('b', 'a'), on('c', 'b'), grounded('a')]
    expect(looseBoards(nodes('c', 'e', 'b', 'd', 'a', 'f'), joints)).toEqual([])
  })

  it('needs only one joint that holds', () => {
    const joints = [grounded('panel'), on('shelf', 'divider'), on('shelf', 'panel')]
    expect(looseBoards(nodes('panel', 'divider', 'shelf'), joints)).toEqual(['divider'])
  })

  it('names a board that only loose boards hold', () => {
    // A shelf between two dividers in mid-air, and a divider standing on it. All have joints.
    const joints = [grounded('panel'), on('shelf', 'divider-1'), on('shelf', 'divider-2'), on('divider-3', 'shelf')]
    expect(looseBoards(nodes('panel', 'divider-1', 'divider-2', 'shelf', 'divider-3'), joints)).toEqual(['divider-1', 'divider-2', 'shelf', 'divider-3'])
  })

  it('names boards that hold only each other', () => {
    expect(looseBoards(nodes('a', 'b', 'panel'), [on('a', 'b'), on('b', 'a'), grounded('panel')])).toEqual(['a', 'b'])
    expect(looseBoards(nodes('a'), [on('a', 'a')])).toEqual(['a'])
    // Once the floor holds one of the two, both are held.
    expect(looseBoards(nodes('a', 'b'), [on('a', 'b'), on('b', 'a'), grounded('a')])).toEqual([])
  })

  it('does not hold a board by one that has no joint of its own', () => {
    expect(looseBoards(nodes('a'), [on('a', 'gone')])).toEqual(['a'])
  })

  it('gives the ids in the order of the nodes, whatever the order of the joints', async () => {
    const graph = await stock(balanced, true)
    const noFloor = graph.joints.filter((joint) => joint.ground !== 'floor')
    // Without the floor only the rails, on the back wall, and the top shelf lying on them are held.
    const loose = ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'shelf-1', 'shelf-2', 'shelf-3', 'shelf-4', 'kick-1', 'rod-1', 'rod-2', 'rod-3']
    expect(looseBoards(graph.nodes, noFloor)).toEqual(loose)
    expect(looseBoards(graph.nodes, noFloor.toReversed())).toEqual(loose)
    expect(looseBoards(graph.nodes.toReversed(), noFloor)).toEqual(loose.toReversed())
  })

  it('names the divider between the halves of a split drawer, wherever the drawer is in the stack', async () => {
    for (const id of ['drawer-1', 'drawer-2', 'drawer-3']) {
      const graph = await stock(balanced, true, splitDrawer(id))
      expect(graph.nodes.some((node) => node.id === 'divider-1'), id).toBe(true)
      expect(looseBoards(graph.nodes, graph.joints), id).toEqual(['divider-1'])
    }
  })

  it('still holds a shelf that lies on a loose divider, by its own ends', async () => {
    // The top drawer split: the shelf over the stack lies on the divider between the halves.
    const graph = await stock(balanced, true, splitDrawer('drawer-3'))
    expect(graph.joints.map((joint) => joint.id)).toContain('shelf-1>divider-1')
    expect(looseBoards(graph.nodes, graph.joints)).toEqual(['divider-1'])
  })

  it('holds a divider that stands on a held shelf', async () => {
    // Between the first two tower shelves of Balanced without drawers, standing on the first.
    const divider = { id: 'divider-1', type: 'divider', x: 1252, y0: 384, h: 360, z: 0, d: 448 }
    const graph = await stock(balanced, false, (parts) => [...parts, divider])
    expect(graph.joints.filter((joint) => joint.part === 'divider-1').map((joint) => joint.id)).toEqual(['divider-1>shelf-1'])
    expect(looseBoards(graph.nodes, graph.joints)).toEqual([])
  })

  it('names a divider that hangs under a shelf with nothing under it', async () => {
    // Under the second tower shelf of Balanced without drawers, stopping short of the first.
    const divider = { id: 'divider-1', type: 'divider', x: 1252, y0: 500, h: 244, z: 0, d: 448 }
    const graph = await stock(balanced, false, (parts) => [...parts, divider])
    expect(graph.joints.filter((joint) => joint.part === 'divider-1' || joint.to === 'divider-1').map((joint) => joint.id)).toEqual(['shelf-2>divider-1'])
    expect(looseBoards(graph.nodes, graph.joints)).toEqual(['divider-1'])
  })

  it('counts an end on a bare wall as held: held is not the same as steady', async () => {
    // A design saved before panels stood at the walls, and the same with its top shelf
    // lifted off the panels, so that only the two side walls hold it.
    const before = () => structuredClone(old.cases[0].parts)
    const lifted = () => before().map((part) => (part.id === 'shelf-5' ? { ...part, y: part.y + 96 } : part))
    for (const parts of [before, lifted]) {
      const graph = await stock(balanced, true, parts)
      expect(looseBoards(graph.nodes, graph.joints)).toEqual([])
    }
    expect(looseBoards(nodes('panel'), [grounded('panel')])).toEqual([])
  })

  it('gives no ids for no nodes', () => {
    expect(looseBoards([], [])).toEqual([])
    expect(looseBoards([], [grounded('a')])).toEqual([])
  })

  it('leaves what it was given unchanged', async () => {
    const graph = await stock(balanced, true, splitDrawer('drawer-2'))
    const before = JSON.stringify(graph)
    looseBoards(graph.nodes, graph.joints)
    expect(JSON.stringify(graph)).toBe(before)

    // Nodes and joints that cannot be changed give no error.
    const frozen = (list) => Object.freeze(list.map(Object.freeze))
    expect(looseBoards(frozen(nodes('a', 'b', 'c')), frozen([on('b', 'a'), grounded('a')]))).toEqual(['c'])
  })
})