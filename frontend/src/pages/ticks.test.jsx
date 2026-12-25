// The boxes ticked on the instructions of a design: their keys, and which lines get a box.
// How the ticks are loaded and saved is tested in useTicks.test.jsx.
import { describe, it, expect } from 'vitest'

import { taskLines, tickKey } from './ticks'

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

  it('gives the caption a box when the step has nothing else', () => {
    expect(taskLines({ caption: 'Put it up.', meets: [], checks: [], studs: [], notes: [] })).toEqual(['Put it up.'])
  })

  it('leaves the step unchanged', () => {
    const was = JSON.stringify(STEP)
    taskLines(STEP).push('changed')
    expect(JSON.stringify(STEP)).toBe(was)
  })
})