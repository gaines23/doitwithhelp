// Where the pocket holes of each joint are drilled: in which board, at which end, in which
// face, and how far along. Which joints have pocket holes is tested in methods.test.jsx,
// and how the holes are spread along a length in holes.test.jsx.
import { describe, expect, it } from 'vitest'
import { endRun, pocketBoard, pocketHoles } from './pockets.jsx'
import { jointMethods } from './methods.jsx'
import fixtures from '../fixtures/assembly.json'

const inches = (n) => n * 32   // stored units are 1/32 in

// A node made by hand from its type and the six edges of its box, in inches.
const node = (id, type, x0, x1, y0, y1, z0, z1) => ({ id, type, box: { x0: inches(x0), x1: inches(x1), y0: inches(y0), y1: inches(y1), z0: inches(z0), z1: inches(z1) } })
const made = (kind, part, to, end = null) => ({ id: `${part}>${to}`, kind, part, to, ground: null, end, method: 'pocket_screws', tools: [] })

// The golden plan whose name starts with these words, with a method on every joint.
function plan(start) {
  const { nodes, joints } = fixtures.cases.find((each) => each.name.startsWith(start)).result
  return { nodes, joints: jointMethods(joints, nodes) }
}
const BALANCED = plan('Balanced at 72 x 96 x 24 in with drawers')
const holesOf = ({ nodes, joints }, id) => pocketHoles(joints.find((each) => each.id === id), nodes)

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

