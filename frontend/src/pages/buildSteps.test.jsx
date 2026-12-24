// The rows of the build steps page. The plans come from the engine's own golden cases, so
// these tests break if the engine's plan and the page's rows drift apart.
import { describe, it, expect } from 'vitest'
import { buildSteps } from './buildSteps'
import fixtures from '../engine/fixtures/assembly.json'

// The plan of the golden case whose name starts with these words.
const planOf = (start) => fixtures.cases.find((c) => c.name.startsWith(start)).result

const HANGING = 'Hanging at 72 x 96 x 24 in'
const BALANCED = 'Balanced at 72 x 96 x 24 in with drawers'
const OLD = 'Balanced as saved before panels stood at the side walls, measured'
const SPLIT = 'Balanced with the top drawer split'
const STUDS = 'Hanging with studs marked'
const TYPED = 'Balanced as saved before panels stood at the side walls, with its space typed in'
const SAME_ID = 'Hanging with a rod stored as "rail-1"'

const SCREW = '#10 x 2 1/2 in washer-head wood screw'
const DRAWERS = 'The drawer boxes and their slides are not in these steps.'
const FIXINGS = 'How the boards are joined to each other, and the screws for it, are not in these steps yet.'
const NO_STUDS = 'No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.'
const WALLS = 'An end of this shelf or rod is held only by a side wall. What holds it there is not in these steps yet.'
const LOOSE = 'Nothing in these steps holds this board in place. It may rest on a toe kick or sit between two drawers, but it still has to be fixed in place there.'
const ON_LOOSE = 'This board is joined to one that nothing in these steps holds. That one still has to be fixed in place.'

// A joint row with nothing about studs: every joint but a rail's to the back wall with a
// found stud behind it.
const meets = (kind, end, to, ground = null) => ({ kind, end, to, ground, studs: [], screws: null, screw: null })

// The row of the step for the board with this id.
const stepOf = (rows, id) => rows.steps.find((step) => step.id === id)

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

// No test may change a golden plan: the next test would read the changed one.
freeze(fixtures)

