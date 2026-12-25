// The assembly plan with how each joint is made filled in. Which method a joint gets, where
// pocket holes go and what a rod hangs in are tested in methods, pockets and rods.
import { describe, expect, it } from 'vitest'
import { joinery, JOINERY_DEFAULTS } from './joinery.jsx'
import { assemblyPlan } from './index.jsx'
import { MATERIALS_DEFAULTS } from '../materials/index.js'
import * as engine from '../index.js'
import fixtures from '../fixtures/assembly.json'

const inches = (n) => n * 32   // stored units are 1/32 in

// The golden case whose name starts with these words: its design, and the plan the engine
// makes from it.
const golden = (start) => fixtures.cases.find((each) => each.name.startsWith(start))
const BALANCED = golden('Balanced at 72 x 96 x 24 in with drawers')
const OLD = golden('Balanced as saved before panels stood at the side walls, measured')
const STUDS = golden('Hanging with studs marked')
const TYPED = golden('Balanced as saved before panels stood at the side walls, with its space typed in')
const jointOf = (plan, id) => plan.joints.find((each) => each.id === id)

const POCKET = '1 1/4 in coarse-thread washer-head pocket-hole screw'
const PACKED = 'the screws packed with the sockets'

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

describe('JOINERY_DEFAULTS', () => {
  it('has every setting of the pocket holes and of the rod supports', () => {
    expect(JOINERY_DEFAULTS).toEqual({ pocketScrew: POCKET, pocketEdge: 1, pocketSpacing: 6, supportScrews: 3, supportScrew: PACKED })
  })
})