describe('pocketHoles', () => {
  it('drills a shelf on its underside at the end that meets the panel, three holes from its back edge', () => {
    expect(holesOf(BALANCED, 'shelf-1.left>panel-1')).toEqual({ board: 'shelf-1', end: 'left', face: 'under', from: 'back', at: [inches(1), inches(7), inches(13)] })
    expect(holesOf(BALANCED, 'shelf-1.right>panel-2')).toEqual({ board: 'shelf-1', end: 'right', face: 'under', from: 'back', at: [inches(1), inches(7), inches(13)] })
  })

  it('drills a rail in its front at each end, two holes up from its bottom edge', () => {
    expect(holesOf(BALANCED, 'rail-1.left>panel-3')).toEqual({ board: 'rail-1', end: 'left', face: 'front', from: 'bottom', at: [inches(1), inches(2.5)] })
    expect(holesOf(BALANCED, 'rail-1.right>panel-1')).toEqual({ board: 'rail-1', end: 'right', face: 'front', from: 'bottom', at: [inches(1), inches(2.5)] })
  })

  it('drills a toe kick in its back at each end, two holes up from its bottom edge', () => {
    expect(holesOf(BALANCED, 'kick-1.left>panel-1')).toEqual({ board: 'kick-1', end: 'left', face: 'back', from: 'bottom', at: [inches(1), inches(2.5)] })
  })

  it('drills the panel under the top shelf, at its top end, not the shelf', () => {
    expect(holesOf(BALANCED, 'shelf-5>panel-1')).toEqual({ board: 'panel-1', end: 'top', face: 'left', from: 'back', at: [inches(1), inches(7), inches(13)] })
  })

  it('drills a panel in its left face, unless that face is against the left wall', () => {
    // Panel 3 stands at the left wall and Panel 4 at the right wall.
    expect(holesOf(BALANCED, 'shelf-5>panel-3').face).toBe('right')
    expect(holesOf(BALANCED, 'shelf-5>panel-4').face).toBe('left')
    expect(holesOf(BALANCED, 'shelf-5>panel-2').face).toBe('left')
  })

  it('drills a divider at its bottom end where it stands on a shelf, and at its top end under one', () => {
    const nodes = [node('shelf-1', 'shelf', 30, 48, 23.25, 24, 0, 14), node('divider-1', 'divider', 39, 39.75, 24, 35.25, 0, 14), node('shelf-2', 'shelf', 30, 48, 35.25, 36, 0, 14)]
    expect(pocketHoles(made('stands_on', 'divider-1', 'shelf-1'), nodes)).toEqual({ board: 'divider-1', end: 'bottom', face: 'left', from: 'back', at: [inches(1), inches(7), inches(13)] })
    expect(pocketHoles(made('on_top', 'shelf-2', 'divider-1'), nodes)).toEqual({ board: 'divider-1', end: 'top', face: 'left', from: 'back', at: [inches(1), inches(7), inches(13)] })
  })

  it('spreads the holes over the part the two boards share, measured on the board that is drilled', () => {
    // A shelf 16 in deep that starts 2 in out from the back wall, at a panel 14 in deep: they
    // share 12 in, which starts at the shelf's back edge.
    const nodes = [node('panel-1', 'panel', 30, 30.75, 0, 84, 0, 14), node('shelf-1', 'shelf', 30.75, 48, 35.25, 36, 2, 18)]
    expect(pocketHoles(made('end_on_face', 'shelf-1', 'panel-1', 'left'), nodes).at).toEqual([inches(1), inches(6), inches(11)])
    // A shelf 16 in deep from the back wall at a panel that starts 4 in out: they share 10 in,
    // which starts 4 in from the shelf's back edge.
    const out = [node('panel-1', 'panel', 30, 30.75, 0, 84, 4, 14), node('shelf-1', 'shelf', 30.75, 48, 35.25, 36, 0, 16)]
    expect(pocketHoles(made('end_on_face', 'shelf-1', 'panel-1', 'left'), out).at).toEqual([inches(5), inches(9), inches(13)])
    // A top shelf that starts 2 in out from the back wall, on a panel 14 in deep from the
    // wall: they share 12 in, which starts 2 in from the panel's back edge.
    const top = [node('panel-1', 'panel', 30, 30.75, 0, 84, 0, 14), node('shelf-5', 'shelf', 0, 72, 84, 84.75, 2, 16)]
    expect(pocketHoles(made('on_top', 'shelf-5', 'panel-1'), top).at).toEqual([inches(3), inches(8), inches(13)])
  })

  it('measures the holes of a shelf from its back edge whatever its size, and never from a bottom edge', () => {
    // A shelf typed in 1/2 in deep, at a panel: the two share less depth than height. Its
    // holes are still in its underside, which has a back edge and no bottom edge. The
    // edge distance is set small here, so that the place has room for holes at all.
    const small = { pocketScrew: 'any', pocketEdge: 0.125, pocketSpacing: 6 }
    const nodes = [node('panel-1', 'panel', 30, 30.75, 0, 84, 0, 14), node('shelf-1', 'shelf', 30.75, 48, 35.25, 36, 0, 0.5)]
    expect(pocketHoles(made('end_on_face', 'shelf-1', 'panel-1', 'left'), nodes, small)).toEqual({ board: 'shelf-1', end: 'left', face: 'under', from: 'back', at: [inches(0.125), inches(0.375)] })
    // A deep shelf that only reaches 1/2 in onto the depth of a panel standing far out.
    const out = [node('panel-1', 'panel', 30, 30.75, 0, 84, 13.5, 24), node('shelf-1', 'shelf', 30.75, 48, 35.25, 36, 0, 14)]
    expect(pocketHoles(made('end_on_face', 'shelf-1', 'panel-1', 'left'), out, small)).toEqual({ board: 'shelf-1', end: 'left', face: 'under', from: 'back', at: [inches(13.625), inches(13.875)] })
  })

  it('measures the holes of a rail and of a toe kick up from the bottom edge whatever its size', () => {
    // A rail and a toe kick 1/2 in wide: each shares less height with the panel than depth.
    const small = { pocketScrew: 'any', pocketEdge: 0.125, pocketSpacing: 6 }
    const nodes = [node('panel-1', 'panel', 30, 30.75, 0, 84, 0, 14), node('rail-1', 'rail', 30.75, 48, 83.5, 84, 0, 0.75), node('kick-1', 'kick', 30.75, 48, 0, 0.5, 13.25, 14)]
    expect(pocketHoles(made('end_on_face', 'rail-1', 'panel-1', 'left'), nodes, small)).toEqual({ board: 'rail-1', end: 'left', face: 'front', from: 'bottom', at: [inches(0.125), inches(0.375)] })
    expect(pocketHoles(made('end_on_face', 'kick-1', 'panel-1', 'left'), nodes, small)).toEqual({ board: 'kick-1', end: 'left', face: 'back', from: 'bottom', at: [inches(0.125), inches(0.375)] })
  })

  it('goes by the type of the board for the edge, for every lying board of every golden plan', () => {
    for (const c of fixtures.cases.filter((each) => each.result.ready)) {
      const nodes = c.result.nodes
      for (const each of jointMethods(c.result.joints, nodes).filter((one) => one.kind === 'end_on_face' && one.method === 'pocket_screws')) {
        const type = nodes.find((one) => one.id === each.part).type
        const holes = pocketHoles(each, nodes)
        // A place too short for a hole has none, and so no edge: only where the golden plan says so.
        expect(holes === null, `${c.name} ${each.id}`).toBe(each.holes === null)
        if (holes !== null) expect(holes.from, `${c.name} ${each.id}`).toBe(type === 'shelf' ? 'back' : 'bottom')
      }
    }
    // One golden plan has such a place: a shelf 1/2 in deep, at both of its ends.
    const short = fixtures.cases.flatMap((c) => c.result.joints.filter((each) => each.method === 'pocket_screws' && each.holes === null).map((each) => each.id))
    expect(short).toEqual(['shelf-1.left>panel-1', 'shelf-1.right>panel-2'])
  })

  it('gives a place under 2 in long no holes: null, not a hole nearer than 1 in to both ends', () => {
    const panel = node('panel-1', 'panel', 30, 30.75, 0, 84, 0, 14)
    // A shelf 1 1/2 in deep, and one 2 in deep, which has room for one hole in its middle.
    const shelf = (deep) => node('shelf-1', 'shelf', 30.75, 48, 35.25, 36, 0, deep)
    expect(pocketHoles(made('end_on_face', 'shelf-1', 'panel-1', 'left'), [panel, shelf(1.5)])).toBeNull()
    expect(pocketHoles(made('end_on_face', 'shelf-1', 'panel-1', 'left'), [panel, shelf(2)])).toEqual({ board: 'shelf-1', end: 'left', face: 'under', from: 'back', at: [inches(1)] })
    // A shelf typed in 1/2 in deep, at the starting values: no hole, and so no edge to name.
    expect(pocketHoles(made('end_on_face', 'shelf-1', 'panel-1', 'left'), [panel, shelf(0.5)])).toBeNull()
    // A rail 1 1/2 in wide.
    const rail = node('rail-1', 'rail', 30.75, 48, 82.5, 84, 0, 0.75)
    expect(pocketHoles(made('end_on_face', 'rail-1', 'panel-1', 'left'), [panel, rail])).toBeNull()
    // A divider that shares 1 in of depth with the shelf it stands on, and with the one on its top.
    const nodes = [node('shelf-1', 'shelf', 30, 48, 23.25, 24, 0, 14), node('divider-1', 'divider', 39, 39.75, 24, 35.25, 13, 20), node('shelf-2', 'shelf', 30, 48, 35.25, 36, 0, 14)]
    expect(pocketHoles(made('stands_on', 'divider-1', 'shelf-1'), nodes)).toBeNull()
    expect(pocketHoles(made('on_top', 'shelf-2', 'divider-1'), nodes)).toBeNull()
    // With a smaller edge distance the same place has room.
    expect(pocketHoles(made('stands_on', 'divider-1', 'shelf-1'), nodes, { pocketScrew: 'any', pocketEdge: 0.5, pocketSpacing: 6 })).toMatchObject({ board: 'divider-1', end: 'bottom', at: [inches(0.5)] })
  })

  it('gives the end of a lying board no holes where the face it ends on does not cover the whole thickness of that end', () => {
    const small = (id, edges) => ({ ...id, box: { ...id.box, ...edges } })
    // A toe kick 11 5/8 to 12 3/8 in out from the back wall, at a panel 11 3/4 in deep:
    // 1/8 in of its end is on the face. A screw from the middle of the end would miss it.
    const kick = node('kick-1', 'kick', 30.75, 48, 0, 3.5, 11.625, 12.375)
    const panel = node('panel-1', 'panel', 30, 30.75, 0, 84, 0, 14)
    const atKick = made('end_on_face', 'kick-1', 'panel-1', 'left')
    const both = { board: 'kick-1', end: 'left', face: 'back', from: 'bottom', at: [inches(1), inches(2.5)] }
    expect(pocketHoles(atKick, [small(panel, { z1: inches(11.75) }), kick])).toBeNull()
    // A panel that reaches the front face of the toe kick has the whole end on its face,
    // and one that is 1/32 in short of it has not.
    expect(pocketHoles(atKick, [small(panel, { z1: inches(12.375) }), kick])).toEqual(both)
    expect(pocketHoles(atKick, [small(panel, { z1: inches(12.375) - 1 }), kick])).toBeNull()
    expect(pocketHoles(atKick, [panel, kick])).toEqual(both)
    // A panel that starts in front of the toe kick's back face covers only part too.
    expect(pocketHoles(atKick, [small(panel, { z0: inches(11.625) + 1 }), kick])).toBeNull()
    expect(pocketHoles(atKick, [small(panel, { z0: inches(11.625) }), kick])).toEqual(both)
    // A rail is thin the same way: from the wall out. A panel that stands 1/32 in out from
    // the wall does not cover its whole end.
    const rail = node('rail-1', 'rail', 30.75, 48, 80.5, 84, 0, 0.75)
    const atRail = made('end_on_face', 'rail-1', 'panel-1', 'left')
    expect(pocketHoles(atRail, [small(panel, { z0: 1 }), rail])).toBeNull()
    expect(pocketHoles(atRail, [panel, rail])).toMatchObject({ board: 'rail-1', from: 'bottom', at: [inches(1), inches(2.5)] })
    // Along its width it may still meet only part of the face: that is the run its holes
    // are spread over, not its thickness.
    expect(pocketHoles(atRail, [small(panel, { y1: inches(83) }), rail])).toMatchObject({ at: [inches(1.25)] })
    // A shelf is thin up and down. A board whose top is inside the thickness of the shelf
    // does not cover its whole end, and one that reaches its top does.
    const shelf = node('shelf-1', 'shelf', 30.75, 48, 35.25, 36, 0, 14)
    const atShelf = made('end_on_face', 'shelf-1', 'panel-1', 'left')
    expect(pocketHoles(atShelf, [small(panel, { y1: inches(35.5) }), shelf])).toBeNull()
    expect(pocketHoles(atShelf, [small(panel, { y1: inches(36) - 1 }), shelf])).toBeNull()
    expect(pocketHoles(atShelf, [small(panel, { y1: inches(36) }), shelf])).toMatchObject({ board: 'shelf-1', from: 'back', at: [inches(1), inches(7), inches(13)] })
    expect(pocketHoles(atShelf, [small(panel, { y0: inches(35.25) + 1 }), shelf])).toBeNull()
    // From back to front it may meet only part of the face, as before.
    expect(pocketHoles(atShelf, [small(panel, { z0: inches(4) }), shelf])).toMatchObject({ at: [inches(5), inches(9), inches(13)] })
    // A board that stands is not an end on a face: where it shares depth with the shelf,
    // it has its holes whatever it shares from wall to wall.
    const divider = node('divider-1', 'divider', 47.5, 48.25, 36, 48, 0, 14)
    expect(pocketHoles(made('stands_on', 'divider-1', 'shelf-1'), [shelf, divider])).toMatchObject({ board: 'divider-1', end: 'bottom', at: [inches(1), inches(7), inches(13)] })
  })

  it('never gives holes with no place in them', () => {
    const panel = node('panel-1', 'panel', 30, 30.75, 0, 84, 0, 14)
    for (let deep = 1; deep <= inches(4); deep++) {
      const shelf = { id: 'shelf-1', type: 'shelf', box: { x0: inches(30.75), x1: inches(48), y0: inches(35.25), y1: inches(36), z0: 0, z1: deep } }
      const holes = pocketHoles(made('end_on_face', 'shelf-1', 'panel-1', 'left'), [panel, shelf])
      if (deep < inches(2)) expect(holes, `${deep}`).toBeNull()
      else expect(holes.at.length, `${deep}`).toBeGreaterThan(0)
    }
  })

  it('goes by the settings it is given', () => {
    const settings = { pocketScrew: 'any', pocketEdge: 2, pocketSpacing: 12 }
    const { nodes, joints } = BALANCED
    expect(pocketHoles(joints.find((each) => each.id === 'shelf-1.left>panel-1'), nodes, settings).at).toEqual([inches(2), inches(12)])
  })

  it('gives null for a joint that is made another way', () => {
    expect(holesOf(BALANCED, 'rod-1.left>panel-3')).toBeNull()
    expect(holesOf(BALANCED, 'rail-1>back_wall')).toBeNull()
    expect(holesOf(BALANCED, 'panel-1>floor')).toBeNull()
    expect(holesOf(BALANCED, 'shelf-5>rail-1')).toBeNull()
    // A joint with no method yet.
    const { nodes } = BALANCED
    expect(pocketHoles({ ...made('end_on_face', 'shelf-1', 'panel-1', 'left'), method: null }, nodes)).toBeNull()
  })

  it('has holes for all 20 pocket joints of the golden plan for Balanced, and none for the other 17', () => {
    const { nodes, joints } = BALANCED
    const all = joints.map((each) => pocketHoles(each, nodes))
    expect(all.filter((each) => each !== null)).toHaveLength(20)
    expect(all.filter((each) => each === null)).toHaveLength(17)
    // 8 shelf ends and 4 panel tops with three holes, 6 rail ends and 2 toe kick ends with two.
    const perJoint = all.filter((each) => each !== null).map((each) => each.at.length)
    expect(perJoint.filter((n) => n === 3)).toHaveLength(12)
    expect(perJoint.filter((n) => n === 2)).toHaveLength(8)
    expect(perJoint.reduce((sum, n) => sum + n, 0)).toBe(52)
  })

  it('drills a board that is in the plan, at an end that fits how it lies or stands, in every golden plan', () => {
    let ready = 0
    for (const c of fixtures.cases.filter((each) => each.result.ready)) {
      ready++
      const nodes = c.result.nodes
      for (const each of jointMethods(c.result.joints, nodes)) {
        const holes = pocketHoles(each, nodes)
        // No holes for a joint made another way, nor for a place the golden plan has as too short.
        if (each.method !== 'pocket_screws' || each.holes === null) {
          expect(holes, `${c.name} ${each.id}`).toBeNull()
          continue
        }
        const board = nodes.find((one) => one.id === holes.board)
        const stands = board.type === 'panel' || board.type === 'divider'
        expect(['top', 'bottom'].includes(holes.end), `${c.name} ${each.id}`).toBe(stands)
        expect(['left', 'right'].includes(holes.face), `${c.name} ${each.id}`).toBe(stands)
        expect(holes.at.length, `${c.name} ${each.id}`).toBeGreaterThan(0)
        // Every hole is on the board: no further along than the board is deep or high.
        const size = holes.from === 'back' ? board.box.z1 - board.box.z0 : board.box.y1 - board.box.y0
        expect(holes.at.every((along) => Number.isInteger(along) && along > 0 && along < size), `${c.name} ${each.id}`).toBe(true)
      }
    }
    expect(ready).toBe(9)
  })

  it('gives the stretch along which the end of a lying board meets the face it ends on', () => {
    const panel = node('panel-1', 'panel', 30, 30.75, 0, 84, 0, 14)
    // A shelf 14 in deep at a panel 14 in deep: the whole of its end, from its back edge.
    expect(endRun(node('shelf-1', 'shelf', 30.75, 48, 35.25, 36, 0, 14), panel)).toEqual({ start: 0, length: inches(14) })
    // A shelf 16 in deep from the back wall at a panel that starts 4 in out: they share
    // 10 in, which starts 4 in from the shelf's back edge.
    expect(endRun(node('shelf-1', 'shelf', 30.75, 48, 35.25, 36, 0, 16), node('panel-1', 'panel', 30, 30.75, 0, 84, 4, 14))).toEqual({ start: inches(4), length: inches(10) })
    // A rail and a toe kick stand on edge: theirs runs up from the bottom edge.
    expect(endRun(node('rail-1', 'rail', 30.75, 48, 80.5, 84, 0, 0.75), panel)).toEqual({ start: 0, length: inches(3.5) })
    // A rail that reaches 1 in over the top of the panel shares 2 1/2 in of height with it.
    expect(endRun(node('rail-1', 'rail', 30.75, 48, 81.5, 85, 0, 0.75), panel)).toEqual({ start: 0, length: inches(2.5) })
    expect(endRun(node('kick-1', 'kick', 30.75, 48, 0, 3.5, 13.25, 14), panel)).toEqual({ start: 0, length: inches(3.5) })
  })

  it('spreads the holes of an end along that stretch, in every golden plan', () => {
    for (const c of fixtures.cases.filter((each) => each.result.ready)) {
      const nodes = c.result.nodes
      const nodeOf = (id) => nodes.find((one) => one.id === id)
      for (const each of jointMethods(c.result.joints, nodes).filter((one) => one.kind === 'end_on_face' && one.method === 'pocket_screws')) {
        const holes = pocketHoles(each, nodes)
        if (holes === null) continue
        const { start, length } = endRun(nodeOf(each.part), nodeOf(each.to))
        // The first and the last hole are 1 in from the ends of the stretch.
        expect([holes.at[0], holes.at.at(-1)], `${c.name} ${each.id}`).toEqual([start + inches(1), start + length - inches(1)])
      }
    }
  })

  it('says which board of a joint is the one drilled: the board under a shelf that lies on it, and the held board otherwise', () => {
    expect(pocketBoard(made('end_on_face', 'shelf-1', 'panel-1', 'left'))).toBe('shelf-1')
    expect(pocketBoard(made('stands_on', 'divider-1', 'shelf-1'))).toBe('divider-1')
    expect(pocketBoard(made('on_top', 'shelf-2', 'divider-1'))).toBe('divider-1')
    // It is the board the holes name, for every pocket joint of the golden plan.
    const { nodes, joints } = BALANCED
    for (const each of joints.filter((one) => one.method === 'pocket_screws')) expect(pocketBoard(each), each.id).toBe(pocketHoles(each, nodes).board)
  })

  it('changes nothing it is given', () => {
    const { nodes, joints } = freeze(structuredClone(BALANCED))
    const was = JSON.stringify({ nodes, joints })
    for (const each of joints) pocketHoles(each, nodes)
    expect(JSON.stringify({ nodes, joints })).toBe(was)
  })
})