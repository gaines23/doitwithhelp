// The assembly plan with how each joint is made filled in. Which method a joint gets, where
// pocket holes go and what a rod hangs in are tested in methods, pockets and rods.
import { describe, expect, it } from 'vitest'
import { joinery, JOINERY_DEFAULTS } from './joinery.jsx'
import { assemblyPlan } from './index.jsx'
import { MATERIALS_DEFAULTS } from '../materials/index.js'
import * as engine from '../index.js'
import fixtures from '../fixtures/assembly.json'

const inches = (n) => n * 32   // stored units are 1/32 in

// An object without some of its fields.
const without = (object, ...keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)))

// A plan as it is before the joinery. The golden plans have their joinery in them, as
// assemblyPlan gives it, and this takes it out again so that the tests here see `joinery`
// put it in: the joints as joints.jsx gives them, with the wall screws of a rail, none of
// the fields the joinery adds, and the note that the joinery is not in the steps back
// where notcovered.jsx puts it, before the notes of the wall mounting.
const FIXINGS = { what: 'fixings', nodes: [], message: 'How the boards are joined to each other, and the screws for it, are not in these steps yet.' }
const WALL_NOTES = ['settings', 'no_shelf', 'studs', 'no_stud', 'in_way']
// The entries the joinery adds itself, in the order it adds them.
const OWN = ['opposed', 'no_room', 'covered', 'seam', 'on_seam', 'part_end']
const unjoined = (plan) => {
  const entries = plan.notCovered.filter((entry) => !OWN.includes(entry.what))
  const at = entries.findIndex((entry) => WALL_NOTES.includes(entry.what))
  return {
    ...without(plan, 'tools', 'hardware', 'toolList'),
    joints: plan.joints.map((joint) => ({ ...without(joint, 'holes', 'support'), method: null, tools: [] })),
    notCovered: plan.ready ? entries.toSpliced(at === -1 ? entries.length : at, 0, FIXINGS) : [],
  }
}

// The golden case whose name starts with these words: its design, the plan the engine
// makes from it as `joined`, and that plan before the joinery as `result`.
const golden = (start) => {
  const found = fixtures.cases.find((each) => each.name.startsWith(start))
  return { ...found, result: unjoined(found.result), joined: found.result }
}
const BALANCED = golden('Balanced at 72 x 96 x 24 in with drawers')
const OLD = golden('Balanced as saved before panels stood at the side walls, measured')
const STUDS = golden('Hanging with studs marked')
const TYPED = golden('Balanced as saved before panels stood at the side walls, with its space typed in')
const jointOf = (plan, id) => plan.joints.find((each) => each.id === id)

const POCKET = '1 1/4 in coarse-thread washer-head pocket-hole screw'
const PACKED = 'the screws packed with the sockets'
const PACKED_ONE = 'the screws packed with the socket'

// The starting settings with no hole moved: every pair of holes that face each other
// through a panel then stays where pocketHoles put it, and keeps its entry.
const UNMOVED = { ...JOINERY_DEFAULTS, pocketStagger: 0 }

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

describe('JOINERY_DEFAULTS', () => {
  it('has every setting of the pocket holes and of the rod supports', () => {
    expect(JOINERY_DEFAULTS).toEqual({ pocketScrew: POCKET, pocketEdge: 1, pocketSpacing: 6, pocketStagger: 0.25, supportScrews: 3, supportScrew: PACKED, supportScrewOne: PACKED_ONE })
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
    expect(jointOf(plan, 'rail-1.left>panel-3').holes).toEqual({ board: 'rail-1', end: 'left', face: 'front', from: 'bottom', at: [inches(1), inches(2.5)], screw: POCKET })
    // The other end of that rail faces Rail 2 through Panel 1, so its holes are moved: see below.
    expect(jointOf(plan, 'rail-1.right>panel-1').holes).toEqual({ board: 'rail-1', end: 'right', face: 'front', from: 'bottom', at: [inches(0.75), inches(2.25)], screw: POCKET })
    expect(plan.joints.filter((each) => each.holes !== null)).toHaveLength(20)
    expect(plan.joints.filter((each) => each.holes !== null).every((each) => each.method === 'pocket_screws')).toBe(true)
  })

  it('says which support each end of a rod hangs in, and names its screws', () => {
    const plan = joinery(BALANCED.result)
    expect(jointOf(plan, 'rod-1.left>panel-3').support).toEqual({ board: 'panel-3', face: 'right', support: 'closed', screws: 3, up: inches(80.5), out: inches(11), screw: PACKED })
    expect(jointOf(plan, 'rod-1.right>panel-1').support).toMatchObject({ board: 'panel-1', face: 'left', support: 'open', screw: PACKED })
    expect(plan.joints.filter((each) => each.support !== null)).toHaveLength(6)
    // Every rod of this plan hangs in two supports, so each names the screws of a pair.
    expect(plan.joints.filter((each) => each.support !== null).map((each) => each.support.screw)).toEqual(Array(6).fill(PACKED))
  })

  it('names the screws of a rod with one support for one socket, and those of a rod with two for the pair', () => {
    // In the plan saved before panels stood at the walls, each rod has an end at a bare
    // side wall, so each hangs in one support.
    const plan = joinery(OLD.result)
    const supports = plan.joints.filter((each) => each.support !== null)
    expect(supports.map((each) => [each.part, each.support.support, each.support.screw])).toEqual([
      ['rod-1', 'open', PACKED_ONE],
      ['rod-2', 'open', PACKED_ONE],
      ['rod-3', 'closed', PACKED_ONE],
    ])
    // Whichever a rod has, the other fields of its support are the same.
    expect(Object.keys(supports[0].support)).toEqual(Object.keys(jointOf(joinery(BALANCED.result), 'rod-1.left>panel-3').support))
    // Both wordings in every golden plan go by how many supports the rod has.
    let one = 0
    for (const c of fixtures.cases.filter((each) => each.result.ready)) {
      const made = joinery(c.result)
      for (const each of made.joints.filter((joint) => joint.support !== null)) {
        const count = made.joints.filter((joint) => joint.part === each.part && joint.support !== null).length
        expect(each.support.screw, `${c.name}, ${each.id}`).toBe(count === 1 ? PACKED_ONE : PACKED)
        if (count === 1) one += 1
      }
    }
    expect(one).toBe(3)
  })

  it('names the screws of one support as the pair\'s when the settings have no words for one', () => {
    const { supportScrewOne, ...older } = JOINERY_DEFAULTS
    expect(supportScrewOne).toBe(PACKED_ONE)
    const plan = joinery(OLD.result, older)
    expect(plan.joints.filter((each) => each.support !== null).map((each) => each.support.screw)).toEqual([PACKED, PACKED, PACKED])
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
    // It has nothing to add itself: the holes of the rails are moved apart. See below.
    expect(plan.notCovered.map((entry) => entry.what)).toEqual(['drawers', 'studs'])
    expect(plan.notCovered).toEqual(BALANCED.result.notCovered.filter((entry) => entry.what !== 'fixings'))
    // With the holes left where they were, what it adds, 'opposed', is last.
    expect(joinery(BALANCED.result, UNMOVED).notCovered.map((entry) => entry.what)).toEqual(['drawers', 'studs', 'opposed'])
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
    const settings = { ...JOINERY_DEFAULTS, pocketScrew: 'a pocket screw', pocketEdge: 2, supportScrews: 2, supportScrew: 'two screws', supportScrewOne: 'its screws' }
    const plan = joinery(BALANCED.result, settings)
    expect(jointOf(plan, 'shelf-1.left>panel-1').holes).toMatchObject({ at: [inches(2), inches(7), inches(12)], screw: 'a pocket screw' })
    expect(jointOf(plan, 'rod-1.left>panel-3').support).toMatchObject({ screws: 2, screw: 'two screws' })
    // A rod with one support takes the words for one.
    expect(jointOf(joinery(OLD.result, settings), 'rod-1.right>panel-1').support).toMatchObject({ screws: 2, screw: 'its screws' })
  })

  it('changes nothing in the plan it is given', () => {
    const before = freeze(structuredClone(BALANCED.result))
    const was = JSON.stringify(before)
    joinery(before)
    expect(JSON.stringify(before)).toBe(was)
  })

  it('is in the plan the engine works out, for every golden case: the same as it makes of that plan before the joinery', async () => {
    for (const c of fixtures.cases) {
      const plan = await assemblyPlan(c.design, c.options, c.settings && { ...MATERIALS_DEFAULTS, ...c.settings })
      expect(plan, c.name).toEqual(c.result)
      expect(without(plan, 'hardware', 'toolList'), c.name).toEqual(joinery(unjoined(c.result)))
    }
  })

  it('gives a plan that has its joinery back the same: no hole is moved twice, and an entry about screws that would meet is one and not two', () => {
    for (const c of fixtures.cases) {
      const once = joinery(unjoined(c.result))
      const twice = joinery(once)
      expect(twice, c.name).toEqual(once)
      expect(twice.notCovered.filter((entry) => entry.what === 'opposed'), c.name).toEqual([])
      // With no hole moved, every golden plan that is ready has such an entry: once.
      const kept = joinery(unjoined(c.result), UNMOVED)
      expect(joinery(kept, UNMOVED), c.name).toEqual(kept)
      expect(joinery(kept, UNMOVED).notCovered.filter((entry) => entry.what === 'opposed').length, c.name).toBe(c.result.ready ? 1 : 0)
      // The plan of assemblyPlan has been through already. It keeps its other fields.
      const start = JSON.stringify(c.result)
      expect(joinery(c.result), c.name).toEqual(c.result)
      expect(JSON.stringify(c.result), c.name).toBe(start)
    }
    // The joints are still each a new object, and the lists of tools their own.
    const again = joinery(BALANCED.joined)
    expect(again.joints[0]).not.toBe(BALANCED.joined.joints[0])
    expect(again.tools).not.toBe(BALANCED.joined.tools)
    // The holes that were moved are where they were moved to, however often it goes through.
    for (const plan of [again, joinery(again), joinery(joinery(again))]) {
      expect(jointOf(plan, 'rail-1.right>panel-1').holes.at).toEqual([inches(0.75), inches(2.25)])
      expect(jointOf(plan, 'rail-2.left>panel-1').holes.at).toEqual([inches(1.25), inches(2.75)])
    }
  })

  it('works a plan that has its joinery out again from its joints, by the settings it is given now', () => {
    // At 1 1/2 in from the edges a rail 3 1/2 in wide still has room for a hole, one in its middle.
    const plan = joinery(BALANCED.joined, { ...JOINERY_DEFAULTS, pocketScrew: 'a pocket screw', pocketEdge: 1.5 })
    expect(jointOf(plan, 'shelf-1.left>panel-1').holes).toMatchObject({ at: [inches(1.5), inches(7), inches(12.5)], screw: 'a pocket screw' })
    expect(jointOf(plan, 'rail-1.left>panel-3').holes).toMatchObject({ at: [inches(1.75)], screw: 'a pocket screw' })
    // The one hole at an end that faces another rail is moved from there, not from where
    // the plan had it.
    expect(jointOf(plan, 'rail-1.right>panel-1').holes.at).toEqual([inches(1.5)])
    expect(jointOf(plan, 'rail-2.left>panel-1').holes.at).toEqual([inches(2)])
    // At this edge distance two holes count as near within 3/4 in, and the move puts them
    // 1/2 in apart: the rails get the entry that the plan did not have.
    expect(plan).toEqual({ ...BALANCED.joined, joints: plan.joints, notCovered: plan.notCovered })
    expect(plan.notCovered.slice(0, -1)).toEqual(BALANCED.joined.notCovered)
    expect(plan.notCovered.at(-1)).toMatchObject({ what: 'opposed', nodes: ['rail-2', 'rail-3'] })
    // An entry about screws that would meet is replaced, not kept: with the second rail of
    // the Hanging closet gone, no two boards end on the two faces of one panel.
    const hanging = joinery(golden('Hanging at 72 x 96 x 24 in').joined, UNMOVED)
    expect(hanging.notCovered.map((entry) => entry.what)).toEqual(['studs', 'opposed'])
    // And it goes when the holes are moved apart after all.
    expect(joinery(hanging).notCovered.map((entry) => entry.what)).toEqual(['studs'])
    const lone = {
      ...hanging,
      nodes: hanging.nodes.filter((node) => node.id !== 'rail-2'),
      joints: hanging.joints.filter((joint) => joint.part !== 'rail-2' && joint.to !== 'rail-2'),
      steps: hanging.steps.filter((step) => step.part !== 'rail-2').map((step) => ({ ...step, joints: step.joints.filter((id) => !id.includes('rail-2')) })),
    }
    expect(joinery(lone, UNMOVED).notCovered.map((entry) => entry.what)).toEqual(['studs'])
  })

  it('can be had from the engine by the screens', () => {
    expect(engine.joinery).toBe(joinery)
    expect(engine.JOINERY_DEFAULTS).toBe(JOINERY_DEFAULTS)
  })
})

