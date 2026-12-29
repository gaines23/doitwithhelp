// The method of each joint of the assembly graph, and the tools it takes. Which boards are
// joined is tested in joints.test.jsx.
import { describe, expect, it } from 'vitest'
import { jointMethods, JOINT_TOOLS } from './methods.jsx'
import { TOOLS } from '../tools/index.js'
import fixtures from '../fixtures/assembly.json'

// A node and a joint made by hand, with only what a method is chosen from.
const node = (id, type) => ({ id, type })
const joint = (kind, part, to, ground = null, end = null) => ({ id: `${part}>${to ?? ground}`, kind, part, to, ground, end, method: null, tools: [] })
const NODES = [node('panel-1', 'panel'), node('divider-1', 'divider'), node('shelf-1', 'shelf'), node('rail-1', 'rail'), node('kick-1', 'kick'), node('rod-1', 'rod')]
const methodOf = (one) => jointMethods([one], NODES)[0].method

// Joints as joints.jsx gives them, with no method and no tools yet. The golden plans have
// their joinery in them, and this takes it out again, so that the tests here see
// jointMethods choose.
const unmade = (joints) => joints.map((each) => {
  const rest = Object.fromEntries(Object.entries(each).filter(([key]) => key !== 'holes' && key !== 'support'))
  return { ...rest, method: null, tools: [] }
})

// The plan of the golden case whose name starts with these words, with no joint made yet.
const plan = (start) => {
  const { result } = fixtures.cases.find((each) => each.name.startsWith(start))
  return { ...result, joints: unmade(result.joints) }
}
const BALANCED = 'Balanced at 72 x 96 x 24 in with drawers'
const OLD = 'Balanced as saved before panels stood at the side walls, measured'
const SPLIT = 'Balanced with the top drawer split'
// How many joints have each method, with "none" for null.
const counts = (joints) => {
  const out = {}
  for (const each of joints) out[each.method ?? 'none'] = (out[each.method ?? 'none'] ?? 0) + 1
  return out
}

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

