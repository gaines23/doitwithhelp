// The words for how the board of a step is joined: what to do before it goes up, and what
// fixes it once it is in place. Which holes and which screws is tested in joinSteps.test.jsx.
import { describe, it, expect } from 'vitest'

import { joinInfo, joinText } from './joinText'
import { joinSteps } from './joinSteps'
import { joinery } from '../engine'
import fixtures from '../engine/fixtures/assembly.json'

const inches = (n) => n * 32   // stored units are 1/32 in

// The words for every step of the golden plan whose name starts with these words, by the
// label of each step's board.
function wordsOf(start) {
  const plan = joinery(fixtures.cases.find((c) => c.name.startsWith(start)).result)
  const labels = new Map(plan.nodes.map((node) => [node.id, node.label]))
  return new Map(joinSteps(plan).map((row) => [labels.get(row.id), joinText(row, labels.get(row.id))]))
}
const BALANCED = wordsOf('Balanced at 72 x 96 x 24 in with drawers')
const OLD = wordsOf('Balanced as saved before panels stood at the side walls, measured')

const SCREW = 'Use this screw in the pocket holes: 1 1/4 in coarse-thread washer-head pocket-hole screw.'
const PACKED = 'the screws packed with the sockets'

// A row made by hand, with nothing in it but what is given.
const row = (fields) => ({ id: 'board-1', drill: [], drive: [], supports: [], ...fields })
const holes = (end, fields = {}) => ({ end, face: 'under', from: 'back', at: [inches(1), inches(7), inches(13)], into: 'Panel 1', ...fields })

