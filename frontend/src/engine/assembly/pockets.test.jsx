// Where the pocket holes of each joint are drilled: in which board, at which end, in which
// face, and how far along. Which joints have pocket holes is tested in methods.test.jsx,
// and how the holes are spread along a length in holes.test.jsx.
import { describe, expect, it } from 'vitest'
import { pocketHoles } from './pockets.jsx'
import { jointMethods } from './methods.jsx'
import fixtures from '../fixtures/assembly.json'

const inches = (n) => n * 32   // stored units are 1/32 in

// A node made by hand from its type and the six edges of its box, in inches.
const node = (id, type, x0, x1, y0, y1, z0, z1) => ({ id, type, box: { x0: inches(x0), x1: inches(x1), y0: inches(y0), y1: inches(y1), z0: inches(z0), z1: inches(z1) } })
const made = (kind, part, to, end = null) => ({ id: `${part}>${to}`, kind, part, to, ground: null, end, method: 'pocket_screws', fasteners: [], tools: [] })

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
        if (each.method !== 'pocket_screws') {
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
    expect(ready).toBe(5)
  })

  it('changes nothing it is given', () => {
    const { nodes, joints } = freeze(structuredClone(BALANCED))
    const was = JSON.stringify({ nodes, joints })
    for (const each of joints) pocketHoles(each, nodes)
    expect(JSON.stringify({ nodes, joints })).toBe(was)
  })
})