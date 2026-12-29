// The support each end of a rod hangs in: which board it is screwed to, which kind it is,
// and where it goes. Which joints are rod supports is tested in methods.test.jsx.
import { describe, expect, it } from 'vitest'
import { rodSupport, ROD_DEFAULTS } from './rods.jsx'
import { jointMethods } from './methods.jsx'
import fixtures from '../fixtures/assembly.json'

const inches = (n) => n * 32   // stored units are 1/32 in

// The golden plan whose name starts with these words, with a method on every joint.
function plan(start) {
  const { nodes, joints } = fixtures.cases.find((each) => each.name.startsWith(start)).result
  return { nodes, joints: jointMethods(joints, nodes) }
}
const BALANCED = plan('Balanced at 72 x 96 x 24 in with drawers')
const OLD = plan('Balanced as saved before panels stood at the side walls, measured')
const supportOf = ({ nodes, joints }, id) => rodSupport(joints.find((each) => each.id === id), nodes)

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

describe('ROD_DEFAULTS', () => {
  it('has three screws for each support, named as the ones in the pack, for a pair of sockets and for one', () => {
    expect(ROD_DEFAULTS).toEqual({
      supportScrews: 3,
      supportScrew: 'the screws packed with the sockets',
      supportScrewOne: 'the screws packed with the socket',
    })
  })
})

describe('rodSupport', () => {
  it('hangs the left end of a rod in a closed support on the right face of the panel it ends on', () => {
    // Rod 1 hangs 80 1/2 in up and 11 in out from the back wall, between Panel 3 and Panel 1.
    expect(supportOf(BALANCED, 'rod-1.left>panel-3')).toEqual({ board: 'panel-3', face: 'right', support: 'closed', screws: 3, up: inches(80.5), out: inches(11) })
  })

  it('hangs the right end in an open support on the left face of the panel it ends on', () => {
    expect(supportOf(BALANCED, 'rod-1.right>panel-1')).toEqual({ board: 'panel-1', face: 'left', support: 'open', screws: 3, up: inches(80.5), out: inches(11) })
  })

  it('puts both supports of a rod at the same height and the same distance from the back wall', () => {
    for (const rod of ['rod-1', 'rod-2', 'rod-3']) {
      const { joints, nodes } = BALANCED
      const pair = joints.filter((each) => each.part === rod).map((each) => rodSupport(each, nodes))
      expect(pair, rod).toHaveLength(2)
      expect(pair[0].up, rod).toBe(pair[1].up)
      expect(pair[0].out, rod).toBe(pair[1].out)
    }
    // The low rod of the left bay.
    expect(supportOf(BALANCED, 'rod-2.left>panel-3').up).toBe(inches(40.5))
  })

  it('gives every rod of the golden plan for Balanced one closed and one open support', () => {
    const { joints, nodes } = BALANCED
    const supports = joints.map((each) => [each.part, rodSupport(each, nodes)]).filter(([, support]) => support !== null)
    expect(supports).toHaveLength(6)
    for (const rod of ['rod-1', 'rod-2', 'rod-3']) {
      expect(supports.filter(([part]) => part === rod).map(([, support]) => support.support).sort(), rod).toEqual(['closed', 'open'])
    }
  })

  it('gives one support to a rod whose other end is at a side wall: nothing in the plan holds that end', () => {
    const { joints, nodes } = OLD
    // In this plan Rod 1 runs from the left wall to Panel 1.
    const ends = joints.filter((each) => each.part === 'rod-1')
    expect(ends.map((each) => each.kind).sort()).toEqual(['end_at_wall', 'end_on_face'])
    expect(ends.map((each) => rodSupport(each, nodes)).filter((support) => support !== null).map((support) => [support.board, support.support])).toEqual([['panel-1', 'open']])
  })

  it('gives null for a joint that is made another way', () => {
    expect(supportOf(BALANCED, 'shelf-1.left>panel-1')).toBeNull()
    expect(supportOf(BALANCED, 'rail-1>back_wall')).toBeNull()
    expect(supportOf(BALANCED, 'panel-1>floor')).toBeNull()
    const { joints, nodes } = BALANCED
    expect(rodSupport({ ...joints.find((each) => each.id === 'rod-1.left>panel-3'), method: null }, nodes)).toBeNull()
  })

  it('goes by the settings it is given', () => {
    const { joints, nodes } = BALANCED
    const joint = joints.find((each) => each.id === 'rod-1.left>panel-3')
    expect(rodSupport(joint, nodes, { supportScrews: 2, supportScrew: 'any' }).screws).toBe(2)
  })

  it('gives whole units, and changes nothing it is given', () => {
    const { nodes, joints } = freeze(structuredClone(BALANCED))
    const was = JSON.stringify({ nodes, joints })
    for (const each of joints) {
      const support = rodSupport(each, nodes)
      if (support !== null) expect(Number.isInteger(support.up) && Number.isInteger(support.out), each.id).toBe(true)
    }
    expect(JSON.stringify({ nodes, joints })).toBe(was)
  })
})