describe('pocket holes that face each other through a panel', () => {
  const OPPOSED = 'The screws at an end of this board go into a board close to the screws of the board on its other side, and the two could meet inside it. These steps could not put the holes at that end clear of the others. Move them along the edge before you drill, until they are clear. How far to move them is not in these steps yet.'
  const HANGING = golden('Hanging at 72 x 96 x 24 in')
  const opposedOf = (plan) => plan.notCovered.find((entry) => entry.what === 'opposed')
  const atOf = (plan, id) => jointOf(plan, id).holes.at
  // Where the holes of a joint are, up from the floor or out from the back wall.
  const inRoom = (plan, id) => {
    const joint = jointOf(plan, id)
    const { box } = plan.nodes.find((node) => node.id === joint.holes.board)
    return joint.holes.at.map((along) => (joint.holes.from === 'back' ? box.z0 : box.y0) + along)
  }
  // The golden plan for Balanced with a second shelf at the height of Shelf 1, between
  // Panel 3 and Panel 1: it ends on the other face of Panel 1. `change` changes its node.
  const withTwin = (change = (node) => node) => {
    const plan = BALANCED.result
    const shelf = plan.nodes.find((node) => node.id === 'shelf-1')
    const left = plan.nodes.find((node) => node.id === 'panel-3')
    const middle = plan.nodes.find((node) => node.id === 'panel-1')
    const twin = change({ ...shelf, id: 'shelf-9', label: 'Shelf 9', parts: ['shelf-9'], box: { ...shelf.box, x0: left.box.x1, x1: middle.box.x0 }, length: middle.box.x0 - left.box.x1 })
    const joint = (end, to) => ({ id: `shelf-9.${end}>${to}`, kind: 'end_on_face', part: 'shelf-9', to, ground: null, end, method: null, tools: [] })
    return {
      ...plan,
      nodes: [...plan.nodes, twin],
      joints: [...plan.joints, joint('left', 'panel-3'), joint('right', 'panel-1')],
      steps: [...plan.steps, { part: 'shelf-9', phase: 'shelves', joints: ['shelf-9.left>panel-3', 'shelf-9.right>panel-1'], after: ['panel-3', 'panel-1'] }],
    }
  }
  // The golden Hanging closet with its second rail hung `by` lower than the first.
  const lowered = (by, settings) => {
    const plan = HANGING.result
    const nodes = plan.nodes.map((node) => (node.id === 'rail-2' ? { ...node, box: { ...node.box, y0: node.box.y0 - by, y1: node.box.y1 - by } } : node))
    return joinery({ ...plan, nodes }, settings)
  }

  it('moves the holes of the two rails at each middle panel apart: toward the bottom edge on its left face, away from it on its right face', () => {
    // Rail 1 and Rail 2 end on the two faces of Panel 1, at one height, and so do Rail 2
    // and Rail 3 on Panel 2. Left where pocketHoles puts them, their holes share a place.
    const unmoved = joinery(BALANCED.result, UNMOVED)
    expect(inRoom(unmoved, 'rail-1.right>panel-1')).toEqual(inRoom(unmoved, 'rail-2.left>panel-1'))
    expect(inRoom(unmoved, 'rail-2.right>panel-2')).toEqual(inRoom(unmoved, 'rail-3.left>panel-2'))
    const plan = joinery(BALANCED.result)
    // The right end of a rail is on the left face of its panel: 1/4 in toward the bottom edge.
    expect(atOf(plan, 'rail-1.right>panel-1')).toEqual([inches(0.75), inches(2.25)])
    expect(atOf(plan, 'rail-2.right>panel-2')).toEqual([inches(0.75), inches(2.25)])
    // The left end of a rail is on the right face of its panel: 1/4 in away from it.
    expect(atOf(plan, 'rail-2.left>panel-1')).toEqual([inches(1.25), inches(2.75)])
    expect(atOf(plan, 'rail-3.left>panel-2')).toEqual([inches(1.25), inches(2.75)])
    // So the screws that face each other are 1/2 in apart, and no two share a place.
    for (const [a, b] of [['rail-1.right>panel-1', 'rail-2.left>panel-1'], ['rail-2.right>panel-2', 'rail-3.left>panel-2']]) {
      expect(inRoom(plan, b).map((at, i) => at - inRoom(plan, a)[i])).toEqual([inches(0.5), inches(0.5)])
      expect(inRoom(plan, a).filter((at) => inRoom(plan, b).includes(at))).toEqual([])
    }
    // Rail 2 is between two panels, and its two ends are drilled differently.
    expect(atOf(plan, 'rail-2.left>panel-1')).not.toEqual(atOf(plan, 'rail-2.right>panel-2'))
    // Nothing is left to say about them.
    expect(opposedOf(plan)).toBeUndefined()
  })

  it('moves no hole at an end that faces no other board', () => {
    const plan = joinery(BALANCED.result)
    // The outer ends of Rail 1 and Rail 3 are on the panels at the side walls.
    expect(atOf(plan, 'rail-1.left>panel-3')).toEqual([inches(1), inches(2.5)])
    expect(atOf(plan, 'rail-3.right>panel-4')).toEqual([inches(1), inches(2.5)])
    // No shelf of the tower has a shelf at its height on the other face of its panels, and
    // the toe kick has that face of its panels to itself too.
    for (const joint of plan.joints.filter((each) => each.holes !== null && each.kind === 'end_on_face' && !each.part.startsWith('rail'))) {
      expect(joint.holes.at, joint.id).toEqual(joint.part.startsWith('kick') ? [inches(1), inches(2.5)] : [inches(1), inches(7), inches(13)])
    }
    // The holes at the top of a panel are for the shelf on it: they face nothing.
    for (const joint of plan.joints.filter((each) => each.holes?.end === 'top')) expect(joint.holes.at, joint.id).toEqual([inches(1), inches(7), inches(13)])
    // The Hanging closet has one such pair of rails, at its middle panel.
    const hanging = joinery(HANGING.result)
    expect(hanging.joints.filter((each) => each.holes !== null && each.part.startsWith('rail')).map((each) => [each.id, each.holes.at])).toEqual([
      ['rail-1.right>panel-1', [inches(0.75), inches(2.25)]],
      ['rail-1.left>panel-2', [inches(1), inches(2.5)]],
      ['rail-2.left>panel-1', [inches(1.25), inches(2.75)]],
      ['rail-2.right>panel-3', [inches(1), inches(2.5)]],
    ])
    expect(opposedOf(hanging)).toBeUndefined()
  })

  it('moves the holes of a shelf that has a shelf at its height on the other face of a panel, at that end only', () => {
    const plan = joinery(withTwin())
    // Shelf 9 is on the left face of Panel 1 and Shelf 1 on its right face.
    expect(atOf(plan, 'shelf-9.right>panel-1')).toEqual([inches(0.75), inches(6.75), inches(12.75)])
    expect(atOf(plan, 'shelf-1.left>panel-1')).toEqual([inches(1.25), inches(7.25), inches(13.25)])
    // The other end of each faces nothing.
    expect(atOf(plan, 'shelf-9.left>panel-3')).toEqual([inches(1), inches(7), inches(13)])
    expect(atOf(plan, 'shelf-1.right>panel-2')).toEqual([inches(1), inches(7), inches(13)])
    expect(opposedOf(plan)).toBeUndefined()
    // Left unmoved, the later of the two would be named with the rails.
    expect(opposedOf(joinery(withTwin(), UNMOVED)).nodes).toEqual(['rail-2', 'rail-3', 'shelf-9'])
    // Moved up by its own thickness and more, it shares no height with Shelf 1: neither is moved.
    const higher = joinery(withTwin((node) => ({ ...node, box: { ...node.box, y0: node.box.y0 + inches(2), y1: node.box.y1 + inches(2) } })))
    expect(atOf(higher, 'shelf-9.right>panel-1')).toEqual([inches(1), inches(7), inches(13)])
    expect(atOf(higher, 'shelf-1.left>panel-1')).toEqual([inches(1), inches(7), inches(13)])
    expect(opposedOf(joinery(withTwin((node) => ({ ...node, box: { ...node.box, y0: node.box.y0 + inches(2), y1: node.box.y1 + inches(2) } })), UNMOVED)).nodes).toEqual(['rail-2', 'rail-3'])
  })

  it('moves no hole of a board whose holes are half an inch or more from the other board\'s along the panel', () => {
    const rails = (plan) => [atOf(plan, 'rail-1.right>panel-1'), atOf(plan, 'rail-2.left>panel-1')]
    const apart = [[inches(1), inches(2.5)], [inches(1), inches(2.5)]]
    // Half an inch lower, every hole of the second rail is half an inch or more from every
    // hole of the first.
    expect(rails(lowered(inches(0.5)))).toEqual(apart)
    expect(rails(lowered(inches(0.75)))).toEqual(apart)
    // A whole rail lower, the two share no height at the panel at all.
    expect(rails(lowered(inches(4)))).toEqual(apart)
    for (const by of [inches(0.5), inches(0.75), inches(4)]) expect(opposedOf(lowered(by)), `${by}`).toBeUndefined()
    // Any nearer than half an inch, the two ends are moved: by the face each is on when
    // they are at one place, and the other way round when the second rail is the lower one.
    expect(rails(lowered(0))).toEqual([[inches(0.75), inches(2.25)], [inches(1.25), inches(2.75)]])
    for (const by of [inches(0.25), inches(0.5) - 1]) expect(rails(lowered(by)), `${by}`).toEqual([[inches(1.25), inches(2.75)], [inches(0.75), inches(2.25)]])
    for (const by of [0, inches(0.25), inches(0.5) - 1]) expect(opposedOf(lowered(by)), `${by}`).toBeUndefined()
  })

  it('moves a pair the other way round when the move by its faces would not put it clear', () => {
    // The second rail a quarter of an inch lower than the first. Moved by the face each is
    // on, its holes would go up and the first rail's down, past each other, and they would
    // be a quarter of an inch apart again. So each goes the other way, and they are clear.
    const plan = lowered(inches(0.25))
    expect(inRoom(plan, 'rail-1.right>panel-1').map((at, i) => at - inRoom(plan, 'rail-2.left>panel-1')[i])).toEqual([inches(0.75), inches(0.75)])
    expect(opposedOf(plan)).toBeUndefined()
    // A quarter of an inch higher, the move by the faces takes them further apart.
    const higher = lowered(-inches(0.25))
    expect(inRoom(higher, 'rail-2.left>panel-1')[0] - inRoom(higher, 'rail-1.right>panel-1')[0]).toBe(inches(0.75))
    expect(opposedOf(higher)).toBeUndefined()
  })

  it('turns a pair of shelves whose middle holes the move by their faces would put at one place', () => {
    // A twin of Shelf 1 on the other face of Panel 1 that starts 1 in from the back wall:
    // its holes are 2, 7 1/2 and 13 in from the wall, and only the last faces a hole of
    // Shelf 1. Moved by their faces, the two middle holes would both be at 7 1/4 in.
    const forward = (node) => ({ ...node, box: { ...node.box, z0: node.box.z0 + inches(1) }, width: node.width - inches(1) })
    expect(inRoom(joinery(withTwin(forward), UNMOVED), 'shelf-9.right>panel-1')).toEqual([inches(2), inches(7.5), inches(13)])
    const plan = joinery(withTwin(forward))
    expect(inRoom(plan, 'shelf-9.right>panel-1')).toEqual([inches(2.25), inches(7.75), inches(13.25)])
    expect(inRoom(plan, 'shelf-1.left>panel-1')).toEqual([inches(0.75), inches(6.75), inches(12.75)])
    expect(opposedOf(plan)).toBeUndefined()
  })

  it('keeps the entry for a pair that is still too near whichever way it is moved, and names the board that goes up later', () => {
    // Moved by an eighth of an inch each, two holes at one place end up a quarter of an
    // inch apart either way round. They stay as the move by their faces put them.
    const plan = joinery(HANGING.result, { ...JOINERY_DEFAULTS, pocketStagger: 0.125 })
    expect(atOf(plan, 'rail-1.right>panel-1')).toEqual([inches(0.875), inches(2.375)])
    expect(atOf(plan, 'rail-2.left>panel-1')).toEqual([inches(1.125), inches(2.625)])
    expect(opposedOf(plan)).toEqual({ what: 'opposed', nodes: ['rail-2'], message: OPPOSED })
    // Rail 2 goes up after Rail 1.
    expect(plan.steps.map((step) => step.part).filter((part) => part.startsWith('rail'))).toEqual(['rail-1', 'rail-2'])
    // The words say what is true of such a pair: they are whole sentences with no number,
    // and they name neither a panel nor a shelf, since either can be the board between.
    expect(OPPOSED).toMatch(/^[A-Z][^0-9]*not in these steps yet\.$/)
    expect(OPPOSED).not.toMatch(/panel|shelf/i)
  })

  it('never moves a hole to less than half the edge distance from an end of its joint: that end is left as it was', () => {
    const rails = (plan) => [atOf(plan, 'rail-1.right>panel-1'), atOf(plan, 'rail-2.left>panel-1')]
    // Moved by 1/2 in, the end holes are 1/2 in from the edges of a rail 3 1/2 in wide:
    // just half of the 1 in edge distance.
    const most = joinery(HANGING.result, { ...JOINERY_DEFAULTS, pocketStagger: 0.5 })
    expect(rails(most)).toEqual([[inches(0.5), inches(2)], [inches(1.5), inches(3)]])
    expect(opposedOf(most)).toBeUndefined()
    // Moved by any more they would be nearer the edge than that, so neither end is moved,
    // and the two rails keep their entry.
    const over = joinery(HANGING.result, { ...JOINERY_DEFAULTS, pocketStagger: 0.5 + 1 / 32 })
    expect(rails(over)).toEqual([[inches(1), inches(2.5)], [inches(1), inches(2.5)]])
    expect(opposedOf(over)).toEqual({ what: 'opposed', nodes: ['rail-2'], message: OPPOSED })
    // Each end goes by its own joint. The second rail 1 in higher shares 2 1/2 in with the
    // panel, and has one hole in the middle of that, 1 1/4 in from both of its ends. The
    // two holes of the first rail cannot be moved by 5/8 in either way: one of them would
    // be 3/8 in from an edge. The hole of the second can, and moved up it would be 3/8 in
    // from the first rail's upper hole. So it is moved down, 5/8 in clear of both.
    const mixed = lowered(-inches(1), { ...JOINERY_DEFAULTS, pocketStagger: 0.625 })
    expect(rails(mixed)).toEqual([[inches(1), inches(2.5)], [inches(0.625)]])
    expect(opposedOf(mixed)).toBeUndefined()
    expect(rails(lowered(-inches(1), UNMOVED))).toEqual([[inches(1), inches(2.5)], [inches(1.25)]])
  })

  it('moves the holes of every pair a board is in once, whatever the order of the joints', () => {
    const plan = joinery(BALANCED.result)
    const turned = joinery({ ...BALANCED.result, joints: BALANCED.result.joints.toReversed() })
    for (const joint of plan.joints) expect(jointOf(turned, joint.id), joint.id).toEqual(joint)
  })

  it('has no such entry for a design with one board at each panel face, or a plan that is not ready', () => {
    // The golden Hanging closet without its second rail: the first keeps its holes.
    const plan = HANGING.result
    const without = { ...plan, nodes: plan.nodes.filter((node) => node.id !== 'rail-2'), joints: plan.joints.filter((joint) => joint.part !== 'rail-2' && joint.to !== 'rail-2'), steps: plan.steps.filter((step) => step.part !== 'rail-2').map((step) => ({ ...step, joints: step.joints.filter((id) => !id.includes('rail-2')) })) }
    expect(opposedOf(joinery(without, UNMOVED))).toBeUndefined()
    expect(atOf(joinery(without), 'rail-1.right>panel-1')).toEqual([inches(1), inches(2.5)])
    expect(opposedOf(joinery(TYPED.result))).toBeUndefined()
    expect(opposedOf(joinery(TYPED.result, UNMOVED))).toBeUndefined()
  })

  it('leaves no such entry in any golden plan, and no two facing holes nearer than half an inch', () => {
    for (const each of fixtures.cases) {
      expect(opposedOf(each.result), each.name).toBeUndefined()
      const ends = each.result.joints.filter((joint) => joint.kind === 'end_on_face' && joint.holes !== null)
      for (const a of ends) {
        for (const b of ends.filter((other) => other.to === a.to && other.end !== a.end && other.holes.from === a.holes.from)) {
          const [boxA, boxB] = [a, b].map((joint) => each.result.nodes.find((node) => node.id === joint.part).box)
          const across = a.holes.from === 'back' ? 'y' : 'z'
          if (Math.min(boxA[`${across}1`], boxB[`${across}1`]) <= Math.max(boxA[`${across}0`], boxB[`${across}0`])) continue
          for (const at of inRoom(each.result, a.id)) for (const other of inRoom(each.result, b.id)) expect(Math.abs(at - other), `${each.name} ${a.id} ${b.id}`).toBeGreaterThanOrEqual(inches(0.5))
        }
      }
    }
    // The golden Shelving closet has a pair of shelves at every height of its two towers.
    const shelving = golden('Shelving at 72 x 96 x 24 in').joined
    expect(atOf(shelving, 'shelf-1.right>panel-2')).toEqual([inches(0.75), inches(6.75), inches(12.75)])
    expect(atOf(shelving, 'shelf-2.left>panel-2')).toEqual([inches(1.25), inches(7.25), inches(13.25)])
    expect(atOf(shelving, 'shelf-1.left>panel-1')).toEqual([inches(1), inches(7), inches(13)])
    expect(atOf(shelving, 'shelf-2.right>panel-4')).toEqual([inches(1), inches(7), inches(13)])
    expect(shelving.joints.filter((joint) => joint.part.startsWith('shelf') && joint.holes?.at[0] === inches(0.75))).toHaveLength(6)
    expect(shelving.joints.filter((joint) => joint.part.startsWith('shelf') && joint.holes?.at[0] === inches(1.25))).toHaveLength(6)
  })

  it('names only real boards, each once, in the order of the nodes, last, for every golden plan with no hole moved', () => {
    // Each plan before the joinery, and as the engine gives it, with the joinery in it.
    let entries = 0
    for (const each of fixtures.cases) for (const given of [unjoined(each.result), each.result]) {
      const plan = joinery(given, UNMOVED)
      const entry = opposedOf(plan)
      if (!entry) continue
      entries++
      const ids = plan.nodes.map((node) => node.id)
      expect(new Set(entry.nodes).size, each.name).toBe(entry.nodes.length)
      expect(entry.nodes).toEqual(ids.filter((id) => entry.nodes.includes(id)))
      // The other entries of the joinery come after it.
      expect(plan.notCovered.filter((other) => OWN.includes(other.what))[0]).toBe(entry)
      expect(plan.notCovered.filter((other) => other.what === 'opposed')).toHaveLength(1)
    }
    // Every golden plan that is ready has a pair of rails at a middle panel.
    expect(entries).toBe(2 * fixtures.cases.filter((each) => each.result.ready).length)
  })
})

