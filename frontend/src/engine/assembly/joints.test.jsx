// The joints of the assembly graph: which board is held by which.
import { describe, expect, it } from 'vitest'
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

// The nodes of a stock layout in a space 72 in wide, 96 in high and 24 in deep.
async function stock(layout, drawers, change = (parts) => parts) {
  const { parts, reason } = await layout(zone(72, 96, 24), { drawers })
  expect(reason).toBeNull()
  const design = { zone: zone(72, 96, 24), parts: change(parts) }
  const list = await cutList(design)
  expect(list.ready).toBe(true)
  const mount = await wallMount(design)
  return assemblyNodes(list.rows, design.parts, mount.rails, s)
}

// A node made by hand, from its type and the six edges of its box. Its id is its type
// unless one is given.
const node = (type, x0, x1, y0, y1, z0, z1, id = type) => ({ id, type, label: id, parts: [id], box: { x0, x1, y0, y1, z0, z1 } })

// A panel 24 units thick and 1000 high, standing on the floor.
const panel = node('panel', 100, 124, 0, 1000, 0, 448)
const ids = (joints) => joints.map((each) => each.id)

describe('boardJoints', () => {
  it('finds every joint of the Balanced layout, in the order of the nodes', async () => {
    expect(ids(boardJoints(await stock(balanced, true)))).toEqual([
      'shelf-1.left>panel-1', 'shelf-1.right>panel-2',
      'shelf-2.left>panel-1', 'shelf-2.right>panel-2',
      'shelf-3.left>panel-1', 'shelf-3.right>panel-2',
      'shelf-4.left>panel-1', 'shelf-4.right>panel-2',
      'shelf-5>panel-1', 'shelf-5>panel-2', 'shelf-5>panel-3', 'shelf-5>panel-4',
      'shelf-5>rail-1', 'shelf-5>rail-2', 'shelf-5>rail-3',
      'kick-1.left>panel-1', 'kick-1.right>panel-2',
      'rail-1.right>panel-1', 'rail-1.left>panel-3',
      'rail-2.left>panel-1', 'rail-2.right>panel-2',
      'rail-3.left>panel-2', 'rail-3.right>panel-4',
      'rod-1.right>panel-1', 'rod-1.left>panel-3',
      'rod-2.right>panel-1', 'rod-2.left>panel-3',
      'rod-3.left>panel-2', 'rod-3.right>panel-4',
    ])
  })

  it('says what is held, what holds it, how, and at which end', async () => {
    const joints = boardJoints(await stock(balanced, true))
    expect(joints.find((each) => each.id === 'shelf-1.left>panel-1')).toEqual({
      id: 'shelf-1.left>panel-1', kind: 'end_on_face', part: 'shelf-1', to: 'panel-1', ground: null, end: 'left', method: null, fasteners: [], tools: [],
    })
    expect(joints.find((each) => each.id === 'rod-1.right>panel-1')).toEqual({
      id: 'rod-1.right>panel-1', kind: 'end_on_face', part: 'rod-1', to: 'panel-1', ground: null, end: 'right', method: null, fasteners: [], tools: [],
    })
    expect(joints.find((each) => each.id === 'shelf-5>rail-2')).toEqual({
      id: 'shelf-5>rail-2', kind: 'on_top', part: 'shelf-5', to: 'rail-2', ground: null, end: null, method: null, fasteners: [], tools: [],
    })
  })

  it('finds a divider standing on a shelf, and the shelf that lies on the divider', async () => {
    // A divider on the lowest tower shelf of Balanced without drawers, up to the next shelf.
    const divider = { id: 'divider-1', type: 'divider', x: 1252, y0: 384, h: 360, z: 0, d: 448 }
    const joints = boardJoints(await stock(balanced, false, (parts) => [...parts, divider]))
    expect(joints.filter((each) => each.part === 'divider-1' || each.to === 'divider-1')).toEqual([
      { id: 'shelf-2>divider-1', kind: 'on_top', part: 'shelf-2', to: 'divider-1', ground: null, end: null, method: null, fasteners: [], tools: [] },
      { id: 'divider-1>shelf-1', kind: 'stands_on', part: 'divider-1', to: 'shelf-1', ground: null, end: null, method: null, fasteners: [], tools: [] },
    ])
    expect(joints).toHaveLength(33)
  })

  it('joins the end of a shelf, a rod, a rail and a toe kick to the face of a panel or a divider', () => {
    for (const standing of ['panel', 'divider']) {
      const board = node(standing, 100, 124, 0, 1000, 0, 448)
      for (const lying of ['shelf', 'rod', 'rail', 'kick']) {
        const right = node(lying, 124, 600, 500, 524, 0, 24)   // its left end is on the board's right face
        const left = node(lying, 0, 100, 500, 524, 0, 24)      // its right end is on the board's left face
        expect(boardJoints([board, right]), `${lying} right of a ${standing}`).toEqual([
          { id: `${lying}.left>${standing}`, kind: 'end_on_face', part: lying, to: standing, ground: null, end: 'left', method: null, fasteners: [], tools: [] },
        ])
        expect(boardJoints([board, left]), `${lying} left of a ${standing}`).toEqual([
          { id: `${lying}.right>${standing}`, kind: 'end_on_face', part: lying, to: standing, ground: null, end: 'right', method: null, fasteners: [], tools: [] },
        ])
      }
    }
  })

  it('joins a shelf to the panel, the divider or the rail it lies on, with the shelf as the one held', () => {
    for (const under of ['panel', 'divider', 'rail']) {
      const board = node(under, 100, 124, 0, 1000, 0, 448)
      const over = node('shelf', 0, 600, 1000, 1024, 0, 448)   // runs on past both faces
      const atEnd = node('shelf', 100, 600, 1000, 1024, 0, 448)   // its end rests on the top
      for (const shelf of [over, atEnd]) {
        expect(boardJoints([board, shelf]), under).toEqual([
          { id: `shelf>${under}`, kind: 'on_top', part: 'shelf', to: under, ground: null, end: null, method: null, fasteners: [], tools: [] },
        ])
      }
    }
  })

  it('joins an end that only partly meets the face it is on', () => {
    const deeper = node('shelf', 124, 600, 500, 524, 0, 600)   // deeper than the panel
    const higher = node('rail', 124, 600, 950, 1062, 0, 24)    // its top edge is above the panel's
    expect(ids(boardJoints([panel, deeper]))).toEqual(['shelf.left>panel'])
    expect(ids(boardJoints([panel, higher]))).toEqual(['rail.left>panel'])
  })

  it('joins a shelf to a top it only partly covers, and a divider to a shelf it overhangs', () => {
    const shallow = node('shelf', 0, 600, 1000, 1024, 0, 300)     // the panel is deeper than the shelf
    const halfway = node('shelf', 112, 600, 1000, 1024, 0, 448)   // its end is halfway across the top
    const forward = node('shelf', 0, 600, 1000, 1024, 8, 448)     // it starts in front of the back wall
    for (const shelf of [shallow, halfway, forward]) expect(ids(boardJoints([panel, shelf]))).toEqual(['shelf>panel'])
    expect(ids(boardJoints([node('rail', 124, 600, 888, 1000, 0, 24), forward]))).toEqual(['shelf>rail'])

    const under = node('shelf', 124, 600, 500, 524, 0, 300)
    const divider = node('divider', 300, 324, 524, 800, 0, 448)   // deeper than the shelf
    expect(ids(boardJoints([under, divider]))).toEqual(['divider>shelf'])
  })

  it('joins nothing else that lies on a top: not a rod, a rail, a toe kick or a panel', () => {
    for (const type of ['rod', 'rail', 'kick', 'panel']) {
      expect(boardJoints([panel, node(type, 0, 600, 1000, 1024, 0, 448)]), type).toEqual([])
    }
  })

  it('does not join boards that touch in any other way', () => {
    const shelf = node('shelf', 124, 600, 500, 524, 0, 448)
    const NOT_JOINED = {
      'a rod against the underside of a shelf': [shelf, node('rod', 124, 600, 458, 500, 331, 373)],
      'a rod lying on a shelf': [shelf, node('rod', 124, 600, 524, 566, 331, 373)],
      'a rod on a rod': [node('rod', 124, 600, 500, 542, 331, 373, 'rod-1'), node('rod', 124, 600, 542, 584, 331, 373, 'rod-2')],
      'a rod in front of a rail': [node('rail', 124, 600, 400, 512, 0, 24), node('rod', 124, 600, 450, 492, 24, 66)],
      'a shelf in front of a rail': [node('rail', 124, 600, 400, 512, 0, 24), node('shelf', 124, 600, 450, 474, 24, 448)],
      'a shelf on a shelf': [shelf, node('shelf', 124, 600, 524, 548, 0, 448, 'shelf-2')],
      'a shelf on a toe kick': [node('kick', 124, 600, 0, 112, 372, 396), node('shelf', 124, 600, 112, 136, 0, 448)],
      'two shelves end to end': [shelf, node('shelf', 600, 900, 500, 524, 0, 300, 'shelf-2')],
      'two rods end to end': [node('rod', 124, 600, 500, 542, 331, 373, 'rod-1'), node('rod', 600, 900, 500, 542, 331, 373, 'rod-2')],
      'two rails end to end': [node('rail', 124, 600, 400, 512, 0, 24, 'rail-1'), node('rail', 600, 900, 400, 512, 0, 24, 'rail-2')],
      'two toe kicks end to end': [node('kick', 124, 600, 0, 112, 372, 396, 'kick-1'), node('kick', 600, 900, 0, 112, 372, 396, 'kick-2')],
      'a rail under a rail': [node('rail', 124, 600, 400, 512, 0, 24, 'rail-1'), node('rail', 124, 600, 288, 400, 0, 24, 'rail-2')],
      'a toe kick in front of a divider': [node('divider', 300, 324, 0, 451, 0, 372), node('kick', 124, 600, 0, 112, 372, 396)],
      'a toe kick that ends in front of a panel': [panel, node('kick', 124, 600, 0, 112, 480, 504)],
      'a shelf whose end meets only the top edge of a panel': [panel, node('shelf', 124, 600, 1000, 1024, 0, 448)],
      'a divider on the top edge of a toe kick': [node('kick', 124, 600, 0, 112, 372, 396), node('divider', 300, 324, 112, 451, 0, 424)],
      'a divider on a divider': [node('divider', 300, 324, 112, 450, 0, 424, 'divider-1'), node('divider', 300, 324, 450, 788, 0, 424, 'divider-2')],
      'a divider on a rail': [node('rail', 124, 600, 400, 512, 0, 24), node('divider', 300, 324, 512, 800, 0, 448)],
      'a divider on a rod': [node('rod', 124, 600, 500, 542, 331, 373), node('divider', 300, 324, 542, 800, 0, 448)],
      'a divider that meets only the back edge of a shelf': [node('shelf', 124, 600, 500, 524, 96, 448), node('divider', 300, 324, 524, 800, 0, 96)],
      'a divider on a panel': [panel, node('divider', 100, 124, 1000, 1200, 0, 448)],
      'a divider beside a panel': [panel, node('divider', 124, 148, 0, 1000, 0, 448)],
      'two panels face to face': [panel, node('panel', 124, 148, 0, 1000, 0, 448, 'panel-2')],
      'a panel standing on a shelf': [node('panel', 100, 124, 524, 1000, 0, 448), node('shelf', 0, 600, 500, 524, 0, 448)],
    }
    for (const [name, nodes] of Object.entries(NOT_JOINED)) {
      expect(boardJoints(nodes), name).toEqual([])
      expect(boardJoints(nodes.toReversed()), `${name}, the other way round`).toEqual([])
    }
  })

  it('does not join a board to a rail it runs through, and the rail keeps its other joints', () => {
    const rail = node('rail', 124, 600, 888, 1000, 0, 24)
    const through = node('shelf', 124, 600, 900, 924, 0, 448, 'shelf-in-the-way')
    const top = node('shelf', 0, 700, 1000, 1024, 0, 448, 'shelf-on-top')
    expect(ids(boardJoints([panel, rail, through, top]))).toEqual([
      'rail.left>panel', 'shelf-in-the-way.left>panel', 'shelf-on-top>panel', 'shelf-on-top>rail',
    ])
  })

  it('gives the joints in the order of the nodes it was given: by the board held, then by the board that holds it', async () => {
    const nodes = await stock(balanced, true)
    const there = ids(boardJoints(nodes))
    const back = ids(boardJoints(nodes.toReversed()))
    expect(back.toSorted()).toEqual(there.toSorted())
    expect(back.slice(0, 4)).toEqual(['rod-3.right>panel-4', 'rod-3.left>panel-2', 'rod-2.left>panel-3', 'rod-2.right>panel-1'])
    expect(back.at(-1)).toBe('shelf-1.left>panel-1')
  })

  it('reads what a board is from its type, not from its id', () => {
    // A stored shelf may be named like a rail.
    const named = node('shelf', 0, 700, 1000, 1024, 0, 448, 'rail-1')
    expect(ids(boardJoints([panel, named]))).toEqual(['rail-1>panel'])
    expect(boardJoints([named, node('shelf', 0, 700, 1024, 1048, 0, 448)])).toEqual([])
  })

  it('gives no joints for no nodes, or for one', () => {
    expect(boardJoints([])).toEqual([])
    expect(boardJoints([panel])).toEqual([])
  })

  it('leaves the nodes unchanged, and makes every joint anew', async () => {
    const nodes = await stock(balanced, true)
    const before = JSON.stringify(nodes)
    const joints = boardJoints(nodes)
    expect(JSON.stringify(nodes)).toBe(before)

    const fresh = JSON.stringify(joints)
    joints[0].fasteners.push('changed')
    expect(joints[0].tools).toEqual([])
    joints[0].tools.push('changed')
    expect(joints[1]).toMatchObject({ fasteners: [], tools: [] })
    expect(JSON.stringify(boardJoints(nodes))).toBe(fresh)
    expect(JSON.stringify(nodes)).toBe(before)
  })
})

