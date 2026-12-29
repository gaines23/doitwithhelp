// What the joinery of a plan adds to the shopping list: a line of screws, and the tools
// the joints take. How each joint is made is tested in joinery.test.jsx.
import { describe, expect, it } from 'vitest'
import { joineryLines, joineryTools } from './hardware.jsx'
import { joinery, JOINERY_DEFAULTS } from './joinery.jsx'
import { toolList } from '../tools/index.js'
import * as engine from '../index.js'
import fixtures from '../fixtures/assembly.json'

// The golden plan whose name starts with these words, with its joinery filled in, as the
// engine gives it, and as it is before the joinery: with no method, holes or support on
// its joints and none of the fields the joinery adds.
const golden = (start) => fixtures.cases.find((each) => each.name.startsWith(start)).result
const without = (object, ...keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)))
const plain = (start) => ({
  ...without(golden(start), 'tools', 'hardware', 'toolList'),
  joints: golden(start).joints.map((joint) => ({ ...without(joint, 'holes', 'support'), method: null, tools: [] })),
})
const joined = (start) => joinery(plain(start))
const BALANCED = 'Balanced at 72 x 96 x 24 in with drawers'
const OLD = 'Balanced as saved before panels stood at the side walls, measured'
const TYPED = 'Balanced as saved before panels stood at the side walls, with its space typed in'

const POCKET = '1 1/4 in coarse-thread washer-head pocket-hole screw'
const profile = (tools) => ({ tools, cutting: 'store', experience: 'none' })

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

describe('joineryLines', () => {
  it('lists one pocket-hole screw for each pocket hole of the plan, by its name', () => {
    // 8 shelf ends and 4 panel tops with three holes, 6 rail ends and 2 toe kick ends with two.
    expect(joineryLines(joined(BALANCED))).toEqual([{ id: 'pocket_screws', what: 'pocket_screws', count: 52, name: POCKET }])
  })

  it('counts the holes of the plan it is given: fewer where ends are held only by a wall', () => {
    const plan = joined(OLD)
    const holes = plan.joints.reduce((sum, joint) => sum + (joint.holes?.at.length ?? 0), 0)
    expect(holes).toBeLessThan(52)
    expect(joineryLines(plan)).toEqual([{ id: 'pocket_screws', what: 'pocket_screws', count: holes, name: POCKET }])
  })

  it('names the screw the joinery was given', () => {
    const plan = joinery(plain(BALANCED), { ...JOINERY_DEFAULTS, pocketScrew: 'a short screw' })
    expect(joineryLines(plan)[0].name).toBe('a short screw')
  })

  it('gives no line for a plan with no pocket hole', () => {
    // Only the rods of the plan: their sockets are another line of the shopping list.
    const plan = joined(BALANCED)
    const rods = { ...plan, joints: plan.joints.filter((joint) => joint.method === 'rod_supports') }
    expect(rods.joints).toHaveLength(6)
    expect(joineryLines(rods)).toEqual([])
    expect(joineryLines(joined(TYPED))).toEqual([])
  })

  it('gives no line for a plan that has not been through the joinery', () => {
    expect(joineryLines(plain(BALANCED))).toEqual([])
  })

  it('changes nothing in the plan it is given', () => {
    const plan = freeze(structuredClone(joined(BALANCED)))
    const was = JSON.stringify(plan)
    joineryLines(plan)
    joineryTools(plan, profile(['drill']))
    expect(JSON.stringify(plan)).toBe(was)
  })
})

describe('joineryTools', () => {
  it('names a pocket-hole jig to get when the tool answers have none', () => {
    expect(joineryTools(joined(BALANCED), profile(['drill', 'level', 'stud_finder', 'table_saw']))).toEqual([{ tool: 'pocket_hole_jig', status: 'get' }])
    expect(joineryTools(joined(BALANCED), profile([]))).toEqual([{ tool: 'pocket_hole_jig', status: 'get' }])
  })

  it('says the builder has it when the tool answers list one', () => {
    expect(joineryTools(joined(BALANCED), profile(['drill', 'pocket_hole_jig']))).toEqual([{ tool: 'pocket_hole_jig', status: 'have' }])
  })

  it('says it is not known while the tools question has no answer', () => {
    for (const answers of [profile('unknown'), {}, undefined, null]) {
      expect(joineryTools(joined(BALANCED), answers)).toEqual([{ tool: 'pocket_hole_jig', status: 'unknown' }])
    }
  })

  it('names no tool that the tool list of the design has already', () => {
    const answers = profile(['drill'])
    const listed = toolList(answers).map((each) => each.tool)
    expect(listed).toContain('drill')
    for (const each of joineryTools(joined(BALANCED), answers)) expect(listed).not.toContain(each.tool)
  })

  it('names no tool for a plan with no joint that takes one, or one that has not been through the joinery', () => {
    const plan = joined(BALANCED)
    expect(joineryTools({ ...plan, tools: ['drill'] }, profile([]))).toEqual([])
    expect(joineryTools({ ...plan, tools: [] }, profile([]))).toEqual([])
    expect(joineryTools(joined(TYPED), profile([]))).toEqual([])
    expect(joineryTools(plain(BALANCED), profile([]))).toEqual([])
  })
})

describe('the engine', () => {
  it('gives both to the screens', () => {
    expect(engine.joineryLines).toBe(joineryLines)
    expect(engine.joineryTools).toBe(joineryTools)
  })

  it('has both in every golden plan: the lines as `hardware`, and the tools for a design with no tool answers as `toolList`', () => {
    for (const c of fixtures.cases) {
      expect(c.result.hardware, c.name).toEqual(joineryLines(c.result))
      // No golden design has a tool profile.
      expect(c.design.tool_profile, c.name).toBeUndefined()
      expect(c.result.toolList, c.name).toEqual(joineryTools(c.result, c.design.tool_profile))
    }
    expect(golden(BALANCED).hardware).toEqual([{ id: 'pocket_screws', what: 'pocket_screws', count: 52, name: POCKET }])
    expect(golden(BALANCED).toolList).toEqual([{ tool: 'pocket_hole_jig', status: 'unknown' }])
    // A plan that is not ready has neither.
    expect([golden(TYPED).tools, golden(TYPED).hardware, golden(TYPED).toolList]).toEqual([[], [], []])
  })
})