// A plan made by hand from the golden plan for Balanced, before the joinery: `change` is
// given each node and gives back the node to use. The joints and the steps are the golden
// plan's own.
const moved = (plan, change) => ({ ...plan, nodes: plan.nodes.map((node) => change(node) ?? node) })
// A node with some edges of its box changed.
const boxed = (node, edges) => ({ ...node, box: { ...node.box, ...edges } })
const entryOf = (plan, what) => plan.notCovered.find((entry) => entry.what === what)
const whatsOf = (plan) => plan.notCovered.map((entry) => entry.what)

// The plan the engine makes for these stored parts in the space of the golden Hanging
// closet: 72 x 96 x 24 in, measured, with no stud marked.
const planOf = (parts, settings) => assemblyPlan({ zone: golden('Hanging at 72 x 96 x 24 in').design.zone, parts }, {}, settings)
// A panel as high as the stock ones, and a top shelf, which lies on such panels.
const panelAt = (id, x, d = 448) => ({ id, type: 'panel', x, h: 2664, z: 0, d })
const topShelf = (id, x0, x1, d = 448) => ({ id, type: 'shelf', x0, x1, y: 2688, z: 0, d, contents: 'bins' })
// A panel at each side wall and one in the middle, under one top shelf.
const FRAME = [panelAt('panel-1', 0), panelAt('panel-2', 1140), panelAt('panel-3', 2280), topShelf('shelf-1', 0, 2304)]
// The top shelf in two halves that meet over the middle of Panel 1, the right half `d`
// deep, and a divider standing on them with its left face `x` from the left wall: at
// 1140 it stands right over the panel, on the line where the halves meet.
const onLine = (d, x = 1140) => [panelAt('panel-1', 1140), topShelf('shelf-1', 0, 1152), topShelf('shelf-2', 1152, 2304, d), { id: 'divider-1', type: 'divider', x, y0: 2688, h: 384, z: 0, d: 432 }]