// What the next lessons build on, in every stock layout at this size.
describe('boardJoints, in the stock layouts', () => {
  const LAYOUTS = [
    ['balanced', balanced, true, { end_on_face: 22, on_top: 7 }],
    ['balanced', balanced, false, { end_on_face: 24, on_top: 7 }],
    ['hanging', hanging, false, { end_on_face: 10, on_top: 5 }],
    ['shelving', shelving, true, { end_on_face: 30, on_top: 7 }],
    ['shelving', shelving, false, { end_on_face: 32, on_top: 7 }],
  ]

  for (const [name, layout, drawers, counts] of LAYOUTS) {
    describe(`${name}, drawers ${drawers ? 'on' : 'off'}`, () => {
      it('has this many joints of each kind', async () => {
        const joints = boardJoints(await stock(layout, drawers))
        const found = {}
        for (const each of joints) found[each.kind] = (found[each.kind] ?? 0) + 1
        expect(found).toEqual(counts)
      })

      it('holds each end of every rod, rail and toe kick on a face, and every shelf by something', async () => {
        const nodes = await stock(layout, drawers)
        const joints = boardJoints(nodes)
        for (const each of nodes) {
          const held = joints.filter((joint) => joint.part === each.id)
          if (['rod', 'rail', 'kick'].includes(each.type)) {
            expect(held.map((joint) => `${joint.kind} ${joint.end}`).toSorted(), each.id).toEqual(['end_on_face left', 'end_on_face right'])
          }
          if (each.type === 'shelf') expect(held.length, each.id).toBeGreaterThanOrEqual(2)
          if (each.type === 'panel') expect(held, each.id).toEqual([])
        }
      })

      it('gives every joint its own id, joins no board to itself and no two boards both ways', async () => {
        const joints = boardJoints(await stock(layout, drawers))
        expect(new Set(ids(joints)).size).toBe(joints.length)
        for (const each of joints) {
          expect(each.part, each.id).not.toBe(each.to)
          expect(joints.some((other) => other.part === each.to && other.to === each.part), each.id).toBe(false)
        }
      })
    })
  }
})

