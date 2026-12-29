// The nodes of the assembly graph: one for each board and rod of the cut list.
import { describe, expect, it } from 'vitest'
import { assemblyNodes } from './nodes.jsx'
import { box, boxesOverlap, boxesTouch } from '../geometry/boxes.js'
import { cutList } from '../materials/index.js'
import { wallMount } from '../mount/index.jsx'
import { balanced } from '../solve/balanced.jsx'
import { hanging } from '../solve/hanging.jsx'
import { shelving } from '../solve/shelving.jsx'

const s = { boardT: 24, rodR: 21 }   // 3/4 in and 21/32 in, the starting values in stored units

const size = (inches) => ({ value: inches * 32, source: 'measured' })
const zone = (w, h, d) => ({ width: size(w), height: size(h), depth: size(d) })

// A design, its cut list's rows, its rails and the nodes made from them. Every test that
// comes through here also checks that making the nodes changed nothing it was given.
async function graphOf(design) {
  const list = await cutList(design)
  expect(list.ready).toBe(true)
  const mount = await wallMount(design)
  const given = JSON.stringify([list.rows, design.parts, mount.rails])
  const nodes = assemblyNodes(list.rows, design.parts, mount.rails, s)
  expect(JSON.stringify([list.rows, design.parts, mount.rails]), 'what it was given').toBe(given)
  return { design, rows: list.rows, rails: mount.rails, nodes }
}

// A stock layout in a space 72 in wide, 96 in high and 24 in deep.
async function stock(layout, drawers, change = (parts) => parts) {
  const { parts, reason } = await layout(zone(72, 96, 24), { drawers })
  expect(reason).toBeNull()
  return graphOf({ zone: zone(72, 96, 24), parts: change(parts) })
}

// The top shelf of Balanced with drawers, shelf-5, cut in two over the middle of the tower.
const splitTop = (parts) => parts.flatMap((part) => (part.id === 'shelf-5'
  ? [{ ...part, x1: 1264 }, { ...part, id: 'shelf-6', x0: 1264 }]
  : [part]))

const byId = (nodes, id) => nodes.find((node) => node.id === id)