describe('pocket holes that face each other through a shelf', () => {
  const SPLIT = golden('Balanced with the top drawer split side by side')
  const opposedOf = (plan) => plan.notCovered.find((entry) => entry.what === 'opposed')
  const atOf = (plan, id) => jointOf(plan, id).holes.at
  // The golden closet whose Divider 1 hangs under Shelf 1, with a second divider standing
  // on Shelf 1 and under Shelf 2. `x` is how far its left face is from the left wall:
  // Divider 1's is 1252.
  const stacked = (x = 1252) => assemblyPlan({ ...SPLIT.design, parts: [...SPLIT.design.parts, { id: 'divider-2', type: 'divider', x, y0: 1152, h: 360, z: 0, d: 424 }] })

  it('moves apart the holes of a board that stands on a shelf and of the board under it at the same place', async () => {
    const plan = await stacked()
    expect(plan.ready).toBe(true)
    // Left where pocketHoles puts them, the screws up from Divider 1 and down from
    // Divider 2 go into Shelf 1 at the same three places.
    const unmoved = joinery(plan, UNMOVED)
    expect(atOf(unmoved, 'shelf-1>divider-1')).toEqual(atOf(unmoved, 'divider-2>shelf-1'))
    expect(jointOf(unmoved, 'shelf-1>divider-1').holes).toMatchObject({ board: 'divider-1', end: 'top', from: 'back' })
    expect(jointOf(unmoved, 'divider-2>shelf-1').holes).toMatchObject({ board: 'divider-2', end: 'bottom', from: 'back' })
    // The board that goes up later is the one told.
    expect(opposedOf(unmoved).nodes).toEqual(['divider-2', 'rail-2', 'rail-3'])
    expect(plan.steps.map((step) => step.part).filter((part) => part.startsWith('divider'))).toEqual(['divider-1', 'divider-2'])
    // Moved, the one under the shelf goes toward the back edge and the one on it away.
    expect(atOf(plan, 'shelf-1>divider-1')).toEqual(atOf(unmoved, 'shelf-1>divider-1').map((at) => at - inches(0.25)))
    expect(atOf(plan, 'divider-2>shelf-1')).toEqual(atOf(unmoved, 'divider-2>shelf-1').map((at) => at + inches(0.25)))
    expect(opposedOf(plan)).toBeUndefined()
    // The holes at the top of Divider 2, for Shelf 2, face nothing.
    expect(atOf(plan, 'shelf-2>divider-2')).toEqual(atOf(unmoved, 'shelf-2>divider-2'))
    // Twice gives the same.
    expect(joinery(plan)).toEqual(plan)
  })

  it('never moves a hole of a standing board to less than half the edge distance from an end of its joint', async () => {
    const plan = await stacked()
    const unmoved = joinery(plan, UNMOVED)
    // Moved by 1/2 in, the end holes are just 1/2 in from the back edge and from the front.
    const most = joinery(plan, { ...JOINERY_DEFAULTS, pocketStagger: 0.5 })
    expect(atOf(most, 'shelf-1>divider-1')[0]).toBe(inches(0.5))
    expect(atOf(most, 'divider-2>shelf-1').at(-1)).toBe(424 - inches(0.5))
    expect(opposedOf(most)).toBeUndefined()
    // Moved by any more they would be nearer than that, so neither is moved, and the
    // later of the two keeps its entry. So do the rails, which have no room for it either.
    const over = joinery(plan, { ...JOINERY_DEFAULTS, pocketStagger: 0.5 + 1 / 32 })
    expect(atOf(over, 'shelf-1>divider-1')).toEqual(atOf(unmoved, 'shelf-1>divider-1'))
    expect(atOf(over, 'divider-2>shelf-1')).toEqual(atOf(unmoved, 'divider-2>shelf-1'))
    expect(opposedOf(over).nodes).toEqual(['divider-2', 'rail-2', 'rail-3'])
  })

  it('moves neither when the two are at different places from wall to wall', async () => {
    // Divider 2 one board's thickness to the right: the two share none of the shelf.
    const plan = await stacked(1252 + 24)
    expect(plan.ready).toBe(true)
    const unmoved = joinery(plan, UNMOVED)
    expect(atOf(plan, 'shelf-1>divider-1')).toEqual(atOf(unmoved, 'shelf-1>divider-1'))
    expect(atOf(plan, 'divider-2>shelf-1')).toEqual(atOf(unmoved, 'divider-2>shelf-1'))
    expect(opposedOf(unmoved).nodes).toEqual(['rail-2', 'rail-3'])
    // Overlapping by any of their thickness, they are moved.
    const over = await stacked(1252 + 23)
    expect(atOf(over, 'divider-2>shelf-1')).not.toEqual(atOf(joinery(over, UNMOVED), 'divider-2>shelf-1'))
  })

  it('does not pair the screws up into a shelf with those of a board at its end, or of a shelf beside it', async () => {
    // The ends of Shelf 1 are screwed to the panels from its underside, and the panels are
    // screwed up into the top shelf: neither is a pair through a shelf.
    const plan = joinery((await stacked()), UNMOVED)
    expect(opposedOf(plan).nodes).toEqual(['divider-2', 'rail-2', 'rail-3'])
    expect(opposedOf(joinery(SPLIT.result, UNMOVED)).nodes).toEqual(['rail-2', 'rail-3'])
  })
})

