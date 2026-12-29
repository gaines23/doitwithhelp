// How one build step is worded. The rows come from the engine's own golden plans, through
// buildSteps, so these tests break if the plan, the rows and their sentences drift apart.
import { describe, it, expect } from 'vitest'
import { stepText, studInfo, takesLevel } from './stepText'
import { buildSteps } from './buildSteps'
import { joinSteps } from './joinSteps'
import fixtures from '../engine/fixtures/assembly.json'

const HANGING = 'Hanging at 72 x 96 x 24 in'
const BALANCED = 'Balanced at 72 x 96 x 24 in with drawers'
const OLD = 'Balanced as saved before panels stood at the side walls, measured'
const SPLIT = 'Balanced with the top drawer split'
const STUDS = 'Hanging with studs marked'

const SCREW = '#10 x 2 1/2 in washer-head wood screw'
const UP = 'Check that it stands straight up.'
const LEVEL = 'Check that it is level.'
const FLAT = 'Check that it sits flat on what it lies on.'
const HOLD = 'Hold it or prop it until it stands steady.'
const KEEP = 'Keep it at that height while its screws go in: clamp it to the boards its ends meet, or rest it on two scraps cut to the same length, one under each end.'

// The golden case whose name starts with these words, and the width of its space.
const caseOf = (start) => fixtures.cases.find((c) => c.name.startsWith(start))
const widthOf = (c) => c.design.zone.width.value

// The row of the step for the board with this id, and its words.
const rowOf = (start, id) => buildSteps(caseOf(start).result).steps.find((step) => step.id === id)
const textOf = (start, id) => stepText(rowOf(start, id), widthOf(caseOf(start)))

// A joint row made by hand, as buildSteps gives one with nothing about studs.
const joint = (kind, end, to, ground = null) => ({ kind, end, to, ground, studs: [], screws: null, screw: null })

// The row of a board that nothing holds, made by hand: no golden plan has one. It is the
// divider of the golden plan with the top drawer split, as buildSteps gives it when no
// shelf lies on it: no joint is made at its step, and it comes after no board.
const looseRow = () => ({ ...rowOf(SPLIT, 'divider-1'), meets: [], after: [] })

// Every sentence of one step, and the ones that are about no wall screw.
const sentences = (text) => [text.caption, ...text.meets, ...text.studs, ...text.checks]
const boardWords = (text) => [text.caption, ...text.meets, ...text.checks]

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

