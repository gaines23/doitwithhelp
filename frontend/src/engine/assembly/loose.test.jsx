// The boards of the assembly graph that nothing holds, and the joints by which a board
// hangs under a shelf.
import { describe, expect, it } from 'vitest'
import { holdOf, hungJoints, looseBoards } from './loose.jsx'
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

// Joints made by hand with an id and a kind, as hungJoints reads them: the end of `part`
// on the face of `to`, the shelf `part` lying on the top of `to`, and `part` standing on `to`.
const ends = (part, to) => ({ id: `${part}.left>${to}`, kind: 'end_on_face', part, to, ground: null })
const lies = (part, to) => ({ id: `${part}>${to}`, kind: 'on_top', part, to, ground: null })
const stands = (part, to) => ({ id: `${part}>${to}`, kind: 'stands_on', part, to, ground: null })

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

  it('names a divider that hangs under a shelf with nothing under it, while its joint is read as it is written', async () => {
    // Under the second tower shelf of Balanced without drawers, stopping short of the first.
    const divider = { id: 'divider-1', type: 'divider', x: 1252, y0: 500, h: 244, z: 0, d: 448 }
    const graph = await stock(balanced, false, (parts) => [...parts, divider])
    expect(graph.joints.filter((joint) => joint.part === 'divider-1' || joint.to === 'divider-1').map((joint) => joint.id)).toEqual(['shelf-2>divider-1'])
    expect(looseBoards(graph.nodes, graph.joints)).toEqual(['divider-1'])
    // Read the other way round, the shelf holds it.
    expect(looseBoards(graph.nodes, graph.joints, ['shelf-2>divider-1'])).toEqual([])
  })

  it('reads a joint in `hung` the other way round: its `part` holds its `to`', () => {
    const joints = [grounded('panel'), ends('shelf', 'panel'), lies('shelf', 'divider')]
    expect(looseBoards(nodes('panel', 'shelf', 'divider'), joints)).toEqual(['divider'])
    expect(looseBoards(nodes('panel', 'shelf', 'divider'), joints, ['shelf>divider'])).toEqual([])
    // And its `to` no longer holds its `part`: a shelf with no other joint is then loose.
    const only = [grounded('divider'), lies('shelf', 'divider')]
    expect(looseBoards(nodes('shelf', 'divider'), only)).toEqual([])
    expect(looseBoards(nodes('shelf', 'divider'), only, ['shelf>divider'])).toEqual(['shelf'])
    // A board that only the hanging one holds is held with it.
    const rod = [...joints, ends('rod', 'divider')]
    expect(looseBoards(nodes('panel', 'shelf', 'divider', 'rod'), rod)).toEqual(['divider', 'rod'])
    expect(looseBoards(nodes('panel', 'shelf', 'divider', 'rod'), rod, ['shelf>divider'])).toEqual([])
    // An id that is no joint's changes nothing.
    expect(looseBoards(nodes('panel', 'shelf', 'divider'), joints, ['gone>divider'])).toEqual(['divider'])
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

describe('holdOf', () => {
  it('gives the board a joint holds and what holds it, as the joint is written', () => {
    expect(holdOf(ends('shelf', 'panel'))).toEqual(['shelf', 'panel'])
    expect(holdOf(lies('shelf', 'divider'))).toEqual(['shelf', 'divider'])
    // Nothing of the plan holds a board on the floor or at a wall.
    expect(holdOf(grounded('panel'))).toEqual(['panel', null])
    expect(holdOf(lies('shelf', 'divider'), ['other>divider'])).toEqual(['shelf', 'divider'])
  })

  it('gives them the other way round for a joint in `hung`', () => {
    expect(holdOf(lies('shelf', 'divider'), ['shelf>divider'])).toEqual(['divider', 'shelf'])
  })
})

describe('hungJoints', () => {
  it('finds none in any stock layout', async () => {
    for (const [name, layout, drawers] of [['balanced', balanced, true], ['balanced', balanced, false], ['hanging', hanging, false], ['shelving', shelving, true], ['shelving', shelving, false]]) {
      const graph = await stock(layout, drawers)
      expect(hungJoints(graph.nodes, graph.joints), `${name}, drawers ${drawers ? 'on' : 'off'}`).toEqual([])
    }
  })

  it('names the joint of the shelf over a split top drawer to the divider between the halves', async () => {
    // Nothing is under the divider but the drawers, and the shelf over the stack lies on it.
    const graph = await stock(balanced, true, splitDrawer('drawer-3'))
    expect(hungJoints(graph.nodes, graph.joints)).toEqual(['shelf-1>divider-1'])
    // With it, no board is loose: the shelf holds the divider.
    expect(looseBoards(graph.nodes, graph.joints, hungJoints(graph.nodes, graph.joints))).toEqual([])
  })

  it('names none for a loose board that no board lies on: a drawer is over the dividers of the lower drawers', async () => {
    for (const id of ['drawer-1', 'drawer-2']) {
      const graph = await stock(balanced, true, splitDrawer(id))
      expect(hungJoints(graph.nodes, graph.joints), id).toEqual([])
      expect(looseBoards(graph.nodes, graph.joints, []), id).toEqual(['divider-1'])
    }
  })

  it('names the joint of a divider that stops short of the shelf under it', async () => {
    // Under the second tower shelf of Balanced without drawers, stopping short of the first.
    const divider = { id: 'divider-1', type: 'divider', x: 1252, y0: 500, h: 244, z: 0, d: 448 }
    const graph = await stock(balanced, false, (parts) => [...parts, divider])
    expect(hungJoints(graph.nodes, graph.joints)).toEqual(['shelf-2>divider-1'])
    // One that stands on the shelf under it is held, and its joints are read as written.
    const standing = { ...divider, y0: 384, h: 360 }
    const stood = await stock(balanced, false, (parts) => [...parts, standing])
    expect(stood.joints.filter((joint) => joint.to === 'divider-1').map((joint) => joint.id)).toEqual(['shelf-2>divider-1'])
    expect(hungJoints(stood.nodes, stood.joints)).toEqual([])
  })

  it('goes by the joints: a held shelf that lies on the top of a board nothing holds', () => {
    const boards = nodes('panel', 'shelf', 'divider')
    const held = [grounded('panel'), ends('shelf', 'panel')]
    expect(hungJoints(boards, [...held, lies('shelf', 'divider')])).toEqual(['shelf>divider'])
    // Not a board that is held: the floor holds this divider.
    expect(hungJoints(boards, [...held, lies('shelf', 'divider'), grounded('divider')])).toEqual([])
    // Not under a shelf that nothing holds either: both stay loose.
    expect(hungJoints(boards, [grounded('panel'), lies('shelf', 'divider')])).toEqual([])
    expect(looseBoards(boards, [grounded('panel'), lies('shelf', 'divider')])).toEqual(['shelf', 'divider'])
    // Not by a joint of another kind: an end on its face, or a board that stands on it.
    expect(hungJoints(boards, [...held, ends('shelf', 'divider')])).toEqual([])
    expect(hungJoints(boards, [...held, stands('shelf', 'divider')])).toEqual([])
    // Nor to a board that is not among the nodes.
    expect(hungJoints(nodes('panel', 'shelf'), [...held, lies('shelf', 'divider')])).toEqual([])
    expect(hungJoints(boards, [])).toEqual([])
    expect(hungJoints([], [])).toEqual([])
  })

  it('hangs a board that two shelves lie on under the first of them in the joints, and the other lies on it', () => {
    const boards = nodes('panel', 'left', 'right', 'divider')
    const joints = [grounded('panel'), ends('left', 'panel'), ends('right', 'panel'), lies('right', 'divider'), lies('left', 'divider')]
    expect(hungJoints(boards, joints)).toEqual(['right>divider'])
    expect(hungJoints(boards, [...joints.slice(0, 3), lies('left', 'divider'), lies('right', 'divider')])).toEqual(['left>divider'])
  })

  it('hangs a board under a shelf that is held only through another hanging board, in the order of the joints', () => {
    // The first divider hangs under the high shelf. The low shelf ends on its face and on
    // nothing else, and the second divider is under the low shelf.
    const boards = nodes('panel', 'high', 'divider-1', 'low', 'divider-2')
    const joints = [lies('low', 'divider-2'), grounded('panel'), ends('high', 'panel'), lies('high', 'divider-1'), ends('low', 'divider-1')]
    expect(looseBoards(boards, joints)).toEqual(['divider-1', 'low', 'divider-2'])
    expect(hungJoints(boards, joints)).toEqual(['low>divider-2', 'high>divider-1'])
    expect(looseBoards(boards, joints, hungJoints(boards, joints))).toEqual([])
  })

  it('leaves a joint as it is when the shelf waits for the board under it by another chain of joints', () => {
    // The top shelf lies on the loose divider and on a post. The post stands on a cross
    // shelf, and one end of the cross shelf is on the face of the loose divider. Hung
    // under the top shelf, the divider would wait for it, and it for the divider.
    const boards = nodes('panel', 'top', 'loose', 'cross', 'post')
    const joints = [
      grounded('panel'), ends('top', 'panel'), lies('top', 'loose'), lies('top', 'post'),
      stands('post', 'cross'), ends('cross', 'loose'), { ...ends('cross', 'panel'), id: 'cross.right>panel' },
    ]
    expect(hungJoints(boards, joints)).toEqual([])
    expect(looseBoards(boards, joints, hungJoints(boards, joints))).toEqual(['loose'])
    // Without the post, nothing of the top shelf waits for the divider, and it hangs.
    expect(hungJoints(boards, joints.filter((joint) => joint.id !== 'top>post'))).toEqual(['top>loose'])
  })

  it('leaves a joint as it is when the board under the shelf is all that holds one of its ends', () => {
    // Boards with their boxes from wall to wall, as the plan gives them. The shelf ends on
    // the face of a panel at one end, and a divider 24 thick, from 300 to 324, is under it.
    const boxed = (id, x0, x1) => ({ id, box: { x0, x1 } })
    const at = (part, end, to) => ({ id: `${part}.${end}>${to}`, kind: 'end_on_face', part, to, ground: null, end })
    const divider = boxed('divider', 300, 324)
    // A shelf from the panel at its left end to `x1`.
    const fromLeft = (x1, more = []) => hungJoints([boxed('panel', 76, 100), boxed('shelf', 100, x1), divider, boxed('post', x1, x1 + 24)], [grounded('panel'), grounded('post'), at('shelf', 'left', 'panel'), lies('shelf', 'divider'), ...more])
    // Its right end lies on the top of the divider, at the far face or anywhere short of
    // it: the divider is all that holds that end.
    expect(fromLeft(324)).toEqual([])
    expect(fromLeft(301)).toEqual([])
    // Past the divider, the end is in the air and the divider is under the shelf's length:
    // it hangs, as under the middle of a shelf. So does one the shelf only reaches.
    expect(fromLeft(325)).toEqual(['shelf>divider'])
    expect(fromLeft(600)).toEqual(['shelf>divider'])
    expect(fromLeft(300)).toEqual(['shelf>divider'])
    // An end that has a joint of its own is held without the divider.
    expect(fromLeft(324, [at('shelf', 'right', 'post')])).toEqual(['shelf>divider'])
    // So is an end that also lies on the top of another board that is held: a board on
    // the floor behind the divider. One that is under the middle of the shelf holds no
    // end, and one that nothing holds either holds nothing.
    const also = (x0, x1, held) => hungJoints(
      [boxed('panel', 76, 100), boxed('shelf', 100, 324), divider, boxed('other', x0, x1)],
      [grounded('panel'), ...(held ? [grounded('other')] : []), at('shelf', 'left', 'panel'), lies('shelf', 'divider'), lies('shelf', 'other')],
    )
    expect(also(300, 324, true)).toEqual(['shelf>divider'])
    expect(also(200, 224, true)).toEqual([])
    expect(also(300, 324, false)).toEqual([])

    // The same at the left end of a shelf that runs from `x0` to a panel at its right end.
    const fromRight = (x0, more = []) => hungJoints([boxed('panel', 600, 624), boxed('shelf', x0, 600), divider, boxed('post', x0 - 24, x0)], [grounded('panel'), grounded('post'), at('shelf', 'right', 'panel'), lies('shelf', 'divider'), ...more])
    expect(fromRight(300)).toEqual([])
    expect(fromRight(323)).toEqual([])
    expect(fromRight(299)).toEqual(['shelf>divider'])
    expect(fromRight(324)).toEqual(['shelf>divider'])
    expect(fromRight(300, [at('shelf', 'left', 'post')])).toEqual(['shelf>divider'])
    // The board stays loose, and the shelf on it is still held by its other end.
    const nodes = [boxed('panel', 76, 100), boxed('shelf', 100, 324), divider]
    const joints = [grounded('panel'), at('shelf', 'left', 'panel'), lies('shelf', 'divider')]
    expect(looseBoards(nodes, joints, hungJoints(nodes, joints))).toEqual(['divider'])
  })

  it('names none for a divider that is all that holds the end of a shelf in a design, and one for the same divider under a shelf held at both ends', async () => {
    // Shelving without the two lowest shelves of its first tower, a divider with nothing
    // under it, and a shelf from Panel 1 to `x1` lying on its top.
    const over = (x1) => (parts) => [
      ...parts.filter((part) => !['shelf-1', 'shelf-3'].includes(part.id)),
      { id: 'shelf-30', type: 'shelf', x0: 792, x1, y: 768, z: 0, d: 448, contents: 'bins' },
      { id: 'divider-1', type: 'divider', x: 1100, y0: 400, h: 344, z: 0, d: 448 },
    ]
    // The shelf stops on the divider: only the divider is under its right end.
    const graph = await stock(shelving, false, over(1124))
    expect(graph.joints.filter((joint) => joint.part === 'shelf-30').map((joint) => joint.id)).toEqual(['shelf-30.left>panel-1', 'shelf-30>divider-1'])
    expect(hungJoints(graph.nodes, graph.joints)).toEqual([])
    expect(looseBoards(graph.nodes, graph.joints, hungJoints(graph.nodes, graph.joints))).toEqual(['divider-1'])
    // The shelf runs on to Panel 2: the divider is under its middle, and hangs.
    const through = await stock(shelving, false, over(1524))
    expect(hungJoints(through.nodes, through.joints)).toEqual(['shelf-30>divider-1'])
    expect(looseBoards(through.nodes, through.joints, hungJoints(through.nodes, through.joints))).toEqual([])
  })

  it('leaves what it was given unchanged', async () => {
    const graph = await stock(balanced, true, splitDrawer('drawer-3'))
    const before = JSON.stringify(graph)
    hungJoints(graph.nodes, graph.joints)
    expect(JSON.stringify(graph)).toBe(before)
    const frozen = (list) => Object.freeze(list.map(Object.freeze))
    expect(hungJoints(frozen(nodes('panel', 'shelf', 'divider')), frozen([grounded('panel'), ends('shelf', 'panel'), lies('shelf', 'divider')]))).toEqual(['shelf>divider'])
  })
})