describe('jointMethods', () => {
  it('joins the end of a shelf, a rail or a toe kick to the face it meets with pocket-hole screws', () => {
    expect(methodOf(joint('end_on_face', 'shelf-1', 'panel-1', null, 'left'))).toBe('pocket_screws')
    expect(methodOf(joint('end_on_face', 'rail-1', 'panel-1', null, 'right'))).toBe('pocket_screws')
    expect(methodOf(joint('end_on_face', 'kick-1', 'panel-1', null, 'left'))).toBe('pocket_screws')
    expect(methodOf(joint('end_on_face', 'shelf-1', 'divider-1', null, 'left'))).toBe('pocket_screws')
  })

  it('hangs the end of a rod in a rod support', () => {
    expect(methodOf(joint('end_on_face', 'rod-1', 'panel-1', null, 'left'))).toBe('rod_supports')
    expect(methodOf(joint('end_on_face', 'rod-1', 'divider-1', null, 'right'))).toBe('rod_supports')
  })

  it('screws a shelf to the top of a panel or a divider under it, and lets it lie on a rail', () => {
    expect(methodOf(joint('on_top', 'shelf-1', 'panel-1'))).toBe('pocket_screws')
    expect(methodOf(joint('on_top', 'shelf-1', 'divider-1'))).toBe('pocket_screws')
    expect(methodOf(joint('on_top', 'shelf-1', 'rail-1'))).toBe('rests')
  })

  it('screws a divider to the shelf it stands on', () => {
    expect(methodOf(joint('stands_on', 'divider-1', 'shelf-1'))).toBe('pocket_screws')
  })

  it('screws a rail to the wall, and fixes nothing to the floor', () => {
    expect(methodOf(joint('at_back_wall', 'rail-1', null, 'back_wall'))).toBe('wall_screws')
    expect(methodOf(joint('on_floor', 'panel-1', null, 'floor'))).toBe('rests')
    expect(methodOf(joint('on_floor', 'kick-1', null, 'floor'))).toBe('rests')
  })

  it('has no method for an end that only a side wall holds, or for a kind it does not know', () => {
    expect(methodOf(joint('end_at_wall', 'shelf-1', null, 'left_wall', 'left'))).toBeNull()
    expect(methodOf(joint('end_at_wall', 'rod-1', null, 'right_wall', 'right'))).toBeNull()
    expect(methodOf(joint('leans_on', 'shelf-1', 'panel-1'))).toBeNull()
  })

  it('names the tools each method takes, and none where there is no method', () => {
    const made = jointMethods([
      joint('end_on_face', 'shelf-1', 'panel-1', null, 'left'),
      joint('end_on_face', 'rod-1', 'panel-1', null, 'left'),
      joint('at_back_wall', 'rail-1', null, 'back_wall'),
      joint('on_floor', 'panel-1', null, 'floor'),
      joint('end_at_wall', 'shelf-1', null, 'left_wall', 'left'),
    ], NODES)
    expect(made.map((each) => each.tools)).toEqual([['pocket_hole_jig', 'drill'], ['drill'], ['drill'], [], []])
    // Every tool is one the tool questions ask about.
    for (const tools of Object.values(JOINT_TOOLS)) for (const tool of tools) expect(TOOLS).toContain(tool)
  })

  it('gives each joint a list of tools of its own', () => {
    const made = jointMethods([joint('end_on_face', 'shelf-1', 'panel-1', null, 'left'), joint('stands_on', 'divider-1', 'shelf-1')], NODES)
    expect(made[0].tools).toEqual(made[1].tools)
    expect(made[0].tools).not.toBe(made[1].tools)
    expect(made[0].tools).not.toBe(JOINT_TOOLS.pocket_screws)
  })

  it('keeps everything else about each joint, in the order given, and changes nothing it is given', () => {
    const { joints, nodes } = freeze(structuredClone(plan(BALANCED)))
    const was = JSON.stringify(joints)
    const made = jointMethods(joints, nodes)
    expect(JSON.stringify(joints)).toBe(was)
    expect(made).toHaveLength(joints.length)
    for (const [i, each] of made.entries()) {
      expect(Object.keys(each)).toEqual(Object.keys(joints[i]))
      expect({ ...each, method: null, tools: [] }).toEqual(joints[i])
    }
  })

  it('gives every joint of the golden plan for Balanced a method', () => {
    const { joints, nodes } = plan(BALANCED)
    expect(joints).toHaveLength(37)
    // 16 ends of shelves, rails and the toe kick on a face, and the top shelf on 4 panels.
    // 6 rod ends. 3 rails on the wall. 4 panels and the toe kick on the floor, and the top
    // shelf on 3 rails.
    expect(counts(jointMethods(joints, nodes))).toEqual({ pocket_screws: 20, rod_supports: 6, wall_screws: 3, rests: 8 })
  })

  it('leaves the five ends at a side wall without a method, in the plan saved before the end panels', () => {
    const { joints, nodes } = plan(OLD)
    const made = jointMethods(joints, nodes)
    expect(counts(made).none).toBe(5)
    expect(made.filter((each) => each.method === null).map((each) => each.kind)).toEqual(Array(5).fill('end_at_wall'))
  })

  it('screws the shelf over a divider to its top', () => {
    const { joints, nodes } = plan(SPLIT)
    const over = jointMethods(joints, nodes).filter((each) => each.kind === 'on_top' && each.to.startsWith('divider'))
    expect(over.map((each) => each.method)).toEqual(['pocket_screws'])
  })

  it('gives a method to every joint of every golden plan but an end at a side wall', () => {
    let ready = 0
    for (const c of fixtures.cases.filter((each) => each.result.ready)) {
      ready++
      for (const each of jointMethods(unmade(c.result.joints), c.result.nodes)) {
        if (each.kind === 'end_at_wall') expect(each.method, `${c.name} ${each.id}`).toBeNull()
        else expect(Object.keys(JOINT_TOOLS), `${c.name} ${each.id}`).toContain(each.method)
      }
    }
    expect(ready).toBe(9)
  })

  it('chooses the methods the golden plans have, and the same again for a joint that has one', () => {
    for (const c of fixtures.cases) {
      const made = jointMethods(unmade(c.result.joints), c.result.nodes)
      const golden = c.result.joints.map((each) => [each.id, each.method, each.tools])
      expect(made.map((each) => [each.id, each.method, each.tools]), c.name).toEqual(golden)
      // A joint that has a method already is given the same one, and keeps its other fields.
      expect(jointMethods(c.result.joints, c.result.nodes), c.name).toEqual(c.result.joints)
    }
  })

  it('gives none for no joints', () => {
    expect(jointMethods([], NODES)).toEqual([])
  })
})