// The Balanced layout as it was before panels stood at the side walls: the top shelf and
// three rods end on bare walls.
const oldParts = () => structuredClone(old.cases[0].parts)

// A wall-to-wall space 1000 wide for the nodes made by hand.
const W = 1000

describe('groundJoints', () => {
  it('finds the joints of the Balanced layout to the floor and the back wall, in the order of the nodes', async () => {
    expect(groundJoints(await stock(balanced, true), 2304)).toEqual([
      { id: 'panel-1>floor', kind: 'on_floor', part: 'panel-1', to: null, ground: 'floor', end: null, method: null, fasteners: [], tools: [] },
      { id: 'panel-2>floor', kind: 'on_floor', part: 'panel-2', to: null, ground: 'floor', end: null, method: null, fasteners: [], tools: [] },
      { id: 'panel-3>floor', kind: 'on_floor', part: 'panel-3', to: null, ground: 'floor', end: null, method: null, fasteners: [], tools: [] },
      { id: 'panel-4>floor', kind: 'on_floor', part: 'panel-4', to: null, ground: 'floor', end: null, method: null, fasteners: [], tools: [] },
      { id: 'kick-1>floor', kind: 'on_floor', part: 'kick-1', to: null, ground: 'floor', end: null, method: null, fasteners: [], tools: [] },
      { id: 'rail-1>back_wall', kind: 'at_back_wall', part: 'rail-1', to: null, ground: 'back_wall', end: null, method: null, fasteners: [], tools: [] },
      { id: 'rail-2>back_wall', kind: 'at_back_wall', part: 'rail-2', to: null, ground: 'back_wall', end: null, method: null, fasteners: [], tools: [] },
      { id: 'rail-3>back_wall', kind: 'at_back_wall', part: 'rail-3', to: null, ground: 'back_wall', end: null, method: null, fasteners: [], tools: [] },
    ])
  })

  it('finds the ends that only a wall holds, in a design saved before panels stood at the walls', async () => {
    const joints = groundJoints(await stock(balanced, true, oldParts), 2304)
    expect(ids(joints)).toEqual([
      'panel-1>floor', 'panel-2>floor',
      'shelf-5.left>left_wall', 'shelf-5.right>right_wall',
      'kick-1>floor',
      'rail-1>back_wall', 'rail-2>back_wall', 'rail-3>back_wall',
      'rod-1.left>left_wall', 'rod-2.left>left_wall', 'rod-3.right>right_wall',
    ])
    expect(joints.find((each) => each.id === 'shelf-5.right>right_wall')).toEqual({
      id: 'shelf-5.right>right_wall', kind: 'end_at_wall', part: 'shelf-5', to: null, ground: 'right_wall', end: 'right', method: null, fasteners: [], tools: [],
    })
    expect(joints.find((each) => each.id === 'rod-1.left>left_wall')).toEqual({
      id: 'rod-1.left>left_wall', kind: 'end_at_wall', part: 'rod-1', to: null, ground: 'left_wall', end: 'left', method: null, fasteners: [], tools: [],
    })
  })

  it('names the same ends as the cut list does', async () => {
    const design = { zone: zone(72, 96, 24), parts: oldParts() }
    const list = await cutList(design)
    const walls = list.leftOut.find((entry) => entry.what === 'walls')
    const atWall = groundJoints(await stock(balanced, true, oldParts), 2304).filter((each) => each.kind === 'end_at_wall')
    expect(atWall.map(({ part, end }) => ({ row: part, end }))).toEqual(walls.ends)
    expect(atWall).toHaveLength(5)
  })

  it('stands a panel, a divider and a toe kick on the floor, and nothing else', () => {
    for (const type of ['panel', 'divider', 'kick']) {
      expect(ids(groundJoints([node(type, 100, 124, 0, 500, 0, 448)], W)), type).toEqual([`${type}>floor`])
      expect(groundJoints([node(type, 100, 124, 1, 500, 0, 448)], W), `${type} off the floor`).toEqual([])
    }
    for (const type of ['shelf', 'rod']) {
      expect(groundJoints([node(type, 100, 600, 0, 24, 0, 448)], W), type).toEqual([])
    }
    expect(ids(groundJoints([node('rail', 100, 600, 0, 112, 0, 24)], W))).toEqual(['rail>back_wall'])
  })

  it('joins every rail to the back wall, and no other board that stands against it', () => {
    expect(ids(groundJoints([node('rail', 100, 600, 400, 512, 0, 24)], W))).toEqual(['rail>back_wall'])
    for (const type of ['shelf', 'rod']) {
      expect(groundJoints([node(type, 100, 600, 400, 424, 0, 448)], W), type).toEqual([])
    }
    for (const type of ['panel', 'divider', 'kick']) {
      expect(ids(groundJoints([node(type, 100, 124, 0, 500, 0, 448)], W)), type).toEqual([`${type}>floor`])
    }
  })

  it('joins the end of a shelf or a rod at a side wall to that wall', () => {
    for (const type of ['shelf', 'rod']) {
      expect(ids(groundJoints([node(type, 0, 600, 400, 424, 0, 448)], W)), type).toEqual([`${type}.left>left_wall`])
      expect(ids(groundJoints([node(type, 400, W, 400, 424, 0, 448)], W)), type).toEqual([`${type}.right>right_wall`])
      expect(ids(groundJoints([node(type, 0, W, 400, 424, 0, 448)], W)), type).toEqual([`${type}.left>left_wall`, `${type}.right>right_wall`])
      expect(groundJoints([node(type, 1, W - 1, 400, 424, 0, 448)], W), `${type} 1/32 in short of each wall`).toEqual([])
    }
    // A split shelf is named after the half stored first, which need not be its left one.
    const split = { ...node('shelf', 0, 600, 400, 424, 0, 448), parts: ['shelf-b', 'shelf'] }
    expect(groundJoints([split], W)).toMatchObject([{ id: 'shelf.left>left_wall', part: 'shelf' }])
  })

  it('reads where the right wall is from the width it is given', () => {
    const shelf = node('shelf', 400, 800, 400, 424, 0, 448)
    expect(ids(groundJoints([shelf], 800))).toEqual(['shelf.right>right_wall'])
    expect(groundJoints([shelf], 801)).toEqual([])
    expect(groundJoints([shelf], 799)).toEqual([])
    expect(groundJoints([shelf], W)).toEqual([])
    expect(groundJoints([node('shelf', 400, 2304, 400, 424, 0, 448)], 3000)).toEqual([])
  })

  it('does not join the end of a shelf to the wall when it lies on a panel or a divider standing there', () => {
    const shelf = node('shelf', 0, W, 500, 524, 0, 448)
    for (const type of ['panel', 'divider']) {
      const left = node(type, 0, 24, 0, 500, 0, 448, 'left')
      const right = node(type, W - 24, W, 0, 500, 0, 448, 'right')
      expect(ids(groundJoints([left, right, shelf], W)), type).toEqual(['left>floor', 'right>floor'])
      expect(ids(groundJoints([left, shelf], W)), type).toEqual(['left>floor', 'shelf.right>right_wall'])
      expect(ids(groundJoints([shelf, right], W)), type).toEqual(['shelf.left>left_wall', 'right>floor'])
    }
    // Not only a board that stands on the floor against the back wall.
    expect(ids(groundJoints([node('divider', 0, 24, 200, 500, 0, 448), shelf], W))).toEqual(['shelf.right>right_wall'])
    expect(ids(groundJoints([node('panel', 0, 24, 0, 500, 8, 448), shelf], W))).toEqual(['panel>floor', 'shelf.right>right_wall'])
  })

  it('still joins the end to the wall when the board there does not hold it', () => {
    const shelf = node('shelf', 0, W, 500, 524, 0, 448)
    const NOT_HELD = {
      'a panel 1/32 in too short': node('panel', 0, 24, 0, 499, 0, 448),
      'a panel that stands 1/32 in off the wall': node('panel', 1, 25, 0, 500, 0, 448),
      'a panel in front of the shelf': node('panel', 0, 24, 0, 500, 448, 600),
      'a rail under the shelf, from the wall': node('rail', 0, 600, 388, 500, 0, 24),
      'a toe kick': node('kick', 0, 600, 0, 500, 372, 396),
      'a shelf under the shelf': node('shelf', 0, 600, 476, 500, 0, 448, 'lower'),
      'a divider standing on the shelf, at the wall': node('divider', 0, 24, 524, 800, 0, 448),
    }
    for (const [name, board] of Object.entries(NOT_HELD)) {
      expect(ids(groundJoints([board, shelf], W)).filter((id) => id.startsWith('shelf.')), name).toEqual(['shelf.left>left_wall', 'shelf.right>right_wall'])
    }
  })

  it('joins the end of a rod at a wall to the wall even when the rod lies on the top of a panel there', () => {
    const rod = node('rod', 0, W, 500, 542, 331, 373)
    expect(ids(groundJoints([node('panel', 0, 24, 0, 500, 0, 448), rod], W))).toEqual(['panel>floor', 'rod.left>left_wall', 'rod.right>right_wall'])
  })

  it('does not join the end of a rail or of a toe kick at a side wall to the wall', () => {
    expect(ids(groundJoints([node('rail', 0, W, 400, 512, 0, 24)], W))).toEqual(['rail>back_wall'])
    expect(ids(groundJoints([node('kick', 0, W, 0, 112, 372, 396)], W))).toEqual(['kick>floor'])
  })

  it('follows the order of the nodes it was given', async () => {
    const nodes = await stock(balanced, true, oldParts)
    const there = ids(groundJoints(nodes, 2304))
    const back = ids(groundJoints(nodes.toReversed(), 2304))
    expect(back.toSorted()).toEqual(there.toSorted())
    expect(back.slice(0, 3)).toEqual(['rod-3.right>right_wall', 'rod-2.left>left_wall', 'rod-1.left>left_wall'])
    // For one board the left end still comes before the right.
    expect(back.filter((id) => id.startsWith('shelf-5'))).toEqual(['shelf-5.left>left_wall', 'shelf-5.right>right_wall'])
  })

  it('reads what a board is from its type, not from its id', () => {
    // A stored shelf may be named like a rail.
    const named = node('shelf', 0, 600, 500, 524, 0, 448, 'rail-1')
    expect(ids(groundJoints([named], W))).toEqual(['rail-1.left>left_wall'])
    expect(ids(groundJoints([node('panel', 0, 24, 0, 500, 0, 448), named], W))).toEqual(['panel>floor'])
  })

  it('gives no joints for no nodes', () => {
    expect(groundJoints([], W)).toEqual([])
  })

  it('leaves the nodes unchanged, and makes every joint anew', async () => {
    const nodes = await stock(balanced, true, oldParts)
    const before = JSON.stringify(nodes)
    const joints = groundJoints(nodes, 2304)
    expect(JSON.stringify(nodes)).toBe(before)

    const fresh = JSON.stringify(joints)
    joints[0].fasteners.push('changed')
    expect(joints[0].tools).toEqual([])
    joints[0].tools.push('changed')
    expect(joints[1]).toMatchObject({ fasteners: [], tools: [] })
    expect(JSON.stringify(groundJoints(nodes, 2304))).toBe(fresh)
    expect(JSON.stringify(nodes)).toBe(before)

    const lists = groundJoints(nodes, 2304).flatMap((each) => [each.fasteners, each.tools])
    expect(new Set(lists).size).toBe(lists.length)
  })
})