describe('stepText', () => {
  it('words one step: its title, its size, where it goes and what it meets', () => {
    expect(textOf(BALANCED, 'kick-1')).toEqual({
      title: 'Toe kick 1',
      size: '17 1/2 in long, 3 1/2 in wide, 3/4 in thick',
      caption: 'Stand it on its long edge on the floor, with its back face 11 5/8 in from the back wall.',
      meets: ['Its left end meets the face of Panel 1.', 'Its right end meets the face of Panel 2.'],
      studs: [],
      checks: [],
    })
  })

  it('writes the size as the cut list does, and a rod has a length only', () => {
    expect(textOf(BALANCED, 'panel-1').size).toBe('83 1/4 in long, 14 in wide, 3/4 in thick')
    expect(textOf(BALANCED, 'rail-2').size).toBe('17 1/2 in long, 3 1/2 in wide, 3/4 in thick')
    // The rod hangs in a space 29 1/4 in wide, in a socket at each end, and is cut 1/4 in
    // shorter than that: the size is the cut list's, not the space's.
    expect(rowOf(BALANCED, 'rod-2').box.x1 - rowOf(BALANCED, 'rod-2').box.x0).toBe(936)
    expect(textOf(BALANCED, 'rod-2').size).toBe('29 in long')
    // With one end at a bare side wall it hangs in one socket, and is cut 1/8 in shorter.
    expect(rowOf(OLD, 'rod-2').box.x1 - rowOf(OLD, 'rod-2').box.x0).toBe(960)
    expect(textOf(OLD, 'rod-2').size).toBe('29 7/8 in long')
  })

  it('says where a panel stands: against the left wall, out from it, or against the right wall', () => {
    expect(textOf(BALANCED, 'panel-3').caption).toBe('Stand it on the floor, with its back edge against the back wall and its left face against the left wall.')
    expect(textOf(BALANCED, 'panel-1').caption).toBe('Stand it on the floor, with its back edge against the back wall and its left face 30 in from the left wall.')
    expect(textOf(BALANCED, 'panel-4').caption).toBe('Stand it on the floor, with its back edge against the back wall and its right face against the right wall.')
    // The right wall is where the space ends. In a space 1/32 in wider the same panel is out from both walls.
    expect(stepText(rowOf(BALANCED, 'panel-4'), 2304 + 1).caption).toBe('Stand it on the floor, with its back edge against the back wall and its left face 71 1/4 in from the left wall.')
  })

  it('says how high a rail, a shelf and a rod go', () => {
    expect(textOf(BALANCED, 'rail-1').caption).toBe('Hold it flat against the back wall, with its top edge 83 1/4 in from the floor.')
    expect(textOf(BALANCED, 'shelf-1').caption).toBe('Set it flat, with its top 36 in from the floor and its back edge against the back wall.')
    expect(textOf(BALANCED, 'shelf-5').caption).toBe('Set it flat, with its top 84 in from the floor and its back edge against the back wall.')
    // A rod is placed by its center: 1 5/16 in across, so 21/32 in below its top.
    expect(rowOf(BALANCED, 'rod-2').box).toMatchObject({ y0: 1275, y1: 1317, z0: 331, z1: 373 })
    expect(textOf(BALANCED, 'rod-2').caption).toBe('Hang it with its center 40 1/2 in from the floor and 11 in from the back wall.')
  })

  it('says where a divider stands: up from the floor, or on it', () => {
    const row = looseRow()
    // A divider is often wider than it is high, so its caption says how high it stands.
    expect(row).toMatchObject({ length: 338, width: 424 })
    expect(stepText(row, 2304).caption).toBe('Stand it up, 10 9/16 in high, with its bottom edge 24 11/16 in from the floor, its back edge against the back wall and its left face 39 1/8 in from the left wall.')
    // Made by hand: no golden plan has a divider on the floor.
    const low = { ...row, box: { ...row.box, y0: 0, y1: 338 } }
    expect(stepText(low, 2304).caption).toBe('Stand it on the floor, 10 9/16 in high, with its back edge against the back wall and its left face 39 1/8 in from the left wall.')
  })

  it('tells the builder to hold a board that hangs under a shelf up under it, not to stand it at a height on nothing', () => {
    // The divider between the halves of the top drawer: only drawers are under it, and
    // the shelf over the stack, which is up already, holds it.
    const row = rowOf(SPLIT, 'divider-1')
    expect(row).toMatchObject({ meets: [joint('hangs_under', null, 'Shelf 1')], after: ['Shelf 1'] })
    expect(textOf(SPLIT, 'divider-1')).toEqual({
      title: 'Divider 1',
      size: '10 9/16 in long, 13 1/4 in wide, 3/4 in thick',
      caption: 'Hold it up under Shelf 1, 10 9/16 in high, with its top against the underside of the shelf, its back edge against the back wall and its left face 39 1/8 in from the left wall.',
      meets: ['It hangs under Shelf 1.'],
      studs: [],
      // It is held, so it is checked like any board that stands.
      checks: [UP],
    })
    // Its place is told from the shelf, not from the floor: nothing is under it to measure to.
    expect(textOf(SPLIT, 'divider-1').caption).not.toMatch(/Stand|floor/)
    // Its back edge and its left face are placed as the caption of a standing board places them.
    const stood = stepText(looseRow(), 2304).caption
    const tail = ' its back edge against the back wall and its left face 39 1/8 in from the left wall.'
    expect(stood.endsWith(tail)).toBe(true)
    expect(textOf(SPLIT, 'divider-1').caption.endsWith(tail)).toBe(true)
    // Made by hand: one that stands off the back wall, at the right wall.
    const out = { ...row, box: { ...row.box, x0: 2280, x1: 2304, z0: 24, z1: 448 } }
    expect(stepText(out, 2304).caption).toBe('Hold it up under Shelf 1, 10 9/16 in high, with its top against the underside of the shelf, its back edge 3/4 in from the back wall and its right face against the right wall.')
    // And a panel, which has no height in its caption.
    const panel = { ...rowOf(BALANCED, 'panel-1'), meets: [joint('hangs_under', null, 'Shelf 5')], after: ['Shelf 5'] }
    expect(stepText(panel, 2304)).toMatchObject({
      caption: 'Hold it up under Shelf 5, with its top against the underside of the shelf, its back edge against the back wall and its left face 30 in from the left wall.',
      meets: ['It hangs under Shelf 5.'],
      checks: [UP, HOLD],
    })
    // The shelf it hangs under is a board like any other in its own step.
    expect(textOf(SPLIT, 'shelf-1').caption).toBe('Set it flat, with its top 36 in from the floor and its back edge against the back wall.')
  })

  it('says how far a board is from the back wall when it is not against it', () => {
    // Made by hand: every board of the golden plans that can stand off the back wall is against it.
    const panel = rowOf(BALANCED, 'panel-1')
    expect(stepText({ ...panel, box: { ...panel.box, z0: 56, z1: 504 } }, 2304).caption)
      .toBe('Stand it on the floor, with its back edge 1 3/4 in from the back wall and its left face 30 in from the left wall.')
    const shelf = rowOf(BALANCED, 'shelf-1')
    expect(stepText({ ...shelf, box: { ...shelf.box, z0: 32, z1: 480 } }, 2304).caption)
      .toBe('Set it flat, with its top 36 in from the floor and its back edge 1 in from the back wall.')
  })

  it('names the board at each end, the left end first', () => {
    // The plan gives the joints of this rail in the order of the panels: the right end first.
    expect(rowOf(BALANCED, 'rail-1').meets.map((each) => [each.kind, each.end, each.to])).toEqual([
      ['at_back_wall', null, null], ['end_on_face', 'right', 'Panel 1'], ['end_on_face', 'left', 'Panel 3'],
    ])
    expect(textOf(BALANCED, 'rail-1').meets).toEqual(['Its left end meets the face of Panel 3.', 'Its right end meets the face of Panel 1.'])
    expect(textOf(BALANCED, 'rod-3').meets).toEqual(['Its left end meets the face of Panel 2.', 'Its right end meets the face of Panel 4.'])
    // A rail with one end at a side wall: the plan has no joint there, and the sentence
    // comes from where the rail's end is.
    expect(textOf(OLD, 'rail-1').meets).toEqual(['Its left end is at the left wall.', 'Its right end meets the face of Panel 1.'])
    // Made by hand: two boards at one end are one sentence.
    const two = { ...rowOf(BALANCED, 'shelf-1'), meets: [joint('end_on_face', 'left', 'Panel 1'), joint('end_on_face', 'right', 'Panel 2'), joint('end_on_face', 'left', 'Divider 2')] }
    expect(stepText(two, 2304).meets).toEqual(['Its left end meets the face of Panel 1 and Divider 2.', 'Its right end meets the face of Panel 2.'])
  })

  it('says an end is at a side wall, whatever holds it there', () => {
    expect(textOf(OLD, 'rod-2').meets).toEqual(['Its left end is at the left wall.', 'Its right end meets the face of Panel 1.'])
    expect(textOf(OLD, 'rod-3').meets).toEqual(['Its left end meets the face of Panel 2.', 'Its right end is at the right wall.'])
    expect(textOf(OLD, 'shelf-5').meets).toEqual([
      'Its left end is at the left wall.',
      'Its right end is at the right wall.',
      'It lies on top of Panel 1, Panel 2, Rail 1, Rail 2 and Rail 3.',
    ])
    // Made by hand: a toe kick from the left wall to a panel.
    const kick = rowOf(BALANCED, 'kick-1')
    const atWall = { ...kick, box: { ...kick.box, x0: 0 }, meets: [joint('on_floor', null, null, 'floor'), joint('end_on_face', 'right', 'Panel 2')] }
    expect(stepText(atWall, 2304).meets).toEqual(['Its left end is at the left wall.', 'Its right end meets the face of Panel 2.'])
    // A panel at a side wall has no end there: its caption says where it stands.
    expect(textOf(BALANCED, 'panel-3').meets).toEqual([])
    expect(textOf(BALANCED, 'panel-4').meets).toEqual([])
  })

  it('folds everything a shelf lies on into one sentence', () => {
    // The top shelf of Balanced lies on all four panels and all three rails: seven joints.
    expect(rowOf(BALANCED, 'shelf-5').meets).toHaveLength(7)
    // It runs from wall to wall, and the panels at the walls hold its ends.
    expect(textOf(BALANCED, 'shelf-5').meets).toEqual([
      'Its left end is at the left wall.',
      'Its right end is at the right wall.',
      'It lies on top of Panel 1, Panel 2, Panel 3, Panel 4, Rail 1, Rail 2 and Rail 3.',
    ])
    // The divider under Shelf 1 of the split drawer hangs under it and goes up after it,
    // so the shelf's own step does not say that it lies on the divider.
    expect(textOf(SPLIT, 'shelf-1').meets).toEqual(['Its left end meets the face of Panel 1.', 'Its right end meets the face of Panel 2.'])
    // Made by hand: a shelf that lies on a divider that is up before it.
    const over = { ...rowOf(SPLIT, 'shelf-1'), meets: [...rowOf(SPLIT, 'shelf-1').meets, joint('on_top', null, 'Divider 1')] }
    expect(stepText(over, 2304).meets).toEqual(['Its left end meets the face of Panel 1.', 'Its right end meets the face of Panel 2.', 'It lies on top of Divider 1.'])
    // Made by hand: the boards are named in the order the row has them, not from a to z.
    const two = { ...rowOf(BALANCED, 'shelf-1'), meets: [joint('on_top', null, 'Panel 2'), joint('on_top', null, 'Divider 1')] }
    expect(stepText(two, 2304).meets).toEqual(['It lies on top of Panel 2 and Divider 1.'])
  })

  it('words a divider that stands on a shelf', () => {
    // Made by hand: no golden plan has one.
    const row = { ...rowOf(SPLIT, 'divider-1'), meets: [joint('stands_on', null, 'Shelf 1')], after: ['Shelf 1'] }
    expect(stepText(row, 2304)).toMatchObject({ meets: ['It stands on Shelf 1.'], checks: [UP] })
    const onTwo = { ...row, meets: [joint('stands_on', null, 'Shelf 1'), joint('stands_on', null, 'Shelf 2')] }
    expect(stepText(onTwo, 2304).meets).toEqual(['It stands on Shelf 1 and Shelf 2.'])
  })

  it('says where to screw a rail to the wall, how many screws, and which screw', () => {
    // Found studs 8 in and 24 in from the left wall, behind the first rail.
    expect(textOf(STUDS, 'rail-1')).toEqual({
      title: 'Rail 1',
      size: '34 7/8 in long, 3 1/2 in wide, 3/4 in thick',
      caption: 'Hold it flat against the back wall, with its top edge 83 1/4 in from the floor.',
      meets: ['Its left end meets the face of Panel 2.', 'Its right end meets the face of Panel 1.'],
      studs: ['Screw it into the studs at 8 in and 24 in from the left wall.', 'Put 1 screw into each stud.', `Use this screw: ${SCREW}.`],
      checks: [LEVEL],
    })
  })

  it('words one stud, many studs and more than one screw', () => {
    const row = rowOf(STUDS, 'rail-1')
    const wall = row.meets[0]
    expect(wall).toMatchObject({ kind: 'at_back_wall', studs: [256, 768], screws: 1, screw: SCREW })
    const withWall = (changes) => stepText({ ...row, meets: [{ ...wall, ...changes }, ...row.meets.slice(1)] }, 2304).studs

    expect(withWall({ studs: [256] })).toEqual(['Screw it into the stud at 8 in from the left wall.', 'Put 1 screw into the stud.', `Use this screw: ${SCREW}.`])
    expect(withWall({ studs: [256, 768, 1300], screws: 2 })).toEqual([
      'Screw it into the studs at 8 in, 24 in and 40 5/8 in from the left wall.',
      'Put 2 screws into each stud.',
      `Use this screw: ${SCREW}.`,
    ])
    expect(withWall({ studs: [256], screws: 2 })[1]).toBe('Put 2 screws into the stud.')
  })

  it('leaves out the number of screws and the screw while they are not chosen', () => {
    const row = rowOf(STUDS, 'rail-1')
    const withWall = (changes) => stepText({ ...row, meets: [{ ...row.meets[0], ...changes }, ...row.meets.slice(1)] }, 2304).studs
    const where = 'Screw it into the studs at 8 in and 24 in from the left wall.'
    expect(withWall({ screws: null, screw: null })).toEqual([where])
    expect(withWall({ screw: null })).toEqual([where, 'Put 1 screw into each stud.'])
    expect(withWall({ screws: null })).toEqual([where, `Use this screw: ${SCREW}.`])
  })

  it('has no screw sentence for a rail with no found stud a screw can go into: the note on its step says so', () => {
    // Only guessed studs are behind the second rail.
    expect(rowOf(STUDS, 'rail-2').notes).toEqual(['1 rail has no found stud a screw can go into.'])
    expect(textOf(STUDS, 'rail-2')).toMatchObject({
      caption: 'Hold it flat against the back wall, with its top edge 83 1/4 in from the floor.',
      meets: ['Its left end meets the face of Panel 1.', 'Its right end meets the face of Panel 3.'],
      studs: [],
      checks: [LEVEL],
    })
    // With no stud marked at all, no step has one.
    const c = caseOf(HANGING)
    expect(buildSteps(c.result).steps.flatMap((step) => stepText(step, widthOf(c)).studs)).toEqual([])
  })

  it('needs no sentence for the boards that must be up first: the boards a step meets are those boards', () => {
    for (const c of fixtures.cases) {
      for (const step of buildSteps(c.result).steps) {
        const met = step.meets.filter((each) => each.to !== null).map((each) => each.to)
        expect([...new Set(met)].toSorted(), `${c.name}: ${step.label}`).toEqual(step.after.toSorted())
      }
    }
  })

  it('gives a check from the way a board stands or lies, three at most', () => {
    // A panel stands on its edge, so it is held until another board steadies it.
    expect(textOf(BALANCED, 'panel-1').checks).toEqual([UP, HOLD])
    expect(textOf(BALANCED, 'panel-3').checks).toEqual([UP, HOLD])
    expect(textOf(BALANCED, 'rail-1').checks).toEqual([LEVEL])
    // A shelf between two panels rests on nothing, so it is kept at its height first.
    expect(textOf(BALANCED, 'shelf-1').checks).toEqual([KEEP, LEVEL])
    expect(textOf(BALANCED, 'rod-2').checks).toEqual([LEVEL])
    // A shelf that lies on boards is also checked against them.
    expect(textOf(BALANCED, 'shelf-5').checks).toEqual([LEVEL, FLAT])
    expect(stepText({ ...rowOf(SPLIT, 'shelf-1'), meets: [joint('on_top', null, 'Divider 1')] }, 2304).checks).toEqual([LEVEL, FLAT])
    // A shelf that a divider hangs under lies on nothing at its own step, and the divider
    // is checked for standing straight once it is fixed under the shelf.
    expect(textOf(SPLIT, 'shelf-1').checks).toEqual([KEEP, LEVEL])
    expect(textOf(SPLIT, 'divider-1').checks).toEqual([UP])
    // A toe kick stands on the floor: nothing to check that these steps can say.
    expect(textOf(BALANCED, 'kick-1').checks).toEqual([])
    // Made by hand: a shelf that only the two side walls hold is still checked for level.
    const walls = [joint('end_at_wall', 'left', null, 'left_wall'), joint('end_at_wall', 'right', null, 'right_wall')]
    expect(stepText({ ...rowOf(OLD, 'shelf-5'), meets: walls, after: [] }, 2304).checks).toEqual([LEVEL])
  })

  it('tells the builder to keep a shelf at its height while it is screwed, when an end of it is on a face: before the check for level', () => {
    const shelf = (meets) => stepText({ ...rowOf(BALANCED, 'shelf-1'), meets }, 2304).checks
    const face = (end, to) => joint('end_on_face', end, to)
    // Both ends on faces, one end on a face, and an end on the face of a divider.
    expect(shelf([face('left', 'Panel 1'), face('right', 'Panel 2')])).toEqual([KEEP, LEVEL])
    expect(shelf([face('left', 'Panel 1'), joint('end_at_wall', 'right', null, 'right_wall')])).toEqual([KEEP, LEVEL])
    expect(shelf([face('left', 'Divider 1'), face('right', 'Panel 2')])).toEqual([KEEP, LEVEL])
    // One end on a face and the other lying on a board: all three lines, in this order.
    expect(shelf([face('left', 'Panel 1'), joint('on_top', null, 'Panel 2')])).toEqual([KEEP, LEVEL, FLAT])
    // A shelf that only lies on other boards rests on them, and one that only walls hold
    // has no board to be clamped to.
    expect(shelf([joint('on_top', null, 'Panel 1'), joint('on_top', null, 'Panel 2')])).toEqual([LEVEL, FLAT])
    expect(shelf([joint('end_at_wall', 'left', null, 'left_wall')])).toEqual([LEVEL])
    // A rail, a toe kick and a rod end on faces too, and are not held up this way.
    for (const id of ['rail-1', 'kick-1', 'rod-1']) {
      expect(rowOf(BALANCED, id).meets.some((each) => each.kind === 'end_on_face'), id).toBe(true)
      expect(textOf(BALANCED, id).checks, id).not.toContain(KEEP)
    }
    // Nor is a divider that hangs under a shelf, or a panel.
    expect(textOf(SPLIT, 'divider-1').checks).not.toContain(KEEP)
    expect(stepText({ ...rowOf(BALANCED, 'panel-1'), meets: [face('left', 'Panel 2')] }, 2304).checks).toEqual([UP, HOLD])
  })

  it('leaves that line out for a shelf with no screw at any end that is on a face', () => {
    const shelf = (meets, bare) => stepText({ ...rowOf(BALANCED, 'shelf-1'), meets }, 2304, { bare }).checks
    const face = (end, to) => joint('end_on_face', end, to)
    const both = [face('left', 'Panel 1'), face('right', 'Panel 2')]
    // Both ends too short for a pocket hole: no screw goes in, so there is nothing to wait for.
    expect(shelf(both, [{ end: 'left', to: 'Panel 1' }, { end: 'right', to: 'Panel 2' }])).toEqual([LEVEL])
    // One end with screws is enough for the line.
    expect(shelf(both, [{ end: 'left', to: 'Panel 1' }])).toEqual([KEEP, LEVEL])
    expect(shelf(both, [])).toEqual([KEEP, LEVEL])
    // A bare place that is not one of its ends on a face does not take the line away.
    expect(shelf(both, [{ end: null, to: 'Divider 1' }, { end: 'left', to: 'Panel 2' }])).toEqual([KEEP, LEVEL])
    // Given no row of the joinery, or one from before it named such ends, the line is there.
    expect(stepText({ ...rowOf(BALANCED, 'shelf-1'), meets: both }, 2304).checks).toEqual([KEEP, LEVEL])
    expect(stepText({ ...rowOf(BALANCED, 'shelf-1'), meets: both }, 2304, {}).checks).toEqual([KEEP, LEVEL])
    expect(stepText({ ...rowOf(BALANCED, 'shelf-1'), meets: both }, 2304, null).checks).toEqual([KEEP, LEVEL])

    // The golden plan whose lowest tower shelf is 1/2 in deep: its note says that no screw
    // joins it to the panels, and its step does not speak of its screws.
    const short = caseOf('Balanced with the lowest tower shelf 1/2 in deep')
    const at = short.result.steps.findIndex((step) => step.part === 'shelf-1')
    const row = buildSteps(short.result).steps[at]
    const join = joinSteps(short.result)[at]
    expect(join.bare).toEqual([{ end: 'left', to: 'Panel 1' }, { end: 'right', to: 'Panel 2' }])
    expect(row.notes.join(' ')).toMatch(/no screw joins the two/)
    expect(stepText(row, widthOf(short), join).checks).toEqual([LEVEL])
    expect(stepText(row, widthOf(short)).checks).toEqual([KEEP, LEVEL])
    // Every other shelf of that plan between panels keeps the line.
    const others = buildSteps(short.result).steps.map((step, i) => [step, joinSteps(short.result)[i]]).filter(([step]) => step.type === 'shelf' && step.id !== 'shelf-1' && step.meets.some((each) => each.kind === 'end_on_face'))
    expect(others).toHaveLength(3)
    for (const [step, its] of others) expect(stepText(step, widthOf(short), its).checks, step.label).toEqual([KEEP, LEVEL])
  })

  it('has that line on every shelf of the golden plans with an end on a face, and on no other step', () => {
    let kept = 0
    for (const c of fixtures.cases) {
      for (const step of buildSteps(c.result).steps) {
        const { checks } = stepText(step, widthOf(c))
        const name = `${c.name}: ${step.label}`
        const onFace = step.type === 'shelf' && step.meets.some((each) => each.kind === 'end_on_face')
        expect(checks.includes(KEEP), name).toBe(onFace)
        if (!onFace) continue
        // Once, and directly before the check for level.
        expect(checks.filter((line) => line === KEEP), name).toHaveLength(1)
        expect(checks[checks.indexOf(KEEP) + 1], name).toBe(LEVEL)
        kept += 1
      }
    }
    // The four tower shelves of each of the six plans of Balanced, and the twelve of
    // Shelving. Hanging has only a top shelf, which lies on its panels.
    expect(kept).toBe(36)
  })

  it('gives a board that nothing holds its size and its caption only', () => {
    expect(stepText(looseRow(), 2304)).toEqual({
      title: 'Divider 1',
      size: '10 9/16 in long, 13 1/4 in wide, 3/4 in thick',
      caption: 'Stand it up, 10 9/16 in high, with its bottom edge 24 11/16 in from the floor, its back edge against the back wall and its left face 39 1/8 in from the left wall.',
      meets: [],
      studs: [],
      checks: [],
    })
    // The same for a shelf, made by hand: it is level by the design, but nothing here holds it.
    expect(stepText({ ...rowOf(BALANCED, 'shelf-1'), meets: [], after: [] }, 2304)).toMatchObject({ meets: [], studs: [], checks: [] })
  })

  it('gives every step of every golden plan the same fields, in whole sentences', () => {
    let count = 0
    for (const c of fixtures.cases) {
      for (const step of buildSteps(c.result).steps) {
        const text = stepText(step, widthOf(c))
        const name = `${c.name}: ${step.label}`
        expect(Object.keys(text), name).toEqual(['title', 'size', 'caption', 'meets', 'checks', 'studs'])
        expect(text.title, name).toBe(step.label)
        expect(text.size, name).toMatch(/^\d[\d /]* in long(, \d[\d /]* in wide, \d[\d /]* in thick)?$/)
        expect(text.checks.length, name).toBeLessThanOrEqual(3)
        for (const sentence of sentences(text)) {
          count++
          // One sentence: a capital first, a full stop last and none between.
          expect(sentence, name).toMatch(/^[A-Z][^.]*\.$/)
          expect(sentence, name).not.toMatch(/undefined|null|NaN| {2}/)
        }
      }
    }
    // The nine plans that are ready have 135 steps between them, and 36 of those are
    // shelves with the line about keeping them at their height.
    expect(count).toBe(558)
  })

  it('never says how two boards are joined: a screw is named only for a wall stud', () => {
    const withStuds = []
    for (const c of fixtures.cases) {
      for (const step of buildSteps(c.result).steps) {
        const text = stepText(step, widthOf(c))
        // One line speaks of the screws of a shelf and of a clamp: it says to keep the
        // shelf where it is while they go in, and names no screw and no way to join.
        for (const sentence of boardWords(text).filter((each) => each !== KEEP)) {
          expect(sentence, `${c.name}: ${step.label}`).not.toMatch(/screw|nail|glue|dowel|pocket|drill|saw|jig|router|clamp|hammer|bracket/i)
        }
        if (text.studs.length > 0) withStuds.push(`${c.name.slice(0, 25)}: ${step.label}`)
      }
    }
    expect(withStuds).toEqual(['Hanging with studs marked: Rail 1'])
    expect(KEEP).not.toMatch(/nail|glue|dowel|pocket|drill|saw|jig|router|hammer|bracket|\d/i)
  })

  it('names every board a step meets, once, and the floor where a board stands on it', () => {
    const label = /(Panel|Shelf|Rail|Divider|Toe kick|Rod) \d+/g
    for (const c of fixtures.cases) {
      for (const step of buildSteps(c.result).steps) {
        const text = stepText(step, widthOf(c))
        const name = `${c.name}: ${step.label}`
        const held = step.meets.filter((each) => each.to !== null).map((each) => each.to)
        expect((text.meets.join(' ').match(label) ?? []).toSorted(), name).toEqual(held.toSorted())
        // The floor and the back wall are in the caption, not in a sentence of their own.
        const kinds = step.meets.map((each) => each.kind)
        expect(text.caption.includes('on the floor'), name).toBe(kinds.includes('on_floor'))
        expect(kinds.includes('at_back_wall'), name).toBe(step.type === 'rail')
        if (step.type === 'rail') expect(text.caption, name).toContain('flat against the back wall')
        // An end at a side wall is said for every board that runs from side to side, and
        // an end that only the wall holds is always one of them.
        const lying = step.type !== 'panel' && step.type !== 'divider'
        const atWalls = lying ? Number(step.box.x0 === 0) + Number(step.box.x1 === widthOf(c)) : 0
        expect(text.meets.filter((sentence) => sentence.endsWith(' wall.')), name).toHaveLength(atWalls)
        expect(kinds.filter((kind) => kind === 'end_at_wall').length, name).toBeLessThanOrEqual(atWalls)
      }
    }
  })

  it('leaves the row unchanged, and gives nothing of it back', () => {
    const row = freeze(structuredClone(rowOf(STUDS, 'rail-1')))
    const before = JSON.stringify(row)
    const first = stepText(row, 2304)
    expect(JSON.stringify(row)).toBe(before)

    // Changing the words changes nothing in the row, nor the next words.
    const copy = structuredClone(first)
    first.meets.push('changed')
    first.studs.push('changed')
    first.checks.push('changed')
    expect(stepText(row, 2304)).toEqual(copy)

    // The same for the lists with nothing in them: each step gets its own.
    const loose = looseRow()
    const empty = stepText(loose, 2304)
    empty.meets.push('changed')
    empty.studs.push('changed')
    empty.checks.push('changed')
    expect(stepText(loose, 2304)).toMatchObject({ meets: [], studs: [], checks: [] })
  })
})