describe('a hole at the top of a panel, where a rail ends on the face it is drilled in', () => {
  const opposedOf = (plan) => plan.notCovered.find((entry) => entry.what === 'opposed')
  const atOf = (plan, id) => jointOf(plan, id).holes.at
  // A divider standing on the top shelf right over a panel, as deep as the shelf. `x` is
  // how far its left face is from the left wall.
  const over = (x) => [...FRAME, { id: 'divider-1', type: 'divider', x, y0: 2688, h: 300, z: 0, d: 448 }]
  // That plan with the box of Rail 1 changed, through the joinery again.
  const railed = (plan, edges) => joinery({ ...plan, nodes: plan.nodes.map((node) => (node.id === 'rail-1' ? boxed(node, edges) : node)) })

  it('is not moved to the front face of that rail: the pair is moved the other way round', async () => {
    const plan = await planOf(over(1140))
    expect(plan.ready).toBe(true)
    // Panel 2 is drilled at its top in its left face, for the shelf. Rail 1 ends on that
    // face right under the shelf, 3/4 in thick, and goes up before the shelf does.
    expect(jointOf(plan, 'shelf-1>panel-2').holes).toMatchObject({ board: 'panel-2', end: 'top', face: 'left', from: 'back' })
    expect(plan.nodes.find((node) => node.id === 'rail-1').box).toEqual({ x0: 24, x1: 1140, y0: 2552, y1: 2664, z0: 0, z1: 24 })
    expect(plan.steps.map((step) => step.part)).toEqual(['panel-1', 'panel-2', 'rail-1', 'panel-3', 'rail-2', 'shelf-1', 'divider-1'])
    // Left where pocketHoles puts them, the screws up from the panel and down from the
    // divider go into the shelf at the same places.
    const unmoved = joinery(plan, UNMOVED)
    expect(atOf(unmoved, 'shelf-1>panel-2')).toEqual([32, 224, 416])
    expect(atOf(unmoved, 'divider-1>shelf-1')).toEqual([32, 224, 416])
    // Moved by its side of the shelf, the first hole of the panel would be 3/4 in from the
    // back wall, at the front face of the rail. So the panel's go away from the back
    // edge and the divider's toward it, and nothing is left to say.
    expect(atOf(plan, 'shelf-1>panel-2')).toEqual([40, 232, 424])
    expect(atOf(plan, 'divider-1>shelf-1')).toEqual([24, 216, 408])
    expect(whatsOf(plan)).toEqual(['studs'])
    expect(joinery(plan)).toEqual(plan)
  })

  it('goes by the face the holes are in, at a panel at either side wall', async () => {
    // The panel at the left wall is drilled in its right face, where Rail 1 starts.
    const left = await planOf(over(0))
    expect(jointOf(left, 'shelf-1>panel-1').holes).toMatchObject({ face: 'right', at: [40, 232, 424] })
    expect(atOf(left, 'divider-1>shelf-1')).toEqual([24, 216, 408])
    // The panel at the right wall is drilled in its left face, where Rail 2 ends.
    const right = await planOf(over(2280))
    expect(jointOf(right, 'shelf-1>panel-3').holes).toMatchObject({ face: 'left', at: [40, 232, 424] })
    expect(atOf(right, 'divider-1>shelf-1')).toEqual([24, 216, 408])
    for (const plan of [left, right]) expect(opposedOf(plan)).toBeUndefined()
  })

  it('is still moved toward the back edge where no board on that face would cover it', async () => {
    const plan = await planOf(over(1140))
    const byFaces = (made) => [atOf(made, 'shelf-1>panel-2'), atOf(made, 'divider-1>shelf-1')]
    // A rail 1/32 in thinner: the hole 3/4 in from the back wall is in front of it.
    expect(byFaces(railed(plan, { z1: 23 }))).toEqual([[24, 216, 408], [40, 232, 424]])
    expect(byFaces(railed(plan, { z1: 24 }))).toEqual([[40, 232, 424], [24, 216, 408]])
    // A board of that thickness that starts 1/32 in in front of the hole is not over it.
    expect(byFaces(railed(plan, { z0: 25, z1: 49 }))).toEqual([[24, 216, 408], [40, 232, 424]])
    // Only a rail on the face that is drilled counts: without Rail 1, Rail 2 still ends on
    // the right face of the panel.
    const lone = {
      ...plan,
      nodes: plan.nodes.filter((node) => node.id !== 'rail-1'),
      joints: plan.joints.filter((joint) => joint.part !== 'rail-1' && joint.to !== 'rail-1'),
      steps: plan.steps.filter((step) => step.part !== 'rail-1').map((step) => ({ ...step, joints: step.joints.filter((id) => !id.includes('rail-1')), after: step.after.filter((id) => id !== 'rail-1') })),
    }
    expect(lone.nodes.find((node) => node.id === 'rail-2').box).toMatchObject({ x0: 1164, y1: 2664, z0: 0, z1: 24 })
    expect(byFaces(joinery(lone))).toEqual([[24, 216, 408], [40, 232, 424]])
    // With the holes 1/32 in further from the edges, the first one is moved to 25/32 in
    // from the back wall, just clear of the rail.
    const further = await planOf(over(1140), { ...MATERIALS_DEFAULTS, pocketEdge: 33 / 32 })
    expect(byFaces(further)).toEqual([[25, 216, 407], [41, 232, 423]])
    // Only a board whose top is at the top of the panel counts. A shelf that ends on the
    // drilled face lower down is not in the way of a hole at the top.
    const shelfAt = (id, y1) => ({ ...plan.nodes.find((node) => node.id === 'shelf-1'), id, label: id, parts: [id], box: { x0: 24, x1: 1140, y0: y1 - 24, y1, z0: 0, z1: 448 } })
    const thin = plan.nodes.map((node) => (node.id === 'rail-1' ? boxed(node, { z1: 23 }) : node))
    expect(byFaces(joinery({ ...plan, nodes: [...thin, shelfAt('shelf-7', 1152)] }))).toEqual([[24, 216, 408], [40, 232, 424]])
    // And only holes at a top end are held back. A shelf that ends on the left face of
    // the divider with its top at the divider's top leaves the holes at the bottom of the
    // divider free to move: they are 3/4 in from the back wall, as without that shelf.
    const high = joinery({ ...plan, nodes: [...plan.nodes, shelfAt('shelf-8', 2988)] })
    expect(jointOf(high, 'divider-1>shelf-1').holes).toMatchObject({ end: 'bottom', at: [24, 216, 408] })
    expect(byFaces(high)).toEqual(byFaces(plan))
  })

  it('keeps the entry when neither way round is clear, with the holes of the panel left where they were', async () => {
    // A rail 1 1/4 in thick would cover the first hole of the panel moved either way. The
    // panel keeps its holes, the divider's are moved, and the two are 1/4 in apart.
    const plan = railed(await planOf(over(1140)), { z1: 40 })
    expect(atOf(plan, 'shelf-1>panel-2')).toEqual([32, 224, 416])
    expect(atOf(plan, 'divider-1>shelf-1')).toEqual([40, 232, 424])
    expect(opposedOf(plan).nodes).toEqual(['divider-1'])
    // 1/32 in thinner, the move away from the back edge is clear of it.
    expect(atOf(railed(await planOf(over(1140)), { z1: 39 }), 'shelf-1>panel-2')).toEqual([40, 232, 424])
  })
})

describe('pocket holes of a toe kick and of a shelf that face each other through a panel', () => {
  const opposedOf = (plan) => plan.notCovered.find((entry) => entry.what === 'opposed')
  const atOf = (plan, id) => jointOf(plan, id).holes.at
  // A toe kick on the left face of the middle panel, 11 5/8 in out from the back wall, and
  // a shelf `d` deep on its right face with its top `y` from the floor.
  const faced = (y, d = 416) => [...FRAME, { id: 'kick-1', type: 'kick', x0: 24, x1: 1140, h: 112, z: 372 }, { id: 'shelf-2', type: 'shelf', x0: 1164, x1: 2280, y, z: 0, d, contents: 'bins' }]
  const ends = (plan) => [atOf(plan, 'kick-1.right>panel-2'), atOf(plan, 'shelf-2.left>panel-2')]

  it('moves the two apart, each along its own edge', async () => {
    // The upper hole of the toe kick is 2 1/2 in up, in the middle of a board 11 5/8 to
    // 12 3/8 in out: 12 in out. The last hole of the shelf is 12 in out, in the middle of
    // a board 2 1/2 to 3 1/4 in up. So the two screws are 3/8 in apart up and down, and at
    // one place from back to front.
    const unmoved = await planOf(faced(104), { ...MATERIALS_DEFAULTS, pocketStagger: 0 })
    expect(unmoved.ready).toBe(true)
    expect(jointOf(unmoved, 'kick-1.right>panel-2').holes).toMatchObject({ from: 'bottom', at: [32, 80] })
    expect(jointOf(unmoved, 'shelf-2.left>panel-2').holes).toMatchObject({ from: 'back', at: [32, 208, 384] })
    expect(unmoved.nodes.filter((node) => ['shelf-2', 'kick-1'].includes(node.id)).map((node) => [node.box.y0, node.box.y1, node.box.z0, node.box.z1])).toEqual([[80, 104, 0, 416], [0, 112, 372, 396]])
    // The shelf goes up after the toe kick, so it is the one told, with the second rail.
    expect(opposedOf(unmoved).nodes).toEqual(['shelf-2', 'rail-2'])
    // Moved, the toe kick's go down toward its bottom edge and the shelf's away from its
    // back edge, and the two screws are 5/8 in apart up and down.
    const plan = await planOf(faced(104))
    expect(ends(plan)).toEqual([[24, 72], [40, 216, 392]])
    expect(opposedOf(plan)).toBeUndefined()
    // The other end of each faces nothing.
    expect(atOf(plan, 'kick-1.left>panel-1')).toEqual([32, 80])
    expect(atOf(plan, 'shelf-2.right>panel-3')).toEqual([32, 208, 384])
    expect(joinery(plan)).toEqual(plan)
  })

  it('finds the pair whichever face each of the two is on', async () => {
    // The toe kick on the right face of the middle panel and the shelf on its left face.
    const plan = await planOf([...FRAME, { id: 'kick-1', type: 'kick', x0: 1164, x1: 2280, h: 112, z: 372 }, { id: 'shelf-2', type: 'shelf', x0: 24, x1: 1140, y: 104, z: 0, d: 416, contents: 'bins' }])
    // Moved by their faces the two would be nearer, so they are moved the other way round.
    expect(atOf(plan, 'kick-1.left>panel-2')).toEqual([24, 72])
    expect(atOf(plan, 'shelf-2.right>panel-2')).toEqual([40, 216, 392])
    expect(opposedOf(plan)).toBeUndefined()
  })

  it('counts two holes only when they are less than half an inch apart both up and down and from back to front', async () => {
    const still = [[32, 80], [32, 208, 384]]
    // The shelf 1/8 in higher: its middle is 1/2 in above the upper hole of the toe kick.
    expect(ends(await planOf(faced(108)))).toEqual(still)
    expect(ends(await planOf(faced(107)))).toEqual([[24, 72], [40, 216, 392]])
    // The shelf 13 1/2 in deep: its last hole is 1/2 in in front of the toe kick's middle.
    expect(ends(await planOf(faced(104, 432)))).toEqual([[32, 80], [32, 216, 400]])
    expect(ends(await planOf(faced(104, 431)))).toEqual([[24, 72], [40, 223, 407]])
    for (const parts of [faced(108), faced(104, 432)]) expect(opposedOf(await planOf(parts, { ...MATERIALS_DEFAULTS, pocketStagger: 0 })).nodes).toEqual(['rail-2'])
  })

  it('keeps the entry for a pair that neither way round puts clear', async () => {
    // The shelf with its middle at the height of the toe kick's upper hole. Moved either
    // way round, the two screws are 1/4 in apart both ways.
    const plan = await planOf(faced(92))
    expect(plan.ready).toBe(true)
    expect(ends(plan)).toEqual([[24, 72], [40, 216, 392]])
    expect(opposedOf(plan).nodes).toEqual(['shelf-2'])
    expect(whatsOf(plan)).toEqual(['studs', 'opposed'])
  })
})

