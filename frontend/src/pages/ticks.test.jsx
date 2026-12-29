// The boxes ticked on the instructions of a design: their keys, and which lines get a box.
// How the ticks are loaded and saved is tested in useTicks.test.jsx.
import { describe, it, expect } from 'vitest'

import { taskLines, tickKey } from './ticks'
import { buildSteps } from './buildSteps'
import { joinSteps } from './joinSteps'
import { joinText } from './joinText'
import { stepText } from './stepText'
import fixtures from '../engine/fixtures/assembly.json'

// A step of the sheet made by hand, with a line of every kind.
const STEP = {
  n: 2,
  id: 'rail-1',
  caption: 'Hold it against the wall.',
  before: ['Drill it first.'],
  meets: ['Its left end meets Panel 1.'],
  checks: ['Check that it is level.'],
  studs: ['Screw it into the studs.', 'Put 1 screw into each stud.', 'Use this screw: a wall screw.'],
  fix: ['Drive 2 screws into Panel 1.', 'Use this screw in the pocket holes: a pocket screw.'],
  notes: ['A note.'],
}

describe('tickKey', () => {
  it('is the id of the board of the step, where the board is, and the words of the line', () => {
    expect(tickKey({ id: 'shelf-1', place: '0,960,1128,1152,0,448' }, 'Check that it is level.')).toBe('shelf-1@0,960,1128,1152,0,448|Check that it is level.')
  })

  it('is the id and the words for a step that does not say where its board is', () => {
    expect(tickKey({ id: 'shelf-1' }, 'Check that it is level.')).toBe('shelf-1|Check that it is level.')
    expect(tickKey({ id: 'shelf-1', place: '' }, 'Check that it is level.')).toBe('shelf-1|Check that it is level.')
  })

  it('differs for one line on two boards, for two lines on one board, and for one board in two places', () => {
    const keys = [
      tickKey({ id: 'shelf-1', place: '0,960,1128,1152,0,448' }, 'Check that it is level.'),
      tickKey({ id: 'shelf-2', place: '0,960,1128,1152,0,448' }, 'Check that it is level.'),
      tickKey({ id: 'shelf-1', place: '0,960,1128,1152,0,448' }, 'Check that it sits flat.'),
      // The same shelf moved up 2 in: what was ticked on it is to do again.
      tickKey({ id: 'shelf-1', place: '0,960,1192,1216,0,448' }, 'Check that it is level.'),
    ]
    expect(new Set(keys).size).toBe(4)
  })
})

describe('taskLines', () => {
  it('gives a box to what is done before, where the board goes, the checks, the wall screws and what fixes it, in the order read', () => {
    expect(taskLines(STEP)).toEqual([
      'Drill it first.',
      'Hold it against the wall.',
      'Check that it is level.',
      'Screw it into the studs.', 'Put 1 screw into each stud.', 'Use this screw: a wall screw.',
      'Drive 2 screws into Panel 1.', 'Use this screw in the pocket holes: a pocket screw.',
    ])
  })

  it('gives none to what the board meets, nor to its notes', () => {
    expect(taskLines(STEP)).not.toContain('Its left end meets Panel 1.')
    expect(taskLines(STEP)).not.toContain('A note.')
  })

  it('gives none to the lines in `info`, which only say more about the line before them', () => {
    const info = ['Put 1 screw into each stud.', 'Use this screw: a wall screw.', 'Use this screw in the pocket holes: a pocket screw.']
    expect(taskLines({ ...STEP, info })).toEqual(['Drill it first.', 'Hold it against the wall.', 'Check that it is level.', 'Screw it into the studs.', 'Drive 2 screws into Panel 1.'])
  })

  it('gives a box to how the board goes into its place, directly after where it goes', () => {
    const how = ['Push it into its sockets.']
    expect(taskLines({ ...STEP, how })).toEqual([
      'Drill it first.',
      'Hold it against the wall.',
      'Push it into its sockets.',
      'Check that it is level.',
      'Screw it into the studs.', 'Put 1 screw into each stud.', 'Use this screw: a wall screw.',
      'Drive 2 screws into Panel 1.', 'Use this screw in the pocket holes: a pocket screw.',
    ])
    // A step with an empty `how` is as one with none.
    expect(taskLines({ ...STEP, how: [] })).toEqual(taskLines(STEP))
    // A line of it that is in `info` gets no box, like any other.
    expect(taskLines({ ...STEP, how, info: how })).toEqual(taskLines(STEP))
  })

  it('gives a box to the line that keeps a shelf at its height and to the line that tries a rod in its place: each is a thing to do', () => {
    // The words of two steps of a golden plan, put together as the sheet does it.
    const plan = fixtures.cases.find((c) => c.name.startsWith('Balanced at 72 x 96 x 24 in with drawers')).result
    const joins = joinSteps(plan)
    const wordsOf = (id) => {
      const step = buildSteps(plan).steps.find((each) => each.id === id)
      return { ...stepText(step, 2304), ...joinText(joins.find((each) => each.id === id), step.label) }
    }
    const keep = 'Keep it at that height while its screws go in: clamp it to the boards its ends meet, or rest it on two scraps cut to the same length, one under each end.'
    const shelf = taskLines(wordsOf('shelf-1'))
    expect(shelf).toContain(keep)
    expect(shelf[shelf.indexOf(keep) + 1]).toBe('Check that it is level.')
    const rod = taskLines(wordsOf('rod-1'))
    const fit = rod.findIndex((line) => line.startsWith('Before the sockets go on, hold it between '))
    expect(fit).toBe(1)
    expect(rod[0]).toMatch(/^Before it is hung, check that /)
    expect(rod[2]).toMatch(/^Screw the closed rod socket /)
  })

  it('gives the caption a box when the step has nothing else', () => {
    expect(taskLines({ caption: 'Put it up.', meets: [], checks: [], studs: [], notes: [] })).toEqual(['Put it up.'])
  })

  it('leaves the step unchanged', () => {
    const was = JSON.stringify(STEP)
    taskLines(STEP).push('changed')
    expect(JSON.stringify(STEP)).toBe(was)
  })
})