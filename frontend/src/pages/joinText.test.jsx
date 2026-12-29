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
const SPLIT = wordsOf('Balanced with the top drawer split')
const SHELVING = wordsOf('Shelving at 72 x 96 x 24 in')

const SCREW = 'Use this screw in the pocket holes: 1 1/4 in coarse-thread washer-head pocket-hole screw.'
const PACKED = 'the screws packed with the sockets'
const TRIM = 'it should be a little shorter than the space, and if it is not, trim it.'

// A row made by hand, with nothing in it but what is given.
const row = (fields) => ({ id: 'board-1', drill: [], drive: [], supports: [], ...fields })
const holes = (end, fields = {}) => ({ end, face: 'under', from: 'back', at: [inches(1), inches(7), inches(13)], into: 'Panel 1', ...fields })

describe('joinText', () => {
  it('says which holes to drill under a shelf before it goes up, and what fixes it after', () => {
    expect(BALANCED.get('Shelf 1')).toEqual({
      before: ['Before it goes up, drill 3 pocket holes in its underside at each end, 1 in, 7 in and 13 in from its back edge, for the screws into Panel 1 and Panel 2.'],
      how: [],
      fix: [
        'Drive 3 screws through the pocket holes at its left end into Panel 1.',
        'Drive 3 screws through the pocket holes at its right end into Panel 2.',
        SCREW,
      ],
    })
  })

  it('says the same of a rail and of a toe kick, each in its own face and from its bottom edge', () => {
    // The right end of Rail 1 faces Rail 2 through Panel 1, so its holes are 1/4 in nearer
    // the bottom edge than those at its left end, and each end has its own sentence.
    expect(BALANCED.get('Rail 1')).toEqual({
      before: [
        'Before it goes up, drill 2 pocket holes in its front face at its left end, 1 in and 2 1/2 in from its bottom edge, for the screws into Panel 3.',
        'Before it goes up, drill 2 pocket holes in its front face at its right end, 3/4 in and 2 1/4 in from its bottom edge, for the screws into Panel 1.',
      ],
      how: [],
      fix: [
        'Drive 2 screws through the pocket holes at its left end into Panel 3.',
        'Drive 2 screws through the pocket holes at its right end into Panel 1.',
        SCREW,
      ],
    })
    expect(BALANCED.get('Toe kick 1').before).toEqual(['Before it goes up, drill 2 pocket holes in its back face at each end, 1 in and 2 1/2 in from its bottom edge, for the screws into Panel 1 and Panel 2.'])
  })

  it('gives a board between two panels a sentence for each end where the engine has moved its holes apart from another board\'s', () => {
    // Rail 2 faces Rail 1 through Panel 1 and Rail 3 through Panel 2: up at its left end,
    // down at its right end.
    expect(BALANCED.get('Rail 2').before).toEqual([
      'Before it goes up, drill 2 pocket holes in its front face at its left end, 1 1/4 in and 2 3/4 in from its bottom edge, for the screws into Panel 1.',
      'Before it goes up, drill 2 pocket holes in its front face at its right end, 3/4 in and 2 1/4 in from its bottom edge, for the screws into Panel 2.',
    ])
    expect(BALANCED.get('Rail 3').before).toEqual([
      'Before it goes up, drill 2 pocket holes in its front face at its left end, 1 1/4 in and 2 3/4 in from its bottom edge, for the screws into Panel 2.',
      'Before it goes up, drill 2 pocket holes in its front face at its right end, 1 in and 2 1/2 in from its bottom edge, for the screws into Panel 4.',
    ])
    // The lowest shelves of the two towers of Shelving face each other through Panel 2.
    expect(SHELVING.get('Shelf 1').before).toEqual([
      'Before it goes up, drill 3 pocket holes in its underside at its left end, 1 in, 7 in and 13 in from its back edge, for the screws into Panel 1.',
      'Before it goes up, drill 3 pocket holes in its underside at its right end, 3/4 in, 6 3/4 in and 12 3/4 in from its back edge, for the screws into Panel 2.',
    ])
    expect(SHELVING.get('Shelf 2').before).toEqual([
      'Before it goes up, drill 3 pocket holes in its underside at its left end, 1 1/4 in, 7 1/4 in and 13 1/4 in from its back edge, for the screws into Panel 2.',
      'Before it goes up, drill 3 pocket holes in its underside at its right end, 1 in, 7 in and 13 in from its back edge, for the screws into Panel 4.',
    ])
    // The screws are driven as before: as many at each end.
    expect(SHELVING.get('Shelf 1').fix).toEqual(['Drive 3 screws through the pocket holes at its left end into Panel 1.', 'Drive 3 screws through the pocket holes at its right end into Panel 2.', SCREW])
  })

  it('has a board that hangs under a shelf drilled at its top and screwed up into the shelf at its own step', () => {
    expect(SPLIT.get('Divider 1')).toEqual({
      before: ['Before it goes up, drill 3 pocket holes in its left face at its top end, 1 in, 6 5/8 in and 12 1/4 in from its back edge, for the screws into Shelf 1.'],
      how: [],
      fix: ['Drive 3 screws through the pocket holes at its top end into Shelf 1.', SCREW],
    })
    // The shelf is fixed at its two ends at its own step, as with no divider under it.
    expect(SPLIT.get('Shelf 1')).toEqual(BALANCED.get('Shelf 1'))
    expect(SPLIT.get('Shelf 1').fix.join(' ')).not.toMatch(/up into it|Divider/)
  })

  it('has a panel drilled at its top for the shelf that comes later, with nothing to fix at its own step', () => {
    expect(BALANCED.get('Panel 1')).toEqual({
      before: ['Before it goes up, drill 3 pocket holes in its left face at its top end, 1 in, 7 in and 13 in from its back edge, for the screws into Shelf 5.'],
      how: [],
      fix: [],
    })
    // The panel at the left wall is drilled in its other face.
    expect(BALANCED.get('Panel 3').before[0]).toContain('in its right face at its top end')
  })

  it('fixes the top shelf through the holes of the panels under it, in one sentence', () => {
    expect(BALANCED.get('Shelf 5')).toEqual({
      before: [],
      how: [],
      fix: ['Drive screws up into it through the pocket holes at the top of Panel 1, Panel 2, Panel 3 and Panel 4: 3 at each.', SCREW],
    })
    // Over one panel only, the count is in the sentence.
    const one = joinText(row({ drive: [{ board: 'Panel 1', end: 'top', into: 'Shelf 5', count: 3, screw: 'a screw' }] }), 'Shelf 5')
    expect(one.fix).toEqual(['Drive 3 screws up into it through the pocket holes at the top of Panel 1.', 'Use this screw in the pocket holes: a screw.'])
  })

  it('says where the two supports of a rod go, with what they are fixed, and how the rod goes in', () => {
    expect(BALANCED.get('Rod 1')).toEqual({
      before: [
        'Before it is hung, check that the screws packed with the sockets are shorter than the panel is thick.',
        `Before the sockets go on, hold it between the right face of Panel 3 and the left face of Panel 1, where it will hang: ${TRIM}`,
        'Screw the closed rod socket to the right face of Panel 3 and the open one, with its opening up, to the left face of Panel 1, each with 3 of those screws and with its middle 80 1/2 in from the floor and 11 in from the back wall.',
      ],
      how: ['Push one end into the closed socket, then lower the other end into the open one.'],
      fix: [],
    })
  })

  it('has the screws of a rod checked, and then the rod tried in its place, before the line that screws its sockets on, on every rod of the golden plans', () => {
    let rods = 0
    for (const words of [...BALANCED.values(), ...OLD.values(), ...SPLIT.values(), ...SHELVING.values()].filter((each) => each.before.some((line) => line.includes('rod socket')))) {
      expect(words.before).toHaveLength(3)
      expect(words.before[0]).toMatch(/^Before it is hung, check that the screws packed with the sockets? are shorter than the panel is thick\.$/)
      expect(words.before[1]).toMatch(/^Before the (sockets go|socket goes) on, hold it between /)
      expect(words.before[2]).toMatch(/^Screw the (closed|open) rod socket/)
      // Nothing about the screws, the length or the opening is left for after the sockets are on.
      expect([...words.how, ...words.fix].join(' ')).not.toMatch(/shorter|opening|trim/)
      rods += 1
    }
    expect(rods).toBeGreaterThan(6)
  })

  it('has the rod held in the space it will hang in before a socket goes on, with no number in the line: the cut list has taken a starting value off it', () => {
    // Left to right: the face the closed socket goes on, then the face the open one goes on.
    expect(BALANCED.get('Rod 3').before[1]).toBe(`Before the sockets go on, hold it between the right face of Panel 2 and the left face of Panel 4, where it will hang: ${TRIM}`)
    for (const words of [...BALANCED.values(), ...OLD.values(), ...SHELVING.values()]) {
      for (const line of words.before.filter((each) => each.includes('hold it between'))) {
        expect(line.endsWith(TRIM), line).toBe(true)
        // The only numbers in it are those in the names of the boards.
        expect(line.replace(/(Panel|Divider) \d+/g, ''), line).not.toMatch(/\d/)
      }
    }
    // No other board is tried in its place this way.
    for (const [label, words] of BALANCED) {
      expect(words.before.some((line) => line.includes('hold it between')), label).toBe(label.startsWith('Rod'))
    }
  })

  it('words that line for one face and the wall for a rod with one socket, the left of the two first', () => {
    // In this plan Rod 1 runs from the left wall to Panel 1, and Rod 3 from Panel 2 to the right wall.
    expect(OLD.get('Rod 1').before[1]).toBe(`Before the socket goes on, hold it between the left wall and the left face of Panel 1, where it will hang: ${TRIM}`)
    expect(OLD.get('Rod 3').before[1]).toBe(`Before the socket goes on, hold it between the right face of Panel 2 and the right wall, where it will hang: ${TRIM}`)
  })

  it('says that the open socket goes with its opening up where it is screwed on, and of the closed one says nothing', () => {
    const support = (fields) => ({ board: 'Panel 1', face: 'left', support: 'open', screws: 3, up: inches(60), out: inches(12), screw: PACKED, ...fields })
    const open = joinText(row({ supports: [support()] }), 'Rod 1')
    expect(open.before).toHaveLength(3)
    expect(open.before[2]).toBe('Screw the open rod socket, with its opening up, to the left face of Panel 1, with 3 of those screws and with its middle 60 in from the floor and 12 in from the back wall.')
    const closed = joinText(row({ supports: [support({ board: 'Panel 2', face: 'right', support: 'closed' })] }), 'Rod 1')
    expect(closed.before).toHaveLength(3)
    expect(closed.before[2]).toBe('Screw the closed rod socket to the right face of Panel 2, with 3 of those screws and with its middle 60 in from the floor and 12 in from the back wall.')
    expect(closed.before.join(' ')).not.toMatch(/opening/)
    // Neither has a second socket to hang the rod in.
    expect(open.how).toEqual([])
    expect(closed.how).toEqual([])
  })

  it('says how a rod goes in only in `how`, and for no other board', () => {
    const push = 'Push one end into the closed socket, then lower the other end into the open one.'
    for (const [label, words] of BALANCED) {
      expect(words.how, label).toEqual(label.startsWith('Rod') ? [push] : [])
      expect([...words.before, ...words.fix], label).not.toContain(push)
    }
  })

  it('says only where the one support goes for a rod whose other end is at a side wall', () => {
    // In this plan Rod 1 runs from the left wall to Panel 1.
    expect(OLD.get('Rod 1')).toEqual({
      before: [
        'Before it is hung, check that the screws packed with the socket are shorter than the panel is thick.',
        `Before the socket goes on, hold it between the left wall and the left face of Panel 1, where it will hang: ${TRIM}`,
        'Screw the open rod socket, with its opening up, to the left face of Panel 1, with 3 of those screws and with its middle 80 1/2 in from the floor and 11 in from the back wall.',
      ],
      how: [],
      fix: [],
    })
  })

  it('speaks of one socket throughout the step of a rod with one, and of the sockets on the step of a rod with two', () => {
    for (const label of ['Rod 1', 'Rod 2', 'Rod 3']) {
      const one = [...OLD.get(label).before, ...OLD.get(label).how].join(' ')
      expect(one, label).toMatch(/packed with the socket are/)
      expect(one, label).not.toMatch(/sockets/)
      const two = BALANCED.get(label).before.join(' ')
      expect(two, label).toMatch(/packed with the sockets are/)
      expect(two, label).toMatch(/Before the sockets go on/)
    }
  })

  it('speaks of one end where a board has holes at one end only', () => {
    // In this plan Rail 1 runs from the left wall to Panel 1: nothing in the plan holds its left end.
    expect(OLD.get('Rail 1')).toEqual({
      before: ['Before it goes up, drill 2 pocket holes in its front face at its right end, 3/4 in and 2 1/4 in from its bottom edge, for the screws into Panel 1.'],
      how: [],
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
    const rod = joinText(row({ supports: [support] }), 'Rod 1')
    expect(rod.before[0]).toBe('Before it is hung, check that its own screws are shorter than the panel is thick.')
    expect(rod.before[2]).toBe('Screw the open rod socket, with its opening up, to the left face of Panel 1, with 2 of those screws and with its middle 60 in from the floor and 12 in from the back wall.')
  })

  it('has nothing to say for a board with nothing to join', () => {
    expect(joinText(row({}), 'Panel 9')).toEqual({ before: [], how: [], fix: [] })
  })

  it('says every hole and every screw of the golden plan for Balanced, in whole sentences', () => {
    const all = [...BALANCED.values()]
    expect(all).toHaveLength(16)
    const lines = all.flatMap((words) => [...words.before, ...words.how, ...words.fix])
    for (const line of lines) {
      expect(line).toMatch(/^[A-Z].*\.$/)
      expect(line).not.toMatch(/undefined|null|NaN|\[object|  /)
    }
    // 4 panels, 3 rails, the toe kick and 4 shelves are drilled, and 3 rods have supports.
    // Each rail has a sentence for each end: the holes of its two ends are at other places.
    expect(all.filter((words) => words.before.some((line) => line.includes('drill'))).map((words) => words.before.length)).toEqual([1, 1, 2, 1, 2, 1, 2, 1, 1, 1, 1, 1])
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

describe('the screws driven up into a shelf from the boards under it', () => {
  const under = (board, count) => ({ board, end: 'top', into: 'Shelf 5', count, screw: 'a pocket screw' })

  it('says "at each" when every board under it has as many holes', () => {
    expect(joinText(row({ drive: [under('Panel 1', 3), under('Panel 2', 3)] }), 'Shelf 5').fix[0]).toBe('Drive screws up into it through the pocket holes at the top of Panel 1 and Panel 2: 3 at each.')
  })

  it('gives each board its own number when they differ, so the sentence agrees with the screws to have ready', () => {
    const text = joinText(row({ drive: [under('Panel 1', 3), under('Panel 2', 3), under('Panel 3', 2)] }), 'Shelf 5')
    expect(text.fix[0]).toBe('Drive screws up into it through the pocket holes at the top of Panel 1, Panel 2 and Panel 3: 3 at Panel 1, 3 at Panel 2 and 2 at Panel 3.')
    expect(text.fix[0]).not.toMatch(/at each/)
  })

  it('still says how many for one board under it', () => {
    expect(joinText(row({ drive: [under('Divider 1', 3)] }), 'Shelf 1').fix[0]).toBe('Drive 3 screws up into it through the pocket holes at the top of Divider 1.')
  })
})

describe('a joint for pocket-hole screws that has no holes', () => {
  // The golden plan for Balanced with Shelf 1 made 1 1/2 in deep: too short at both of its
  // ends for a pocket hole, so the engine gives those two joints no holes.
  const golden = fixtures.cases.find((c) => c.name.startsWith('Balanced at 72 x 96 x 24 in with drawers')).result
  const plan = joinery({ ...golden, nodes: golden.nodes.map((node) => (node.id === 'shelf-1' ? { ...node, box: { ...node.box, z1: inches(1.5) } } : node)) })
  const rows = joinSteps(plan)

  it('says nothing to drill and nothing to drive for its board, and names no screw', () => {
    expect(plan.joints.filter((joint) => joint.part === 'shelf-1').map((joint) => joint.holes)).toEqual([null, null])
    const shelf = rows.find((each) => each.id === 'shelf-1')
    expect(joinText(shelf, 'Shelf 1')).toEqual({ before: [], how: [], fix: [] })
    expect(joinInfo(shelf, 'Shelf 1')).toEqual([])
  })

  it('says every other step of the plan as before, in whole sentences', () => {
    const labels = new Map(plan.nodes.map((node) => [node.id, node.label]))
    for (const each of rows.filter((one) => one.id !== 'shelf-1')) {
      const words = joinText(each, labels.get(each.id))
      expect(words, each.id).toEqual(BALANCED.get(labels.get(each.id)))
      for (const line of [...words.before, ...words.how, ...words.fix]) expect(line).not.toMatch(/undefined|null|NaN|\[object/)
    }
  })
})