describe('a place too small for a pocket hole', () => {
  const NO_ROOM = 'The place where this board meets another board is too small for a pocket hole, so none is drilled there and no screw joins the two. How to fix it there is not in these steps yet.'
  // Shelf 1 of Balanced made `deep` inches from back to front.
  const shallow = (deep) => moved(BALANCED.result, (node) => (node.id === 'shelf-1' ? boxed(node, { z1: inches(deep) }) : null))

  it('gives the joint no holes and names the board that would have been drilled, last but for the entries after it', () => {
    const plan = joinery(shallow(1.5))
    for (const id of ['shelf-1.left>panel-1', 'shelf-1.right>panel-2']) {
      // It is still a joint for pocket-hole screws: only its holes are missing.
      expect(jointOf(plan, id), id).toMatchObject({ method: 'pocket_screws', tools: ['pocket_hole_jig', 'drill'], holes: null, support: null })
    }
    expect(entryOf(plan, 'no_room')).toEqual({ what: 'no_room', nodes: ['shelf-1'], message: NO_ROOM })
    expect(whatsOf(plan)).toEqual(['drawers', 'studs', 'no_room'])
    expect(whatsOf(joinery(shallow(1.5), UNMOVED))).toEqual(['drawers', 'studs', 'opposed', 'no_room'])
    // Every other joint has its holes as before.
    expect(plan.joints.filter((each) => each.holes !== null)).toHaveLength(18)
  })

  it('goes by twice the edge distance, and by nothing else: 2 in has room for one hole', () => {
    expect(jointOf(joinery(shallow(2)), 'shelf-1.left>panel-1').holes.at).toEqual([inches(1)])
    expect(entryOf(joinery(shallow(2)), 'no_room')).toBeUndefined()
    expect(entryOf(joinery(shallow(2 - 1 / 32)), 'no_room').nodes).toEqual(['shelf-1'])
    // A shelf typed in 1/2 in deep gets no holes, and so no edge to measure them from.
    expect(jointOf(joinery(shallow(0.5)), 'shelf-1.left>panel-1').holes).toBeNull()
    // With the holes 2 in from the edges, a rail or a toe kick 3 1/2 in wide has no room
    // for one. The rails then have no screws that could meet, so they are not 'opposed'.
    const wide = joinery(BALANCED.result, { ...JOINERY_DEFAULTS, pocketEdge: 2 })
    expect(entryOf(wide, 'no_room')).toEqual({ what: 'no_room', nodes: ['kick-1', 'rail-1', 'rail-2', 'rail-3'], message: NO_ROOM })
    expect(whatsOf(wide)).toEqual(['drawers', 'studs', 'no_room'])
    expect(wide.joints.filter((each) => each.method === 'pocket_screws' && each.holes === null)).toHaveLength(8)
  })

  it('names the board under a shelf that lies on its top, not the shelf', () => {
    // The top shelf made 1 in deep: each panel shares 1 in of depth with it.
    const plan = joinery(moved(BALANCED.result, (node) => (node.id === 'shelf-5' ? boxed(node, { z1: inches(1) }) : null)))
    expect(entryOf(plan, 'no_room').nodes).toEqual(['panel-1', 'panel-2', 'panel-3', 'panel-4'])
    expect(jointOf(plan, 'shelf-5>panel-1')).toMatchObject({ method: 'pocket_screws', holes: null })
  })

  it('names a board once, in the order of the nodes, and counts no screw for a place with no hole', () => {
    // Two shelves of the tower, each too shallow at both of its ends.
    const plan = joinery(moved(BALANCED.result, (node) => (['shelf-3', 'shelf-1'].includes(node.id) ? boxed(node, { z1: inches(1) }) : null)))
    expect(entryOf(plan, 'no_room').nodes).toEqual(['shelf-1', 'shelf-3'])
    // 52 screws in the golden plan, less three at each of the four ends.
    expect(engine.joineryLines(plan)).toEqual([{ id: 'pocket_screws', what: 'pocket_screws', count: 40, name: POCKET }])
  })

  it('has such an entry in the one golden plan made for it, and in no other, nor for a plan that is not ready', () => {
    const made = 'Balanced with the lowest tower shelf 1/2 in deep'
    for (const each of fixtures.cases.filter((one) => !one.name.startsWith(made))) {
      expect(whatsOf(each.result), each.name).not.toContain('no_room')
      expect(each.result.joints.filter((joint) => joint.method === 'pocket_screws' && joint.holes === null), each.name).toEqual([])
    }
    // The golden plan for a shelf stored 1/2 in deep: no hole at either of its ends.
    const short = golden(made).joined
    expect(short.nodes.find((node) => node.id === 'shelf-1').box).toMatchObject({ z0: 0, z1: inches(0.5) })
    expect(entryOf(short, 'no_room')).toEqual({ what: 'no_room', nodes: ['shelf-1'], message: NO_ROOM })
    expect(whatsOf(short)).toEqual(['drawers', 'studs', 'no_room'])
    expect(short.joints.filter((joint) => joint.method === 'pocket_screws' && joint.holes === null).map((joint) => joint.id)).toEqual(['shelf-1.left>panel-1', 'shelf-1.right>panel-2'])
    // Six screws fewer to buy than for the golden Balanced closet.
    expect(short.hardware[0].count).toBe(BALANCED.joined.hardware[0].count - 6)
    expect(entryOf(joinery(TYPED.result), 'no_room')).toBeUndefined()
  })

  it('gives the end of a toe kick no holes where the face it ends on covers only part of that end', async () => {
    // The toe kick is 11 5/8 to 12 3/8 in out from the back wall, and Panel 1 is `d` deep:
    // at 11 3/4 in, 1/8 in of the kick's 3/4 in end is on the face of the panel.
    const kicked = (d) => planOf([panelAt('panel-1', 960, d), panelAt('panel-2', 1544), { id: 'kick-1', type: 'kick', x0: 984, x1: 1544, h: 112, z: 372 }])
    const plan = await kicked(376)
    expect(plan.ready).toBe(true)
    expect(jointOf(plan, 'kick-1.left>panel-1')).toMatchObject({ method: 'pocket_screws', tools: ['pocket_hole_jig', 'drill'], holes: null, support: null })
    expect(jointOf(plan, 'kick-1.right>panel-2').holes).toMatchObject({ board: 'kick-1', end: 'right', at: [32, 80] })
    expect(entryOf(plan, 'no_room')).toEqual({ what: 'no_room', nodes: ['kick-1'], message: NO_ROOM })
    expect(whatsOf(plan)).toEqual(['no_rail', 'no_shelf', 'no_room'])
    // Two screws to buy, for the end that is on a face.
    expect(plan.hardware).toEqual([{ id: 'pocket_screws', what: 'pocket_screws', count: 2, name: POCKET }])
    // The same at 12 in deep, where the middle of the end is at the front edge of the panel.
    expect(jointOf(await kicked(384), 'kick-1.left>panel-1').holes).toBeNull()
    // A panel that reaches the front face of the toe kick has its whole end on its face.
    const whole = await kicked(396)
    expect(jointOf(whole, 'kick-1.left>panel-1').holes).toMatchObject({ board: 'kick-1', end: 'left', at: [32, 80] })
    expect(entryOf(whole, 'no_room')).toBeUndefined()
    expect(whole.hardware[0].count).toBe(4)
    // 1/32 in less deep, it does not.
    expect(jointOf(await kicked(395), 'kick-1.left>panel-1').holes).toBeNull()
    expect(entryOf(await kicked(395), 'no_room').nodes).toEqual(['kick-1'])
  })

  it('says the place is too small, which is true of a place that is too short and of an end only partly on a face', () => {
    expect(NO_ROOM).toMatch(/is too small for a pocket hole, so none is drilled there and no screw joins the two\./)
    expect(NO_ROOM).not.toMatch(/short/)
  })
})

describe('pocket holes that cannot be reached once the board is in its place', () => {
  const COVERED = 'This board lies right on a board that is put up before it, and some of the pocket holes in its underside are over that board. Once this board is in its place, those holes cannot be reached to drive their screws. How to fix it there is not in these steps yet.'
  const nodeOf = (id) => BALANCED.result.nodes.find((node) => node.id === id)
  // The board `id` of Balanced moved up or down so that its underside is at the height `y`.
  const onto = (id, y) => (node) => (node.id === id ? boxed(node, { y0: y, y1: y + node.box.y1 - node.box.y0 }) : null)

  it('names a shelf moved down onto the shelf under it, which went up at an earlier step', () => {
    // Shelf 1 is step 10 and Shelf 2 step 11. Shelf 2 lies right on Shelf 1.
    const plan = joinery(moved(BALANCED.result, onto('shelf-2', nodeOf('shelf-1').box.y1)))
    expect(jointOf(plan, 'shelf-2.left>panel-1').holes).toMatchObject({ board: 'shelf-2', face: 'under' })
    expect(entryOf(plan, 'covered')).toEqual({ what: 'covered', nodes: ['shelf-2'], message: COVERED })
    expect(whatsOf(plan)).toEqual(['drawers', 'studs', 'covered'])
    expect(whatsOf(joinery(moved(BALANCED.result, onto('shelf-2', nodeOf('shelf-1').box.y1)), UNMOVED))).toEqual(['drawers', 'studs', 'opposed', 'covered'])
  })

  it('does not name the lower one, nor a shelf that lies on a board put up after it', () => {
    // Shelf 1 moved up onto Shelf 2: Shelf 1 goes up first, with nothing under it yet.
    const plan = joinery(moved(BALANCED.result, onto('shelf-1', nodeOf('shelf-2').box.y1)))
    expect(entryOf(plan, 'covered')).toBeUndefined()
    // And a hair apart, the two do not touch.
    expect(entryOf(joinery(moved(BALANCED.result, onto('shelf-2', nodeOf('shelf-1').box.y1 + 1))), 'covered')).toBeUndefined()
  })

  it('goes by the holes: the board under it must be under the end they are at, and under a hole', () => {
    const top = nodeOf('shelf-1').box.y0
    // A rail 3/4 in thick right under Shelf 1, along the back wall: the first hole is 1 in
    // from the back, clear of it.
    const railed = (thick) => moved(BALANCED.result, (node) => (node.id === 'rail-2' ? boxed(node, { y0: top - inches(3.5), y1: top, z1: inches(thick) }) : null))
    expect(entryOf(joinery(railed(0.75)), 'covered')).toBeUndefined()
    // Were it 1 1/4 in thick, it would be under that hole.
    expect(entryOf(joinery(railed(1.25)), 'covered').nodes).toEqual(['shelf-1'])
    // The toe kick lifted to right under Shelf 1 is under the hole 13 in from the back.
    const kicked = moved(BALANCED.result, (node) => (node.id === 'kick-1' ? boxed(node, { y0: top - inches(3.5), y1: top, z0: inches(12.5), z1: inches(13.25) }) : null))
    expect(entryOf(joinery(kicked), 'covered').nodes).toEqual(['shelf-1'])
    // A board under the middle of the shelf only is under neither end: the divider of the
    // golden plan with the top drawer split, on which Shelf 1 lies.
    const split = golden('Balanced with the top drawer split side by side')
    expect(split.result.nodes.find((node) => node.id === 'divider-1').box.y1).toBe(top)
    expect(entryOf(joinery(split.result), 'covered')).toBeUndefined()
    // Shelf 2 right on Shelf 1, with Shelf 1 cut short. Under one end of Shelf 2 only, it
    // still covers the holes at that end. Under neither end, it covers none.
    const stacked = moved(BALANCED.result, onto('shelf-2', nodeOf('shelf-1').box.y1))
    const short = (edges) => moved(stacked, (node) => (node.id === 'shelf-1' ? boxed(node, edges(node.box)) : null))
    expect(entryOf(joinery(short((box) => ({ x1: box.x0 + inches(4) }))), 'covered').nodes).toEqual(['shelf-2'])
    expect(entryOf(joinery(short((box) => ({ x0: box.x1 - inches(4) }))), 'covered').nodes).toEqual(['shelf-2'])
    expect(entryOf(joinery(short((box) => ({ x0: box.x0 + inches(4), x1: box.x1 - inches(4) }))), 'covered')).toBeUndefined()
  })

  it('does not name a board that is drilled in a face that stays open: a rail, a toe kick or a panel', () => {
    // The top shelf lies on the rails and the panels in every golden plan, and none is
    // named, but in the one golden plan made for this entry: see below.
    const made = 'Balanced with the second tower shelf moved down onto the first'
    for (const each of fixtures.cases.filter((one) => !one.name.startsWith(made))) expect(whatsOf(each.result), each.name).not.toContain('covered')
    for (const each of fixtures.cases) expect((entryOf(each.result, 'covered')?.nodes ?? []).filter((id) => !id.startsWith('shelf')), each.name).toEqual([])
    // A rail that lies right on a shelf has its holes in its front.
    const plan = joinery(moved(BALANCED.result, (node) => (node.id === 'rail-2' ? boxed(node, { y0: nodeOf('shelf-4').box.y1, y1: nodeOf('shelf-4').box.y1 + inches(3.5) }) : null)))
    expect(entryOf(plan, 'covered')).toBeUndefined()
  })
})