// What the next lessons build on, in every stock layout at this size.
describe('groundJoints, in the stock layouts', () => {
  const LAYOUTS = [
    ['balanced', balanced, true, { on_floor: 5, at_back_wall: 3 }, 37],
    ['balanced', balanced, false, { on_floor: 4, at_back_wall: 3 }, 38],
    ['hanging', hanging, false, { on_floor: 3, at_back_wall: 2 }, 20],
    ['shelving', shelving, true, { on_floor: 5, at_back_wall: 3 }, 45],
    ['shelving', shelving, false, { on_floor: 4, at_back_wall: 3 }, 46],
  ]

  for (const [name, layout, drawers, counts, all] of LAYOUTS) {
    describe(`${name}, drawers ${drawers ? 'on' : 'off'}`, () => {
      it('has this many joints of each kind, and no end that only a wall holds', async () => {
        const joints = groundJoints(await stock(layout, drawers), 2304)
        const found = {}
        for (const each of joints) found[each.kind] = (found[each.kind] ?? 0) + 1
        expect(found).toEqual(counts)
      })

      it('holds every board by something, with the joints between boards', async () => {
        const nodes = await stock(layout, drawers)
        const joints = [...groundJoints(nodes, 2304), ...boardJoints(nodes)]
        expect(joints).toHaveLength(all)
        expect(new Set(ids(joints)).size).toBe(joints.length)
        for (const each of nodes) expect(joints.some((joint) => joint.part === each.id), each.id).toBe(true)
        for (const each of joints) expect((each.to === null) !== (each.ground === null), each.id).toBe(true)
      })
    })
  }
})