describe('joinText', () => {
  it('says which holes to drill under a shelf before it goes up, and what fixes it after', () => {
    expect(BALANCED.get('Shelf 1')).toEqual({
      before: ['Before it goes up, drill 3 pocket holes in its underside at each end, 1 in, 7 in and 13 in from its back edge, for the screws into Panel 1 and Panel 2.'],
      fix: [
        'Drive 3 screws through the pocket holes at its left end into Panel 1.',
        'Drive 3 screws through the pocket holes at its right end into Panel 2.',
        SCREW,
      ],
    })
  })

  it('says the same of a rail and of a toe kick, each in its own face and from its bottom edge', () => {
    expect(BALANCED.get('Rail 1')).toEqual({
      before: ['Before it goes up, drill 2 pocket holes in its front face at each end, 1 in and 2 1/2 in from its bottom edge, for the screws into Panel 3 and Panel 1.'],
      fix: [
        'Drive 2 screws through the pocket holes at its left end into Panel 3.',
        'Drive 2 screws through the pocket holes at its right end into Panel 1.',
        SCREW,
      ],
    })
    expect(BALANCED.get('Toe kick 1').before).toEqual(['Before it goes up, drill 2 pocket holes in its back face at each end, 1 in and 2 1/2 in from its bottom edge, for the screws into Panel 1 and Panel 2.'])
  })

  it('has a panel drilled at its top for the shelf that comes later, with nothing to fix at its own step', () => {
    expect(BALANCED.get('Panel 1')).toEqual({
      before: ['Before it goes up, drill 3 pocket holes in its left face at its top end, 1 in, 7 in and 13 in from its back edge, for the screws into Shelf 5.'],
      fix: [],
    })
    // The panel at the left wall is drilled in its other face.
    expect(BALANCED.get('Panel 3').before[0]).toContain('in its right face at its top end')
  })

  it('fixes the top shelf through the holes of the panels under it, in one sentence', () => {
    expect(BALANCED.get('Shelf 5')).toEqual({
      before: [],
      fix: ['Drive screws up into it through the pocket holes at the top of Panel 1, Panel 2, Panel 3 and Panel 4: 3 at each.', SCREW],
    })
    // Over one panel only, the count is in the sentence.
    const one = joinText(row({ drive: [{ board: 'Panel 1', end: 'top', into: 'Shelf 5', count: 3, screw: 'a screw' }] }), 'Shelf 5')
    expect(one.fix).toEqual(['Drive 3 screws up into it through the pocket holes at the top of Panel 1.', 'Use this screw in the pocket holes: a screw.'])
  })

  it('says where the two supports of a rod go, with what they are fixed, and how the rod goes in', () => {
    expect(BALANCED.get('Rod 1')).toEqual({
      before: [
        'Before it is hung, screw the closed rod socket to the right face of Panel 3 and the open one to the left face of Panel 1, each with its middle 80 1/2 in from the floor and 11 in from the back wall.',
        'Fix each with 3 of the screws packed with the sockets, and check that they are shorter than the panel is thick.',
      ],
      fix: ['Push one end into the closed socket, then lower the other end into the open one, which has its opening up.'],
    })
  })

  it('says only where the one support goes for a rod whose other end is at a side wall', () => {
    // In this plan Rod 1 runs from the left wall to Panel 1.
    expect(OLD.get('Rod 1')).toEqual({
      before: [
        'Before it is hung, screw the open rod socket to the left face of Panel 1, with its middle 80 1/2 in from the floor and 11 in from the back wall.',
        'Fix it with 3 of the screws packed with the sockets, and check that they are shorter than the panel is thick.',
      ],
      fix: [],
    })
  })

  it('speaks of one end where a board has holes at one end only', () => {
    // In this plan Rail 1 runs from the left wall to Panel 1: nothing in the plan holds its left end.
    expect(OLD.get('Rail 1')).toEqual({
      before: ['Before it goes up, drill 2 pocket holes in its front face at its right end, 1 in and 2 1/2 in from its bottom edge, for the screws into Panel 1.'],
      fix: ['Drive 2 screws through the pocket holes at its right end into Panel 1.', SCREW],
    })
  })

  it('gives the two ends a sentence each when their holes differ', () => {
    const words = joinText(row({ drill: [holes('left'), holes('right', { at: [inches(1), inches(9)], into: 'Panel 2' })] }), 'Shelf 1')
    expect(words.before).toEqual([
      'Before it goes up, drill 3 pocket holes in its underside at its left end, 1 in, 7 in and 13 in from its back edge, for the screws into Panel 1.',
      'Before it goes up, drill 2 pocket holes in its underside at its right end, 1 in and 9 in from its back edge, for the screws into Panel 2.',
    ])
  })

  it('counts one hole and one screw as one', () => {
    const words = joinText(row({
      drill: [holes('bottom', { face: 'left', at: [inches(1.25)], into: 'Shelf 2' })],
      drive: [{ board: 'Divider 1', end: 'bottom', into: 'Shelf 2', count: 1, screw: 'a screw' }],
    }), 'Divider 1')
    expect(words.before).toEqual(['Before it goes up, drill 1 pocket hole in its left face at its bottom end, 1 1/4 in from its back edge, for the screws into Shelf 2.'])
    expect(words.fix[0]).toBe('Drive 1 screw through the pocket holes at its bottom end into Shelf 2.')
  })

  it('names the screw it is given, and the screws of the supports', () => {
    const drive = joinText(row({ drive: [{ board: 'Shelf 1', end: 'left', into: 'Panel 1', count: 3, screw: 'a short screw' }] }), 'Shelf 1')
    expect(drive.fix.at(-1)).toBe('Use this screw in the pocket holes: a short screw.')
    const support = { board: 'Panel 1', face: 'left', support: 'open', screws: 2, up: inches(60), out: inches(12), screw: 'its own screws' }
    expect(joinText(row({ supports: [support] }), 'Rod 1').before[1]).toBe('Fix it with 2 of its own screws, and check that they are shorter than the panel is thick.')
  })

  it('has nothing to say for a board with nothing to join', () => {
    expect(joinText(row({}), 'Panel 9')).toEqual({ before: [], fix: [] })
  })

  it('says every hole and every screw of the golden plan for Balanced, in whole sentences', () => {
    const all = [...BALANCED.values()]
    expect(all).toHaveLength(16)
    const lines = all.flatMap((words) => [...words.before, ...words.fix])
    for (const line of lines) {
      expect(line).toMatch(/^[A-Z].*\.$/)
      expect(line).not.toMatch(/undefined|null|NaN|\[object|  /)
    }
    // 4 panels, 3 rails, the toe kick and 4 shelves are drilled, and 3 rods have supports.
    expect(all.filter((words) => words.before.some((line) => line.includes('drill'))).map((words) => words.before.length)).toEqual(Array(12).fill(1))
    expect(lines.filter((line) => line.startsWith('Before it is hung'))).toHaveLength(3)
    // The screw is named once on each of the 9 steps that drive pocket screws.
    expect(lines.filter((line) => line === SCREW)).toHaveLength(9)
    expect(lines.filter((line) => line.includes(PACKED))).toHaveLength(3)
  })
})

describe('joinInfo', () => {
  // The rows and the labels of the golden plan for Balanced.
  const plan = joinery(fixtures.cases.find((c) => c.name.startsWith('Balanced at 72 x 96 x 24 in with drawers')).result)
  const labels = new Map(plan.nodes.map((node) => [node.id, node.label]))
  const rows = joinSteps(plan)

  it('gives the one line that names the pocket-hole screw, at a step that drives some', () => {
    const shelf = rows.find((each) => each.id === 'shelf-1')
    expect(joinInfo(shelf, 'Shelf 1')).toEqual([SCREW])
    // It is the last of the lines about those screws.
    expect(joinText(shelf, 'Shelf 1').fix.at(-1)).toBe(SCREW)
  })

  it('gives none at a step that drives no pocket-hole screw: a panel, or a rod', () => {
    expect(joinInfo(rows.find((each) => each.id === 'panel-1'), 'Panel 1')).toEqual([])
    expect(joinInfo(rows.find((each) => each.id === 'rod-1'), 'Rod 1')).toEqual([])
    expect(joinInfo(row({}), 'Panel 9')).toEqual([])
  })

  it('gives only lines that are in the words of the step, and never one that tells the reader to drive', () => {
    for (const each of rows) {
      const label = labels.get(each.id)
      const info = joinInfo(each, label)
      expect(info, label).toHaveLength(each.drive.length > 0 ? 1 : 0)
      for (const line of info) {
        expect(joinText(each, label).fix).toContain(line)
        expect(line).not.toMatch(/^Drive/)
      }
    }
  })
})