describe('the golden plan with one shelf right on another', () => {
  it('names the upper shelf, which goes up after the lower one, and no other board', () => {
    const stacked = golden('Balanced with the second tower shelf moved down onto the first').joined
    const box = (id) => stacked.nodes.find((node) => node.id === id).box
    expect(box('shelf-2').y0).toBe(box('shelf-1').y1)
    expect(stacked.steps.map((step) => step.part).filter((id) => ['shelf-1', 'shelf-2'].includes(id))).toEqual(['shelf-1', 'shelf-2'])
    expect(entryOf(stacked, 'covered').nodes).toEqual(['shelf-2'])
    expect(whatsOf(stacked)).toEqual(['drawers', 'studs', 'covered'])
    // Its holes are in its underside, at both ends, over the shelf under it.
    expect(stacked.joints.filter((joint) => joint.holes?.board === 'shelf-2').map((joint) => [joint.holes.end, joint.holes.face])).toEqual([['left', 'under'], ['right', 'under']])
  })
})

describe('screws that come out where two boards meet on the top of a panel', () => {
  const SEAM = 'Two or more boards lie on the top of this board. The screws from the pocket holes at its top come out of the middle of its top, on the line where those boards meet. How to fix them there is not in these steps yet.'
  // The top shelf of Balanced cut in two halves that meet over Panel 1, `over` units from
  // its left face: the left half keeps the id, and the right half is Shelf 9.
  const halves = (over, change = (node) => node) => {
    const plan = BALANCED.result
    const seam = plan.nodes.find((node) => node.id === 'panel-1').box.x0 + over
    const whole = plan.nodes.find((node) => node.id === 'shelf-5')
    const right = change({ ...whole, id: 'shelf-9', label: 'Shelf 9', parts: ['shelf-9'], box: { ...whole.box, x0: seam }, length: whole.box.x1 - seam })
    const lies = (to) => ({ id: `shelf-9>${to}`, kind: 'on_top', part: 'shelf-9', to, ground: null, end: null, method: null, tools: [] })
    const mine = ['panel-1', 'panel-2', 'panel-4', 'rail-2', 'rail-3']
    const gone = ['shelf-5>panel-2', 'shelf-5>panel-4', 'shelf-5>rail-2', 'shelf-5>rail-3']
    return {
      ...plan,
      nodes: [...plan.nodes.map((node) => (node.id === 'shelf-5' ? { ...boxed(node, { x1: seam }), length: seam } : node)), right],
      joints: [...plan.joints.filter((joint) => !gone.includes(joint.id)), ...mine.map(lies)],
      steps: [
        ...plan.steps.map((step) => (step.part === 'shelf-5' ? { ...step, joints: step.joints.filter((id) => !gone.includes(id)), after: ['panel-1', 'panel-3', 'rail-1'] } : step)),
        { part: 'shelf-9', phase: 'shelves', joints: mine.map((to) => `shelf-9>${to}`), after: mine },
      ],
    }
  }

  it('names the panel with the two halves of a top shelf on its top, and no other panel', () => {
    const plan = joinery(halves(12))
    // The panel is drilled at its top for each half.
    expect(plan.joints.filter((each) => each.holes?.board === 'panel-1' && each.holes.end === 'top').map((each) => each.part)).toEqual(['shelf-5', 'shelf-9'])
    expect(entryOf(plan, 'seam')).toEqual({ what: 'seam', nodes: ['panel-1'], message: SEAM })
    expect(whatsOf(plan)).toEqual(['drawers', 'studs', 'seam'])
    expect(whatsOf(joinery(halves(12), UNMOVED))).toEqual(['drawers', 'studs', 'opposed', 'seam'])
  })

  it('says the same of halves that are not equal, wherever on the top they meet', () => {
    for (const over of [1, 8, 23]) expect(entryOf(joinery(halves(over)), 'seam').nodes, `${over}`).toEqual(['panel-1'])
  })

  it('does not name a panel with one board on its top, however many panels that board lies on', () => {
    expect(entryOf(joinery(BALANCED.result), 'seam')).toBeUndefined()
    const made = 'Balanced with the top shelf cut in two over a panel'
    for (const each of fixtures.cases.filter((one) => !one.name.startsWith(made))) expect(whatsOf(each.result), each.name).not.toContain('seam')
  })

  it('names the panel under the two halves in the golden plan made for it', () => {
    // The top shelf cut in two over Panel 1, the right half less deep: two boards.
    const cut = golden('Balanced with the top shelf cut in two over a panel').joined
    expect(cut.nodes.filter((node) => ['shelf-5', 'shelf-9'].includes(node.id)).map((node) => [node.id, node.box.x0, node.box.x1, node.box.z1])).toEqual([['shelf-5', 0, 972, inches(14)], ['shelf-9', 972, inches(72), inches(12)]])
    expect(cut.joints.filter((joint) => joint.holes?.board === 'panel-1' && joint.holes.end === 'top').map((joint) => joint.id)).toEqual(['shelf-5>panel-1', 'shelf-9>panel-1'])
    expect(entryOf(cut, 'seam')).toEqual({ what: 'seam', nodes: ['panel-1'], message: SEAM })
    expect(whatsOf(cut)).toEqual(['drawers', 'studs', 'seam'])
  })

  it('does not name a panel whose two boards lie one behind the other: each has its own holes', () => {
    // The left half only as deep as 6 in, and the right half from there to the front.
    const plan = halves(12, (node) => boxed(node, { z0: inches(6) }))
    const apart = { ...plan, nodes: plan.nodes.map((node) => (node.id === 'shelf-5' ? boxed(node, { z1: inches(6) }) : node)) }
    expect(entryOf(joinery(apart), 'seam')).toBeUndefined()
    // Sharing any depth, they are side by side again.
    const lapped = { ...plan, nodes: plan.nodes.map((node) => (node.id === 'shelf-5' ? boxed(node, { z1: inches(6) + 1 }) : node)) }
    expect(entryOf(joinery(lapped), 'seam').nodes).toEqual(['panel-1'])
  })
})

describe('screws that come out where two boards meet under a board that stands on them', () => {
  const ON_SEAM = 'This board stands on the line where two or more boards meet. The screws from the pocket holes at its bottom come out of the middle of its bottom end, on that line. How to fix them there is not in these steps yet.'
  const SEAM = 'Two or more boards lie on the top of this board. The screws from the pocket holes at its top come out of the middle of its top, on the line where those boards meet. How to fix them there is not in these steps yet.'

  it('names the divider that stands on the line where the two halves of a top shelf meet', async () => {
    const plan = await planOf(onLine(424))
    expect(plan.ready).toBe(true)
    // The halves are two boards, and the divider is drilled at its bottom for each.
    expect(plan.joints.filter((each) => each.holes?.board === 'divider-1').map((each) => [each.id, each.holes.end])).toEqual([['divider-1>shelf-1', 'bottom'], ['divider-1>shelf-2', 'bottom']])
    expect(entryOf(plan, 'on_seam')).toEqual({ what: 'on_seam', nodes: ['divider-1'], message: ON_SEAM })
    // The panel under the same line has its own entry, as before, and that one comes first.
    expect(entryOf(plan, 'seam')).toEqual({ what: 'seam', nodes: ['panel-1'], message: SEAM })
    expect(whatsOf(plan)).toEqual(['walls', 'studs', 'seam', 'on_seam'])
    // With the right half the deeper one, the divider's two sets of holes are at the same
    // places: it is named all the same.
    const deeper = await planOf(onLine(456))
    expect(jointOf(deeper, 'divider-1>shelf-1').holes.at).toEqual(jointOf(deeper, 'divider-1>shelf-2').holes.at)
    expect(entryOf(deeper, 'on_seam').nodes).toEqual(['divider-1'])
    expect(joinery(plan)).toEqual(plan)
  })

  it('names it wherever on its bottom end the two boards meet', async () => {
    // 1/32 in of its bottom end on one of the two halves, and the rest on the other.
    for (const x of [1129, 1151]) {
      const plan = await planOf(onLine(424, x))
      expect(plan.ready, `${x}`).toBe(true)
      expect(entryOf(plan, 'on_seam').nodes, `${x}`).toEqual(['divider-1'])
    }
  })

  it('does not name a divider that stands on one board', async () => {
    // Beside the line, the whole of its bottom end is on one half.
    for (const x of [1128, 1152]) expect(whatsOf(await planOf(onLine(424, x))), `${x}`).toEqual(['walls', 'studs', 'seam'])
    // Halves of one depth are one board, with no line for it to stand on.
    const one = await planOf(onLine(448))
    expect(one.joints.filter((each) => each.holes?.board === 'divider-1').map((each) => each.id)).toEqual(['divider-1>shelf-1'])
    expect(whatsOf(one)).toEqual(['walls', 'studs'])
    // No golden plan has a board on such a line.
    for (const each of fixtures.cases) expect(whatsOf(each.result), each.name).not.toContain('on_seam')
  })

  it('does not name a board whose two boards lie one behind the other: each has its own holes', async () => {
    const plan = await planOf(onLine(424))
    // The left half only 6 1/4 in deep, and the right half from there to its front.
    const behind = (z1) => joinery({ ...plan, nodes: plan.nodes.map((node) => (node.id === 'shelf-1' ? boxed(node, { z1 }) : node.id === 'shelf-2' ? boxed(node, { z0: 200 }) : node)) })
    expect(whatsOf(behind(200))).not.toContain('on_seam')
    expect(whatsOf(behind(200))).not.toContain('seam')
    // Sharing any depth, they are side by side again.
    expect(entryOf(behind(201), 'on_seam').nodes).toEqual(['divider-1'])
    expect(entryOf(behind(201), 'seam').nodes).toEqual(['panel-1'])
  })
})