describe('studInfo', () => {
  it('gives the lines about the wall screws that only say more: how many, and which screw', () => {
    const rail = rowOf(STUDS, 'rail-1')
    expect(studInfo(rail)).toEqual(['Put 1 screw into each stud.', `Use this screw: ${SCREW}.`])
    // The line that says where to screw is the thing to do, and is not one of them.
    expect(textOf(STUDS, 'rail-1').studs).toEqual(['Screw it into the studs at 8 in and 24 in from the left wall.', ...studInfo(rail)])
  })

  it('gives none for a rail with no found stud, a shelf or a rod', () => {
    expect(studInfo(rowOf(STUDS, 'rail-2'))).toEqual([])
    expect(studInfo(rowOf(BALANCED, 'shelf-1'))).toEqual([])
    expect(studInfo(rowOf(BALANCED, 'rod-1'))).toEqual([])
  })

  it('gives, at every step of every golden plan, all the wall screw lines but the first', () => {
    for (const c of fixtures.cases) {
      for (const row of buildSteps(c.result).steps) {
        expect(studInfo(row), `${c.name}: ${row.label}`).toEqual(stepText(row, widthOf(c)).studs.slice(1))
      }
    }
  })
})

describe('takesLevel', () => {
  it('is so for a board that is checked for level or for standing straight up, and for no other', () => {
    for (const c of fixtures.cases) {
      for (const row of buildSteps(c.result).steps) {
        const checks = stepText(row, widthOf(c)).checks
        expect(takesLevel(row), `${c.name}: ${row.label}`).toBe(checks.includes(LEVEL) || checks.includes(UP))
      }
    }
  })

  it('is not so for a toe kick, nor for a board that nothing holds', () => {
    expect(takesLevel(rowOf(BALANCED, 'kick-1'))).toBe(false)
    expect(takesLevel(looseRow())).toBe(false)
    expect(takesLevel(rowOf(BALANCED, 'panel-1'))).toBe(true)
  })

  it('is so for a board that hangs under a shelf: it is held, and checked for standing straight up', () => {
    expect(takesLevel(rowOf(SPLIT, 'divider-1'))).toBe(true)
  })
})