describe('buildSteps', () => {
  it('gives one row for each step, numbered from 1, in the order to build in', () => {
    const rows = buildSteps(planOf(BALANCED))
    expect(rows.steps.map((step) => `${step.n} ${step.label}`)).toEqual([
      '1 Panel 3', '2 Panel 1', '3 Rail 1', '4 Panel 2', '5 Rail 2', '6 Panel 4', '7 Rail 3',
      '8 Toe kick 1', '9 Shelf 1', '10 Shelf 2', '11 Shelf 3', '12 Shelf 4', '13 Shelf 5',
      '14 Rod 2', '15 Rod 3', '16 Rod 1',
    ])
    expect(rows.steps.map((step) => step.phase)).toEqual([...Array(7).fill('frame'), ...Array(6).fill('shelves'), ...Array(3).fill('rods')])
    expect(rows.stuck).toEqual([])
  })

  it('says what a board is, the size to cut it at and where it goes', () => {
    const rows = buildSteps(planOf(BALANCED))
    expect(stepOf(rows, 'panel-3')).toEqual({
      n: 1,
      id: 'panel-3',
      label: 'Panel 3',
      type: 'panel',
      phase: 'frame',
      length: 2664,
      width: 448,
      thickness: 24,
      box: { x0: 0, x1: 24, y0: 0, y1: 2664, z0: 0, z1: 448 },
      meets: [meets('on_floor', null, null, 'floor')],
      after: [],
      notes: [],
    })
    // A rod has a length only.
    expect(stepOf(rows, 'rod-2')).toMatchObject({ n: 14, type: 'rod', length: 936, width: null, thickness: null })
  })

  it('names the boards a board meets and the boards it waits for by their labels', () => {
    const rows = buildSteps(planOf(BALANCED))
    expect(stepOf(rows, 'kick-1')).toMatchObject({
      meets: [meets('on_floor', null, null, 'floor'), meets('end_on_face', 'left', 'Panel 1'), meets('end_on_face', 'right', 'Panel 2')],
      after: ['Panel 1', 'Panel 2'],
    })
    // The top shelf lies on all four panels and all three rails.
    const top = stepOf(rows, 'shelf-5')
    expect(top.meets).toEqual(['Panel 1', 'Panel 2', 'Panel 3', 'Panel 4', 'Rail 1', 'Rail 2', 'Rail 3'].map((label) => meets('on_top', null, label)))
    expect(top.after).toEqual(['Panel 1', 'Panel 2', 'Panel 3', 'Panel 4', 'Rail 1', 'Rail 2', 'Rail 3'])
  })

  it('says where a rail is screwed to the wall, how many screws at each stud, and with what screw', () => {
    // Found studs 8 in and 24 in from the left wall, behind the first rail.
    const rows = buildSteps(planOf(STUDS))
    expect(stepOf(rows, 'rail-1')).toMatchObject({
      n: 3,
      meets: [
        { kind: 'at_back_wall', end: null, to: null, ground: 'back_wall', studs: [256, 768], screws: 1, screw: SCREW },
        meets('end_on_face', 'right', 'Panel 1'),
        meets('end_on_face', 'left', 'Panel 2'),
      ],
      notes: [],
    })
  })

  it('names no screw for a rail with no found stud, and carries the note that says so', () => {
    // Only guessed studs are behind the second rail.
    const rows = buildSteps(planOf(STUDS))
    expect(stepOf(rows, 'rail-2')).toMatchObject({
      meets: [meets('at_back_wall', null, null, 'back_wall'), meets('end_on_face', 'left', 'Panel 1'), meets('end_on_face', 'right', 'Panel 3')],
      notes: ['1 rail has no found stud a screw can go into.'],
    })
    // With no stud marked at all, every rail's step carries the note that no stud is marked.
    const none = buildSteps(planOf(HANGING))
    expect(none.steps.filter((step) => step.notes.length > 0).map((step) => [step.label, step.notes])).toEqual([['Rail 1', [NO_STUDS]], ['Rail 2', [NO_STUDS]]])
    expect(none.steps.flatMap((step) => step.meets).filter((each) => each.screw !== null || each.screws !== null || each.studs.length > 0)).toEqual([])
  })

  it('puts what is about no one board above the steps, and the rest on the steps of the boards it names', () => {
    expect(buildSteps(planOf(HANGING)).above).toEqual([FIXINGS])
    expect(buildSteps(planOf(BALANCED)).above).toEqual([DRAWERS, FIXINGS])
    // A design saved before panels stood at the walls: four boards have an end at a wall.
    const old = buildSteps(planOf(OLD))
    expect(old.above).toEqual([DRAWERS, FIXINGS])
    expect(old.steps.filter((step) => step.notes.includes(WALLS)).map((step) => step.label)).toEqual(['Shelf 5', 'Rod 2', 'Rod 3', 'Rod 1'])
    expect(stepOf(old, 'rod-2')).toMatchObject({
      meets: [meets('end_at_wall', 'left', null, 'left_wall'), meets('end_on_face', 'right', 'Panel 1')],
      after: ['Panel 1'],
      notes: [WALLS],
    })
  })

  it('carries the notes of a board nothing holds, and of the board joined to it', () => {
    const rows = buildSteps(planOf(SPLIT))
    expect(stepOf(rows, 'divider-1')).toMatchObject({ n: 9, label: 'Divider 1', phase: 'shelves', meets: [], after: [], notes: [LOOSE] })
    expect(stepOf(rows, 'shelf-1')).toMatchObject({
      n: 10,
      meets: [meets('end_on_face', 'left', 'Panel 1'), meets('end_on_face', 'right', 'Panel 2'), meets('on_top', null, 'Divider 1')],
      after: ['Panel 1', 'Panel 2', 'Divider 1'],
      notes: [ON_LOOSE],
    })
  })

  it('gives the notes of one board in the order of the plan', () => {
    const plan = {
      ...planOf(HANGING),
      notCovered: [
        { what: 'b', nodes: ['rail-2', 'rail-1'], message: 'second' },
        { what: 'whole', nodes: [], message: 'about no board' },
        { what: 'a', nodes: ['rail-1'], message: 'first' },
        { what: 'c', nodes: ['rail-11'], message: 'about a board with a longer id' },
      ],
    }
    const rows = buildSteps(plan)
    expect(rows.above).toEqual(['about no board'])
    expect(stepOf(rows, 'rail-1').notes).toEqual(['second', 'first'])
    expect(stepOf(rows, 'rail-2').notes).toEqual(['second'])
    expect(stepOf(rows, 'panel-1').notes).toEqual([])
  })

  it('keeps the studs when the screw or the number of screws is not chosen', () => {
    // Made by hand, as the plan is while a setting for the rails is not chosen. First the
    // screw has no name, and the number for each stud is still there.
    const plan = structuredClone(planOf(STUDS))
    const walls = plan.joints.filter((joint) => joint.kind === 'at_back_wall')
    for (const joint of walls) joint.screw = null
    expect(stepOf(buildSteps(plan), 'rail-1').meets[0]).toEqual({ kind: 'at_back_wall', end: null, to: null, ground: 'back_wall', studs: [256, 768], screws: 1, screw: null })
    // Then the number is not chosen either.
    for (const joint of walls) for (const fixing of joint.fixings) fixing.screws = null
    const rows = buildSteps(plan)
    expect(stepOf(rows, 'rail-1').meets[0]).toEqual({ kind: 'at_back_wall', end: null, to: null, ground: 'back_wall', studs: [256, 768], screws: null, screw: null })
    expect(stepOf(rows, 'rail-2').meets[0]).toEqual(meets('at_back_wall', null, null, 'back_wall'))
  })

  it('names the boards with no step', () => {
    // Made by hand: the engine expects no board to be stuck.
    const plan = structuredClone(planOf(HANGING))
    plan.steps = plan.steps.filter((step) => step.part !== 'rod-1' && step.part !== 'shelf-1')
    plan.stuck = ['shelf-1', 'rod-1']
    const rows = buildSteps(plan)
    expect(rows.stuck).toEqual(['Shelf 1', 'Rod 1'])
    expect(rows.steps.map((step) => step.n)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('gives no rows for a plan that is not ready', () => {
    for (const start of [TYPED, SAME_ID]) {
      expect(planOf(start).ready).toBe(false)
      expect(buildSteps(planOf(start))).toEqual({ above: [], steps: [], stuck: [] })
    }
  })

  it('gives every golden plan a row for each step, with the same fields and nothing missing', () => {
    for (const c of fixtures.cases) {
      const rows = buildSteps(c.result)
      expect(Object.keys(rows), c.name).toEqual(['above', 'steps', 'stuck'])
      expect(rows.steps.map((step) => step.id), c.name).toEqual(c.result.steps.map((step) => step.part))
      for (const [i, step] of rows.steps.entries()) {
        expect(Object.keys(step), c.name).toEqual(['n', 'id', 'label', 'type', 'phase', 'length', 'width', 'thickness', 'box', 'meets', 'after', 'notes'])
        expect(step.meets, c.name).toHaveLength(c.result.steps[i].joints.length)
        for (const each of step.meets) expect(Object.keys(each), c.name).toEqual(['kind', 'end', 'to', 'ground', 'studs', 'screws', 'screw'])
        // The board's own name, sizes and place, as the plan has them.
        const { id, label, type, length, width, thickness, box } = c.result.nodes.find((node) => node.id === step.id)
        expect(step, c.name).toMatchObject({ id, label, type, length, width, thickness, box })
      }
      // Every note is somewhere: above the steps or on at least one step. (No golden plan
      // has a board with no step.)
      const shown = [...rows.above, ...rows.steps.flatMap((step) => step.notes)]
      for (const entry of c.result.notCovered) expect(shown, `${c.name}: ${entry.what}`).toContain(entry.message)
    }
  })

  it('takes what a board is from the board the step names, not from the board at its place in the plan', () => {
    // The plan lists its boards in another order than its steps: its third board is a
    // panel, and step 3 puts up the first rail.
    const rows = buildSteps(planOf(BALANCED))
    expect(stepOf(rows, 'rail-1')).toMatchObject({ n: 3, type: 'rail', length: 936, width: 112, thickness: 24 })
    // Made by hand: every board of a golden plan is as thick as the next.
    const plan = structuredClone(planOf(BALANCED))
    plan.nodes.find((node) => node.id === 'rail-1').thickness = 12
    expect(stepOf(buildSteps(plan), 'rail-1').thickness).toBe(12)
    expect(stepOf(buildSteps(plan), 'panel-3').thickness).toBe(24)
  })

  it('takes the type from the board, not from its id', () => {
    // Made by hand: a stored part can have any id.
    const plan = JSON.parse(JSON.stringify(planOf(HANGING)).replaceAll('rod-1', 'pole-1'))
    expect(stepOf(buildSteps(plan), 'pole-1')).toMatchObject({ label: 'Rod 1', type: 'rod', phase: 'rods' })
  })

  it('tells the two side walls apart', () => {
    const old = buildSteps(planOf(OLD))
    expect(stepOf(old, 'rod-3').meets).toEqual([meets('end_at_wall', 'right', null, 'right_wall'), meets('end_on_face', 'left', 'Panel 2')])
  })

  it('gives the joints of a step in the order the step has them', () => {
    // Made by hand: the engine lists the joints of a step as the plan does.
    const plan = structuredClone(planOf(HANGING))
    plan.steps.find((step) => step.part === 'rail-1').joints.reverse()
    expect(stepOf(buildSteps(plan), 'rail-1').meets.map((each) => each.to)).toEqual(['Panel 2', 'Panel 1', null])
  })

  it('keeps the studs left to right, as numbers', () => {
    // Made by hand: 3 in and 40 in from the left wall. As text, "1280" is before "96".
    const plan = structuredClone(planOf(STUDS))
    const [first, second] = plan.joints.find((joint) => joint.id === 'rail-1>back_wall').fixings
    first.x = 96
    second.x = 1280
    expect(stepOf(buildSteps(plan), 'rail-1').meets[0].studs).toEqual([96, 1280])
  })

  it('shares no list and no object between two rows, between two calls, or with the plan', () => {
    // Every list and every object in a value, the value itself too.
    const all = (value) => (value !== null && typeof value === 'object' ? [value, ...Object.values(value).flatMap(all)] : [])
    for (const c of fixtures.cases) {
      const first = all(buildSteps(c.result))
      expect(new Set(first).size, c.name).toBe(first.length)
      const others = new Set([...all(buildSteps(c.result)), ...all(c.result)])
      expect(first.filter((each) => others.has(each)), c.name).toEqual([])
    }
  })

  it('leaves the plan unchanged, and gives nothing of it back', () => {
    const plan = freeze(structuredClone(planOf(STUDS)))
    const before = JSON.stringify(plan)
    const first = buildSteps(plan)
    expect(JSON.stringify(plan)).toBe(before)

    // Changing the rows changes nothing in the plan, nor the next rows.
    const copy = structuredClone(first)
    first.steps[0].box.x0 = -1
    first.steps[2].meets[0].studs.push(-1)
    first.steps[2].after.push('changed')
    first.steps[2].notes.push('changed')
    first.above.push('changed')
    first.stuck.push('changed')
    expect(buildSteps(plan)).toEqual(copy)
    expect(first.steps[0].box).not.toBe(plan.nodes.find((node) => node.id === first.steps[0].id).box)
  })
})