describe('a board drilled at an end for a board that does not reach across that end', () => {
  const PART_END = 'The board at an end of this board does not reach across the whole of that end. The screws from the pocket holes there come out of the middle of the end, and may miss that board or come out at its edge. How to fix them there is not in these steps yet.'
  // A panel 36 5/8 to 37 3/8 in from the left wall, and a top shelf from `x0` to `x1`.
  const under = (x0, x1) => [panelAt('panel-1', 1140), topShelf('shelf-1', x0, x1)]

  it('names the panel whose top the shelf covers only in part', async () => {
    // The shelf starts 1/4 in before the far face of the panel: it lies on 1/4 in of a top
    // 3/4 in wide, and the panel is still drilled for it.
    const plan = await planOf(under(1156, 2304))
    expect(plan.ready).toBe(true)
    expect(jointOf(plan, 'shelf-1>panel-1').holes).toMatchObject({ board: 'panel-1', end: 'top', face: 'left', at: [32, 224, 416] })
    expect(entryOf(plan, 'part_end')).toEqual({ what: 'part_end', nodes: ['panel-1'], message: PART_END })
    expect(whatsOf(plan)).toEqual(['walls', 'no_shelf', 'studs', 'part_end'])
    // The same for a shelf that comes from the left wall and stops 1/8 in onto the top,
    // and for one that covers just half of it.
    expect(entryOf(await planOf(under(0, 1144)), 'part_end').nodes).toEqual(['panel-1'])
    expect(entryOf(await planOf(under(1152, 2304)), 'part_end').nodes).toEqual(['panel-1'])
    expect(joinery(plan)).toEqual(plan)
  })

  it('does not name a panel whose whole top the shelf covers, and names one with 1/32 in of it bare', async () => {
    expect(whatsOf(await planOf(under(1140, 2304)))).toEqual(['walls', 'no_shelf', 'studs'])
    expect(whatsOf(await planOf(under(0, 1164)))).toEqual(['walls', 'no_shelf', 'studs'])
    expect(entryOf(await planOf(under(1141, 2304)), 'part_end').nodes).toEqual(['panel-1'])
    expect(entryOf(await planOf(under(0, 1163)), 'part_end').nodes).toEqual(['panel-1'])
    // No golden plan has such a board.
    for (const each of fixtures.cases) expect(whatsOf(each.result), each.name).not.toContain('part_end')
  })

  it('names a board that stands with part of its bottom end on the end of a shelf', async () => {
    // The shelf stops over the middle of the panel, and a divider stands right over the
    // panel: half of its bottom end is on the shelf, as half of the panel's top is under it.
    const plan = await planOf([...under(0, 1152), { id: 'divider-1', type: 'divider', x: 1140, y0: 2688, h: 300, z: 0, d: 448 }])
    expect(plan.ready).toBe(true)
    expect(jointOf(plan, 'divider-1>shelf-1').holes).toMatchObject({ board: 'divider-1', end: 'bottom' })
    expect(entryOf(plan, 'part_end')).toEqual({ what: 'part_end', nodes: ['panel-1', 'divider-1'], message: PART_END })
  })

  it('does not name a board that the entry for boards meeting at its end names already', async () => {
    // Each half of the top shelf covers half of the top of the panel and half of the
    // bottom end of the divider, and both boards have their note about that line.
    const plan = await planOf(onLine(424))
    expect(whatsOf(plan)).toEqual(['walls', 'studs', 'seam', 'on_seam'])
    // With the halves one behind the other there is no such line, and both are named here.
    const behind = joinery({ ...plan, nodes: plan.nodes.map((node) => (node.id === 'shelf-1' ? boxed(node, { z1: 200 }) : node.id === 'shelf-2' ? boxed(node, { z0: 200 }) : node)) })
    expect(entryOf(behind, 'part_end')).toEqual({ what: 'part_end', nodes: ['panel-1', 'divider-1'], message: PART_END })
    expect(whatsOf(behind)).toEqual(['walls', 'studs', 'part_end'])
    // The golden plan with the top shelf cut in two over a panel keeps its one entry.
    expect(whatsOf(golden('Balanced with the top shelf cut in two over a panel').joined)).toEqual(['drawers', 'studs', 'seam'])
  })
})

describe('the entries the joinery adds', () => {
  // One plan with all six: the rails of Balanced, Shelf 2 right on Shelf 1, Shelf 3 too
  // shallow for a hole, a second board on the top of Panel 1, a divider standing on that
  // board and on the top shelf, and a divider on Shelf 4 with a small shelf lying on half
  // of its top.
  const all = () => {
    const plan = BALANCED.result
    const under = plan.nodes.find((node) => node.id === 'shelf-1').box.y1
    const cap = { ...plan.nodes.find((node) => node.id === 'shelf-5'), id: 'shelf-9', label: 'Shelf 9', parts: ['shelf-9'] }
    const board = (id, type, label, box) => ({ id, type, label, parts: [id], box, length: type === 'shelf' ? box.x1 - box.x0 : box.y1 - box.y0, width: 448, thickness: 24 })
    const joint = (kind, part, to) => ({ id: `${part}>${to}`, kind, part, to, ground: null, end: null, method: null, tools: [] })
    const step = (part, ...on) => ({ part, phase: 'shelves', joints: on.map((to) => `${part}>${to}`), after: on })
    return {
      ...plan,
      nodes: [
        ...plan.nodes.map((node) => (node.id === 'shelf-2' ? boxed(node, { y0: under, y1: under + inches(0.75) }) : node.id === 'shelf-3' ? boxed(node, { z1: inches(1) }) : node)),
        cap,
        board('divider-9', 'divider', 'Divider 9', { x0: 300, x1: 324, y0: 2688, y1: 2988, z0: 0, z1: 448 }),
        board('divider-8', 'divider', 'Divider 8', { x0: 1200, x1: 1224, y0: 2304, y1: 2500, z0: 0, z1: 448 }),
        board('shelf-8', 'shelf', 'Shelf 8', { x0: 1212, x1: 1500, y0: 2500, y1: 2524, z0: 0, z1: 448 }),
      ],
      joints: [
        ...plan.joints,
        joint('on_top', 'shelf-9', 'panel-1'),
        joint('stands_on', 'divider-9', 'shelf-5'),
        joint('stands_on', 'divider-9', 'shelf-9'),
        joint('stands_on', 'divider-8', 'shelf-4'),
        joint('on_top', 'shelf-8', 'divider-8'),
      ],
      steps: [...plan.steps, step('shelf-9', 'panel-1'), step('divider-9', 'shelf-5', 'shelf-9'), step('divider-8', 'shelf-4'), step('shelf-8', 'divider-8')],
    }
  }

  it('are last, in the order opposed, no_room, covered, seam, on_seam and part_end, each naming the board whose step carries it', () => {
    // With no hole moved, so that the rails keep their entry.
    const plan = joinery(all(), UNMOVED)
    expect(plan.notCovered.map((entry) => [entry.what, entry.nodes])).toEqual([
      ['drawers', []],
      ['studs', ['rail-1', 'rail-2', 'rail-3']],
      ['opposed', ['rail-2', 'rail-3']],
      ['no_room', ['shelf-3']],
      ['covered', ['shelf-2']],
      ['seam', ['panel-1']],
      ['on_seam', ['divider-9']],
      ['part_end', ['divider-8']],
    ])
    // Each has only what it is, its nodes and its words, and the words are fixed: whole
    // sentences with no number in them.
    for (const entry of plan.notCovered.slice(2)) {
      expect(Object.keys(entry), entry.what).toEqual(['what', 'nodes', 'message'])
      expect(entry.message, entry.what).toMatch(/^[A-Z][^0-9]*\.$/)
      expect(entry.message, entry.what).toMatch(/not in these steps yet\.$/)
    }
    // With the holes moved apart, the rails have none, and the other five are as they were.
    expect(joinery(all()).notCovered).toEqual(plan.notCovered.filter((entry) => entry.what !== 'opposed'))
  })

  it('are not added twice when a plan goes through the joinery again', () => {
    const once = joinery(all(), UNMOVED)
    const twice = joinery(once, UNMOVED)
    expect(twice).toEqual(once)
    for (const what of OWN) expect(twice.notCovered.filter((entry) => entry.what === what), what).toHaveLength(1)
    // One that no longer holds is taken out: with the starting values Shelf 3 is the only
    // board with no room, and with a smaller edge distance it has room.
    const roomy = joinery(once, { ...UNMOVED, pocketEdge: 0.5 })
    expect(whatsOf(roomy)).toEqual(['drawers', 'studs', 'opposed', 'covered', 'seam', 'on_seam', 'part_end'])
    // And so is the entry of the rails, once their holes are moved apart.
    expect(whatsOf(joinery(once))).toEqual(['drawers', 'studs', 'no_room', 'covered', 'seam', 'on_seam', 'part_end'])
  })

  it('changes nothing in the plan it is given', () => {
    const before = freeze(structuredClone(all()))
    const was = JSON.stringify(before)
    joinery(before)
    expect(JSON.stringify(before)).toBe(was)
  })
})