describe('assemblyNodes', () => {
  it('makes one node for each row of the cut list, in the same order and with the same names', async () => {
    const { rows, nodes } = await stock(balanced, true)
    expect(nodes.map(({ id, type, label, parts }) => ({ id, type, label, parts })))
      .toEqual(rows.map(({ id, type, label, parts }) => ({ id, type, label, parts })))
    expect(nodes.map((node) => node.id)).toEqual([
      'panel-1', 'panel-2', 'panel-3', 'panel-4',
      'shelf-1', 'shelf-2', 'shelf-3', 'shelf-4', 'shelf-5',
      'kick-1',
      'rail-1', 'rail-2', 'rail-3',
      'rod-1', 'rod-2', 'rod-3',
    ])
  })

  it('gives each node only an id, a type, a label, its parts and a box', async () => {
    const { nodes } = await stock(balanced, true)
    for (const node of nodes) expect(Object.keys(node), node.id).toEqual(['id', 'type', 'label', 'parts', 'box'])
  })

  it('gives a panel, a shelf, a toe kick and a rod the box of the stored part', async () => {
    const { design, nodes } = await stock(balanced, true)
    for (const id of ['panel-1', 'panel-3', 'shelf-1', 'shelf-5', 'kick-1', 'rod-1', 'rod-3']) {
      const part = design.parts.find((each) => each.id === id)
      expect(byId(nodes, id).box, id).toEqual(box(part, s))
    }
    expect(byId(nodes, 'panel-1').box).toEqual({ x0: 960, x1: 984, y0: 0, y1: 2664, z0: 0, z1: 448 })
    expect(byId(nodes, 'shelf-5').box).toEqual({ x0: 0, x1: 2304, y0: 2664, y1: 2688, z0: 0, z1: 448 })
    expect(byId(nodes, 'kick-1').box).toEqual({ x0: 984, x1: 1544, y0: 0, y1: 112, z0: 372, z1: 396 })
    expect(byId(nodes, 'rod-1').box).toEqual({ x0: 24, x1: 960, y0: 2555, y1: 2597, z0: 331, z1: 373 })
  })

  it('gives a rail a box flat against the back wall, under its shelf and between the faces it is fixed to', async () => {
    const { nodes } = await stock(balanced, true)
    expect(byId(nodes, 'rail-1')).toEqual({
      id: 'rail-1', type: 'rail', label: 'Rail 1', parts: [], box: { x0: 24, x1: 960, y0: 2552, y1: 2664, z0: 0, z1: 24 },
    })
    expect(byId(nodes, 'rail-2').box).toEqual({ x0: 984, x1: 1544, y0: 2552, y1: 2664, z0: 0, z1: 24 })
    expect(byId(nodes, 'rail-3').box).toEqual({ x0: 1568, x1: 2280, y0: 2552, y1: 2664, z0: 0, z1: 24 })
  })

  it('makes one node of a split shelf, with a box from its left end to its right end', async () => {
    const { nodes } = await stock(balanced, true, splitTop)
    expect(byId(nodes, 'shelf-5')).toEqual({
      id: 'shelf-5', type: 'shelf', label: 'Shelf 5', parts: ['shelf-5', 'shelf-6'], box: { x0: 0, x1: 2304, y0: 2664, y1: 2688, z0: 0, z1: 448 },
    })
    expect(byId(nodes, 'shelf-6')).toBeUndefined()
    expect(nodes).toHaveLength(16)
  })

  it('names a split shelf after the half stored first, and still runs its box left to right', async () => {
    // The right half moved in front of every other part.
    const rightFirst = (parts) => {
      const split = splitTop(parts)
      return [split.find((part) => part.id === 'shelf-6'), ...split.filter((part) => part.id !== 'shelf-6')]
    }
    const { nodes } = await stock(balanced, true, rightFirst)
    expect(byId(nodes, 'shelf-6')).toEqual({
      id: 'shelf-6', type: 'shelf', label: 'Shelf 6', parts: ['shelf-5', 'shelf-6'], box: { x0: 0, x1: 2304, y0: 2664, y1: 2688, z0: 0, z1: 448 },
    })
    expect(byId(nodes, 'shelf-5')).toBeUndefined()
  })

  it('keeps the halves of a split shelf left to right, whatever their ids', async () => {
    // The right half keeps the id shelf-5, and the left half is the new part.
    const leftNew = (parts) => parts.flatMap((part) => (part.id === 'shelf-5'
      ? [{ ...part, x0: 1264 }, { ...part, id: 'shelf-6', x1: 1264 }]
      : [part]))
    const { nodes } = await stock(balanced, true, leftNew)
    expect(byId(nodes, 'shelf-5')).toEqual({
      id: 'shelf-5', type: 'shelf', label: 'Shelf 5', parts: ['shelf-6', 'shelf-5'], box: { x0: 0, x1: 2304, y0: 2664, y1: 2688, z0: 0, z1: 448 },
    })
  })

  it('makes one node of a shelf cut in three', async () => {
    const inThree = (parts) => parts.flatMap((part) => (part.id === 'shelf-5'
      ? [{ ...part, x1: 768 }, { ...part, id: 'shelf-6', x0: 768, x1: 1264 }, { ...part, id: 'shelf-7', x0: 1264 }]
      : [part]))
    const { nodes } = await stock(balanced, true, inThree)
    expect(byId(nodes, 'shelf-5')).toEqual({
      id: 'shelf-5', type: 'shelf', label: 'Shelf 5', parts: ['shelf-5', 'shelf-6', 'shelf-7'], box: { x0: 0, x1: 2304, y0: 2664, y1: 2688, z0: 0, z1: 448 },
    })
  })

  it('makes a node of a divider, with the box of the stored part', async () => {
    // A divider on the lowest tower shelf of Balanced without drawers, up to the next shelf.
    const divider = { id: 'divider-1', type: 'divider', x: 1252, y0: 384, h: 360, z: 0, d: 448 }
    const { nodes } = await stock(balanced, false, (parts) => [...parts, divider])
    expect(byId(nodes, 'divider-1')).toEqual({
      id: 'divider-1', type: 'divider', label: 'Divider 1', parts: ['divider-1'], box: { x0: 1252, x1: 1276, y0: 384, y1: 744, z0: 0, z1: 448 },
    })
  })

  it('reads the width and the thickness of a rail from the rail, and finds each rail by its id', async () => {
    const { design, rows, rails, nodes } = await stock(balanced, true)
    const other = rails.map((rail) => ({ ...rail, width: 160, thickness: 16 }))
    expect(byId(assemblyNodes(rows, design.parts, other, s), 'rail-1').box).toEqual({ x0: 24, x1: 960, y0: 2504, y1: 2664, z0: 0, z1: 16 })
    expect(assemblyNodes(rows, design.parts, rails.toReversed(), s)).toEqual(nodes)
  })

  it('makes no node of a drawer', async () => {
    const { design, nodes } = await stock(balanced, true)
    expect(design.parts.filter((part) => part.type === 'drawer')).toHaveLength(3)
    expect(nodes.filter((node) => node.type === 'drawer')).toEqual([])
    expect(nodes.flatMap((node) => node.parts).filter((id) => id.startsWith('drawer-'))).toEqual([])
  })

  it('reads the board thickness and the rod radius from the settings it is given', async () => {
    const { design, rows, rails } = await stock(balanced, true)
    const thin = assemblyNodes(rows, design.parts, rails, { boardT: 16, rodR: 10 })
    expect(byId(thin, 'panel-1').box).toMatchObject({ x0: 960, x1: 976 })
    expect(byId(thin, 'shelf-5').box).toMatchObject({ y0: 2672, y1: 2688 })
    expect(byId(thin, 'rod-1').box).toMatchObject({ y0: 2566, y1: 2586, z0: 342, z1: 362 })
  })

  it('gives no nodes for no rows', () => {
    expect(assemblyNodes([], [], [], s)).toEqual([])
  })

  it('leaves what it was given unchanged, and gives nothing of it back', async () => {
    const { design, rows, rails } = await stock(balanced, true, splitTop)
    const before = JSON.stringify([rows, design.parts, rails])
    const nodes = assemblyNodes(rows, design.parts, rails, s)
    expect(JSON.stringify([rows, design.parts, rails])).toBe(before)

    const fresh = JSON.stringify(nodes)
    for (const node of nodes) {
      node.parts.push('changed')
      node.box.x0 = -1
    }
    expect(JSON.stringify([rows, design.parts, rails])).toBe(before)
    expect(JSON.stringify(assemblyNodes(rows, design.parts, rails, s))).toBe(fresh)
  })
})