describe('joinery', () => {
  it('gives every joint of the golden plan for Balanced a method and its tools', () => {
    const plan = joinery(BALANCED.result)
    expect(plan.joints).toHaveLength(37)
    expect(plan.joints.filter((each) => each.method === null)).toEqual([])
    expect(jointOf(plan, 'shelf-1.left>panel-1')).toMatchObject({ method: 'pocket_screws', tools: ['pocket_hole_jig', 'drill'] })
    expect(jointOf(plan, 'rod-1.left>panel-3')).toMatchObject({ method: 'rod_supports', tools: ['drill'] })
    expect(jointOf(plan, 'panel-1>floor')).toMatchObject({ method: 'rests', tools: [] })
  })

  it('says where the holes of a pocket-screw joint are drilled, and names the screw', () => {
    const plan = joinery(BALANCED.result)
    expect(jointOf(plan, 'shelf-1.left>panel-1').holes).toEqual({ board: 'shelf-1', end: 'left', face: 'under', from: 'back', at: [inches(1), inches(7), inches(13)], screw: POCKET })
    expect(jointOf(plan, 'shelf-5>panel-3').holes).toEqual({ board: 'panel-3', end: 'top', face: 'right', from: 'back', at: [inches(1), inches(7), inches(13)], screw: POCKET })
    expect(jointOf(plan, 'rail-1.right>panel-1').holes).toEqual({ board: 'rail-1', end: 'right', face: 'front', from: 'bottom', at: [inches(1), inches(2.5)], screw: POCKET })
    expect(plan.joints.filter((each) => each.holes !== null)).toHaveLength(20)
    expect(plan.joints.filter((each) => each.holes !== null).every((each) => each.method === 'pocket_screws')).toBe(true)
  })

  it('says which support each end of a rod hangs in, and names its screws', () => {
    const plan = joinery(BALANCED.result)
    expect(jointOf(plan, 'rod-1.left>panel-3').support).toEqual({ board: 'panel-3', face: 'right', support: 'closed', screws: 3, up: inches(80.5), out: inches(11), screw: PACKED })
    expect(jointOf(plan, 'rod-1.right>panel-1').support).toMatchObject({ board: 'panel-1', face: 'left', support: 'open', screw: PACKED })
    expect(plan.joints.filter((each) => each.support !== null)).toHaveLength(6)
  })

  it('gives a joint that is made another way no holes and no support', () => {
    const plan = joinery(BALANCED.result)
    for (const id of ['panel-1>floor', 'rail-1>back_wall', 'shelf-5>rail-1']) {
      expect([jointOf(plan, id).holes, jointOf(plan, id).support], id).toEqual([null, null])
    }
    expect(jointOf(plan, 'shelf-1.left>panel-1').support).toBeNull()
    expect(jointOf(plan, 'rod-1.left>panel-3').holes).toBeNull()
  })

  it('keeps everything else about each joint, with the wall screws of a rail', () => {
    const before = golden('Hanging with studs marked').result
    const plan = joinery(before)
    for (const [i, each] of plan.joints.entries()) {
      expect(Object.keys(each)).toEqual([...Object.keys(before.joints[i]), 'holes', 'support'])
      expect({ ...each, method: null, tools: [] }).toMatchObject(before.joints[i])
    }
    const rail = jointOf(plan, 'rail-1>back_wall')
    expect(rail.method).toBe('wall_screws')
    expect(rail.screw).toBe('#10 x 2 1/2 in washer-head wood screw')
    expect(rail.fixings.length).toBeGreaterThan(0)
    expect(rail.fixings).toEqual(jointOf(STUDS.result, 'rail-1>back_wall').fixings)
  })

  it('lists the tools the joints take, each once, in the order the tool questions list them', () => {
    expect(joinery(BALANCED.result).tools).toEqual(['drill', 'pocket_hole_jig'])
    expect(joinery(STUDS.result).tools).toEqual(['drill', 'pocket_hole_jig'])
  })

  it('takes the note that the joinery is not in the steps out of what is not covered, and keeps the rest', () => {
    const before = BALANCED.result.notCovered.map((entry) => entry.what)
    expect(before).toEqual(['drawers', 'fixings', 'studs'])
    const plan = joinery(BALANCED.result)
    expect(plan.notCovered.map((entry) => entry.what)).toEqual(['drawers', 'studs'])
    expect(plan.notCovered).toEqual(BALANCED.result.notCovered.filter((entry) => entry.what !== 'fixings'))
  })

  it('leaves an end that only a side wall holds without a method, and keeps the note that says so', () => {
    const plan = joinery(OLD.result)
    const wallEnds = plan.joints.filter((each) => each.kind === 'end_at_wall')
    expect(wallEnds).toHaveLength(5)
    for (const each of wallEnds) expect([each.method, each.tools, each.holes, each.support], each.id).toEqual([null, [], null, null])
    expect(plan.notCovered.map((entry) => entry.what)).toContain('walls')
    expect(plan.notCovered.map((entry) => entry.what)).not.toContain('fixings')
  })

  it('keeps the rest of the plan as it is: the same boards, the same steps', () => {
    const plan = joinery(BALANCED.result)
    expect(Object.keys(plan)).toEqual(['ready', 'blockers', 'nodes', 'joints', 'steps', 'stuck', 'notCovered', 'tools'])
    expect(plan.ready).toBe(true)
    expect(plan.nodes).toBe(BALANCED.result.nodes)
    expect(plan.steps).toBe(BALANCED.result.steps)
    expect(plan.stuck).toEqual([])
    // Each step still names its joints by ids the plan has.
    const ids = plan.joints.map((each) => each.id)
    for (const step of plan.steps) for (const id of step.joints) expect(ids).toContain(id)
  })

  it('gives a plan that is not ready back with no tools and nothing else changed', () => {
    expect(TYPED.result.ready).toBe(false)
    const plan = joinery(TYPED.result)
    expect(plan).toEqual({ ...TYPED.result, tools: [] })
    expect(plan.blockers).toEqual(TYPED.result.blockers)
  })

  it('goes by the settings it is given', () => {
    const plan = joinery(BALANCED.result, { ...JOINERY_DEFAULTS, pocketScrew: 'a pocket screw', pocketEdge: 2, supportScrews: 2, supportScrew: 'two screws' })
    expect(jointOf(plan, 'shelf-1.left>panel-1').holes).toMatchObject({ at: [inches(2), inches(7), inches(12)], screw: 'a pocket screw' })
    expect(jointOf(plan, 'rod-1.left>panel-3').support).toMatchObject({ screws: 2, screw: 'two screws' })
  })

  it('changes nothing in the plan it is given', () => {
    const before = freeze(structuredClone(BALANCED.result))
    const was = JSON.stringify(before)
    joinery(before)
    expect(JSON.stringify(before)).toBe(was)
  })

  it('makes the same of the plan the engine works out as of the golden one, for every golden case', async () => {
    for (const c of fixtures.cases) {
      const plan = await assemblyPlan(c.design, c.options, c.settings && { ...MATERIALS_DEFAULTS, ...c.settings })
      expect(plan, c.name).toEqual(c.result)
      expect(joinery(plan), c.name).toEqual(joinery(c.result))
    }
  })

  it('can be had from the engine by the screens', () => {
    expect(engine.joinery).toBe(joinery)
    expect(engine.JOINERY_DEFAULTS).toBe(JOINERY_DEFAULTS)
  })
})