// What the next lessons build on. In each stock layout at this size every board has room
// of its own, and in Balanced the boards that are joined touch.
describe('assemblyNodes, in the stock layouts', () => {
  const LAYOUTS = { balanced, hanging, shelving }

  for (const [name, layout] of Object.entries(LAYOUTS)) {
    for (const drawers of [true, false]) {
      it(`${name}, drawers ${drawers ? 'on' : 'off'}: every box has a size, and no two share any space`, async () => {
        const { nodes } = await stock(layout, drawers)
        expect(nodes.length).toBeGreaterThan(0)
        for (const { id, box: b } of nodes) {
          expect(b.x1 - b.x0, id).toBeGreaterThan(0)
          expect(b.y1 - b.y0, id).toBeGreaterThan(0)
          expect(b.z1 - b.z0, id).toBeGreaterThan(0)
        }
        for (const a of nodes) {
          for (const b of nodes) {
            if (a !== b) expect(boxesOverlap(a.box, b.box), `${a.id} and ${b.id}`).toBe(false)
          }
        }
      })
    }
  }

  it('Balanced: the top shelf lies on every panel and on every rail', async () => {
    const { nodes } = await stock(balanced, true)
    const top = byId(nodes, 'shelf-5').box
    for (const id of ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'rail-1', 'rail-2', 'rail-3']) {
      expect(boxesTouch(byId(nodes, id).box, top), id).toEqual({ axis: 'y', side: 'above' })
    }
  })

  it('Balanced: each end of a rail, a rod, a tower shelf and the toe kick is on the face of a panel', async () => {
    const { nodes } = await stock(balanced, true)
    const ENDS = [
      ['rail-1', 'panel-3', 'panel-1'], ['rail-2', 'panel-1', 'panel-2'], ['rail-3', 'panel-2', 'panel-4'],
      ['rod-1', 'panel-3', 'panel-1'], ['rod-2', 'panel-3', 'panel-1'], ['rod-3', 'panel-2', 'panel-4'],
      ['shelf-1', 'panel-1', 'panel-2'], ['kick-1', 'panel-1', 'panel-2'],
    ]
    for (const [id, left, right] of ENDS) {
      expect(boxesTouch(byId(nodes, id).box, byId(nodes, left).box), `${id} left`).toEqual({ axis: 'x', side: 'left' })
      expect(boxesTouch(byId(nodes, id).box, byId(nodes, right).box), `${id} right`).toEqual({ axis: 'x', side: 'right' })
    }
  })
})