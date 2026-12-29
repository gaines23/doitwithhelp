// More about one build step: the piece, what holds it, what it is drilled for, the tools
// and what to have ready. The rows come from the engine's own golden plans, through the
// joinery, buildSteps and joinSteps, so these tests break if any of them drift apart.
import { describe, it, expect } from 'vitest'

import { stepDetail } from './stepDetail'
import { buildSteps } from './buildSteps'
import { joinSteps } from './joinSteps'
import { stepText } from './stepText'
import { joinery, joineryLines } from '../engine'
import fixtures from '../engine/fixtures/assembly.json'

const BALANCED = 'Balanced at 72 x 96 x 24 in with drawers'
const OLD = 'Balanced as saved before panels stood at the side walls, measured'
const SPLIT = 'Balanced with the top drawer split'
const STUDS = 'Hanging with studs marked'
const READY = fixtures.cases.filter((c) => c.result.ready).map((c) => c.name)

// The two rows of every step of the golden plan whose name starts with these words.
function rowsOf(start) {
  const plan = joinery(fixtures.cases.find((c) => c.name.startsWith(start)).result)
  const joins = joinSteps(plan)
  return buildSteps(plan).steps.map((step, i) => ({ step, join: joins[i] }))
}
// More about the step of the board with this label, as { name: text }.
function about(start, label) {
  const { step, join } = rowsOf(start).find((each) => each.step.label === label)
  return Object.fromEntries(stepDetail(step, join).map((row) => [row.name, row.text]))
}

// A row of buildSteps and a row of joinSteps made by hand, with nothing but what is given.
const meet = (kind, end, to, fields = {}) => ({ kind, end, to, ground: null, studs: [], screws: null, screw: null, ...fields })
const row = (type, meets = []) => ({ n: 1, id: `${type}-1`, label: 'Board 1', type, meets })
const join = (fields = {}) => ({ id: 'board-1', drill: [], drive: [], supports: [], ...fields })

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

describe('stepDetail', () => {
  it('says what a panel is, that the floor holds it, and which later board its holes are for', () => {
    expect(about(BALANCED, 'Panel 3')).toEqual({
      'This piece': 'Panel 3, an upright panel',
      'Held by': 'the floor',
      Later: 'The pocket holes drilled in it now are for Shelf 5, which goes up at a later step.',
      Tools: 'a tape measure, a drill, a level and a pocket-hole jig',
    })
  })

  it('names the boards a shelf is held by, the left end first, and counts the screws driven at its step', () => {
    expect(about(BALANCED, 'Shelf 1')).toEqual({
      'This piece': 'Shelf 1, a shelf',
      'Held by': 'Panel 1 (at its left end) and Panel 2 (at its right end)',
      Tools: 'a tape measure, a drill, a level and a pocket-hole jig',
      'Have ready': '6 pocket-hole screws',
    })
  })

  it('names the left end of a rail before the right, whatever the order of its joints', () => {
    // The plan lists the right end of Rail 1 before its left end.
    const { step } = rowsOf(BALANCED).find((each) => each.step.label === 'Rail 1')
    expect(step.meets.map((each) => each.end)).toEqual([null, 'right', 'left'])
    expect(about(BALANCED, 'Rail 1')).toEqual({
      'This piece': 'Rail 1, a rail on the back wall',
      'Held by': 'Panel 3 (at its left end) and Panel 1 (at its right end)',
      Tools: 'a tape measure, a drill, a level and a pocket-hole jig',
      'Have ready': '4 pocket-hole screws',
    })
  })

  it('says the back wall holds a rail only when a screw goes into a found stud, and then says so first', () => {
    // No stud is marked as found in the Balanced closet: the note on the rail's step says so.
    const { step } = rowsOf(BALANCED).find((each) => each.step.label === 'Rail 1')
    expect(step.notes.join(' ')).toMatch(/no wall screw has a place yet/)
    expect(about(BALANCED, 'Rail 1')['Held by']).not.toMatch(/wall/)

    expect(about(STUDS, 'Rail 1')['Held by']).toBe('the back wall, Panel 2 (at its left end) and Panel 1 (at its right end)')
    // The second rail of that closet has only guessed studs behind it.
    expect(about(STUDS, 'Rail 2')['Held by']).toBe('Panel 1 (at its left end) and Panel 3 (at its right end)')
  })

  it('names the back wall in "Held by" at every step with a wall screw line, and at no other', () => {
    for (const name of READY) {
      const width = fixtures.cases.find((c) => c.name === name).design.zone.width.value
      for (const { step, join: joined } of rowsOf(name)) {
        const held = stepDetail(step, joined).find((each) => each.name === 'Held by')?.text ?? ''
        expect(held.includes('the back wall'), `${name}: ${step.label}`).toBe(stepText(step, width).studs.length > 0)
      }
    }
  })

  it('counts the wall screws of a rail with found studs: one for each stud it is screwed into', () => {
    expect(about(STUDS, 'Rail 1')['Have ready']).toBe('4 pocket-hole screws and 2 wall screws')
    // The second rail of that closet has only guessed studs behind it, so no wall screw.
    expect(about(STUDS, 'Rail 2')['Have ready']).toBe('4 pocket-hole screws')
    // Two screws into each of two studs are four.
    const rail = row('rail', [meet('at_back_wall', null, null, { ground: 'back_wall', studs: [256, 768], screws: 2, screw: 'a wall screw' })])
    expect(stepDetail(rail, join()).at(-1)).toEqual({ name: 'Have ready', text: '4 wall screws' })
  })

  it('names the boards a top shelf lies on as one entry, with no jig: its screws go through holes drilled before', () => {
    expect(about(BALANCED, 'Shelf 5')).toEqual({
      'This piece': 'Shelf 5, a shelf',
      'Held by': 'the tops of Panel 1, Panel 2, Panel 3, Panel 4, Rail 1, Rail 2 and Rail 3',
      Tools: 'a tape measure, a drill and a level',
      'Have ready': '12 pocket-hole screws',
    })
  })

  it('says a rod is held by the panels its ends are on, and to have its sockets ready', () => {
    expect(about(BALANCED, 'Rod 1')).toEqual({
      'This piece': 'Rod 1, a hanging rod',
      'Held by': 'Panel 3 (at its left end) and Panel 1 (at its right end)',
      Tools: 'a tape measure, a drill and a level',
      'Have ready': '2 rod sockets and their screws',
    })
    // In the closet saved before panels stood at the side walls, one end of each rod is only at a wall.
    expect(about(OLD, 'Rod 1')).toMatchObject({ 'Held by': 'Panel 1 (at its right end)', 'Have ready': '1 rod socket and its screws' })
  })

  it('gives a toe kick no level: it has no check of how it lies', () => {
    expect(about(BALANCED, 'Toe kick 1')).toEqual({
      'This piece': 'Toe kick 1, a toe kick',
      'Held by': 'the floor, Panel 1 (at its left end) and Panel 2 (at its right end)',
      Tools: 'a tape measure, a drill and a pocket-hole jig',
      'Have ready': '4 pocket-hole screws',
    })
  })

  it('leaves out what holds a board that nothing holds, and still says what it is drilled for', () => {
    // Made by hand: no golden plan has a board that nothing holds. A divider that no joint
    // is made for at its step, drilled at its top for a shelf that goes up later.
    const loose = row('divider', [])
    const drilled = join({ drill: [{ end: 'top', face: 'left', from: 'back', at: [32, 212, 392], into: 'Shelf 1' }] })
    expect(Object.fromEntries(stepDetail(loose, drilled).map((each) => [each.name, each.text]))).toEqual({
      'This piece': 'Board 1, a short upright divider',
      Later: 'The pocket holes drilled in it now are for Shelf 1, which goes up at a later step.',
      Tools: 'a tape measure, a drill and a pocket-hole jig',
    })
    // The shelf over it is then held by the divider too, on top of it.
    const shelf = row('shelf', [meet('end_on_face', 'left', 'Panel 1'), meet('end_on_face', 'right', 'Panel 2'), meet('on_top', null, 'Divider 1')])
    expect(stepDetail(shelf, join())[1]).toEqual({ name: 'Held by', text: 'Panel 1 (at its left end), Panel 2 (at its right end) and the top of Divider 1' })
  })

  it('says a board that hangs under a shelf is held by the underside of that shelf, and counts the screws driven up at its own step', () => {
    // The divider between the halves of the top drawer goes up after the shelf over the
    // stack. Its holes are used at its own step, so nothing is for later.
    expect(about(SPLIT, 'Divider 1')).toEqual({
      'This piece': 'Divider 1, a short upright divider',
      'Held by': 'the underside of Shelf 1',
      Tools: 'a tape measure, a drill, a level and a pocket-hole jig',
      'Have ready': '3 pocket-hole screws',
    })
    // The shelf is up before it, on its two panels: the top of the divider does not hold
    // it, and the three screws of the divider are not among the shelf's.
    expect(about(SPLIT, 'Shelf 1')).toEqual({
      'This piece': 'Shelf 1, a shelf',
      'Held by': 'Panel 1 (at its left end) and Panel 2 (at its right end)',
      Tools: 'a tape measure, a drill, a level and a pocket-hole jig',
      'Have ready': '6 pocket-hole screws',
    })
    // Made by hand: with other boards, it is named last.
    const divider = row('divider', [meet('end_on_face', 'left', 'Panel 1'), meet('hangs_under', null, 'Shelf 2')])
    expect(stepDetail(divider, join())[1]).toEqual({ name: 'Held by', text: 'Panel 1 (at its left end) and the underside of Shelf 2' })
    // Where the place under the shelf is too short for a pocket hole, no screw holds the
    // board there, and nothing does: a board cannot rest on a shelf that is over it.
    const hung = row('divider', [meet('hangs_under', null, 'Shelf 2')])
    expect(stepDetail(hung, join({ bare: [{ end: null, to: 'Shelf 2' }] })).map((each) => each.name)).toEqual(['This piece', 'Tools'])
    expect(stepDetail(hung, join({ bare: [{ end: null, to: 'Shelf 3' }] }))[1]).toEqual({ name: 'Held by', text: 'the underside of Shelf 2' })
  })

  it('leaves out an end that is only at a side wall: nothing holds it there', () => {
    const shelf = row('shelf', [meet('end_at_wall', 'left', null, { ground: 'left_wall' }), meet('end_on_face', 'right', 'Panel 2')])
    expect(stepDetail(shelf, join())).toEqual([
      { name: 'This piece', text: 'Board 1, a shelf' },
      { name: 'Held by', text: 'Panel 2 (at its right end)' },
      { name: 'Tools', text: 'a tape measure and a level' },
    ])
  })

  it('words a board that stands on another as one that lies on it: on its top', () => {
    const divider = row('divider', [meet('stands_on', null, 'Shelf 1')])
    expect(stepDetail(divider, join())[1]).toEqual({ name: 'Held by', text: 'the top of Shelf 1' })
  })

  it('names two later boards, each once', () => {
    const drilled = join({ drill: [{ end: 'top', face: 'left', from: 'back', at: [32], into: 'Shelf 1' }, { end: 'bottom', face: 'left', from: 'back', at: [32], into: 'Shelf 2' }, { end: 'top', face: 'right', from: 'back', at: [32], into: 'Shelf 1' }] })
    const rows = stepDetail(row('panel', [meet('on_floor', null, null, { ground: 'floor' })]), drilled)
    expect(rows.find((each) => each.name === 'Later').text).toBe('The pocket holes drilled in it now are for Shelf 1 and Shelf 2, which go up at a later step.')
  })

  it('says at which end the holes for a later board are, when the holes at another end are used at this step', () => {
    // A divider that stands on Shelf 1, with Shelf 2 lying on its top at a later step.
    const divider = row('divider', [meet('stands_on', null, 'Shelf 1')])
    const drilled = join({
      drill: [{ end: 'bottom', face: 'left', from: 'back', at: [32], into: 'Shelf 1' }, { end: 'top', face: 'left', from: 'back', at: [32], into: 'Shelf 2' }],
      drive: [{ board: 'Board 1', end: 'bottom', into: 'Shelf 1', count: 1, screw: 'a screw' }],
    })
    const rows = Object.fromEntries(stepDetail(divider, drilled).map((each) => [each.name, each.text]))
    expect(rows.Later).toBe('The pocket holes at its top end are for Shelf 2, which goes up at a later step.')
    expect(rows['Have ready']).toBe('1 pocket-hole screw')

    // Holes at two ends for later boards, and one end used now.
    const more = join({ drill: [...drilled.drill, { end: 'left', face: 'front', from: 'bottom', at: [32], into: 'Panel 9' }] })
    expect(stepDetail(divider, more).find((each) => each.name === 'Later').text).toBe('The pocket holes at its left and top ends are for Shelf 2 and Panel 9, which go up at a later step.')
  })

  it('has no "Later" when every hole drilled now is used at this step', () => {
    for (const name of READY) {
      for (const { step, join: joined } of rowsOf(name)) {
        const now = step.meets.map((each) => each.to)
        const names = stepDetail(step, joined).map((each) => each.name)
        expect(names.includes('Later'), `${name}: ${step.label}`).toBe(joined.drill.some((each) => !now.includes(each.into)))
      }
    }
  })

  it('counts one screw as one, and no wall screw while how many go into a stud is not chosen', () => {
    const one = join({ drive: [{ board: 'Board 1', end: 'left', into: 'Panel 1', count: 1, screw: 'a screw' }] })
    expect(stepDetail(row('kick', [meet('end_on_face', 'left', 'Panel 1')]), one).at(-1)).toEqual({ name: 'Have ready', text: '1 pocket-hole screw' })

    const rail = row('rail', [meet('at_back_wall', null, null, { ground: 'back_wall', studs: [256, 768] })])
    // A drill for the wall screws, and nothing to count yet.
    expect(stepDetail(rail, join()).map((each) => each.name)).toEqual(['This piece', 'Held by', 'Tools'])
    expect(stepDetail(rail, join()).at(-1).text).toBe('a tape measure, a drill and a level')
    const chosen = row('rail', [meet('at_back_wall', null, null, { ground: 'back_wall', studs: [256], screws: 1, screw: 'a wall screw' })])
    expect(stepDetail(chosen, join()).at(-1)).toEqual({ name: 'Have ready', text: '1 wall screw' })
  })

  it('gives every step of every golden plan its rows in one order, each with a name and words', () => {
    const ORDER = ['This piece', 'Held by', 'Later', 'Tools', 'Have ready']
    for (const name of READY) {
      for (const { step, join: joined } of rowsOf(name)) {
        const rows = stepDetail(step, joined)
        const names = rows.map((each) => each.name)
        expect(names, `${name}: ${step.label}`).toEqual(ORDER.filter((each) => names.includes(each)))
        expect(names).toContain('This piece')
        expect(names).toContain('Tools')
        for (const each of rows) {
          expect(Object.keys(each)).toEqual(['name', 'text'])
          expect(each.text).not.toMatch(/undefined|null|NaN|\[object|  /)
        }
        expect(rows[0].text.startsWith(`${step.label}, a`)).toBe(true)
        expect(rows.find((each) => each.name === 'Tools').text).toMatch(/^a tape measure/)
      }
    }
  })

  it('names in "Held by" every board the words of the step say it meets, and no other', () => {
    const bare = []
    for (const name of READY) {
      const width = fixtures.cases.find((c) => c.name === name).design.zone.width.value
      for (const { step, join: joined } of rowsOf(name)) {
        const held = stepDetail(step, joined).find((each) => each.name === 'Held by')?.text ?? ''
        const met = [...new Set(step.meets.map((each) => each.to).filter((to) => to !== null))]
        // An end at a place too short for a pocket hole meets its board, and no screw holds
        // it there: the sentences name that board, and "Held by" does not.
        const unheld = joined.bare.filter((each) => each.end !== null).map((each) => each.to)
        if (unheld.length > 0) bare.push(`${name.slice(0, 40)}: ${step.label}`)
        const boards = met.filter((board) => !unheld.includes(board))
        for (const board of boards) expect(held, `${name}: ${step.label}`).toContain(board)
        // And the sentences of the step name the same boards.
        const said = stepText(step, width).meets.join(' ')
        for (const board of met) expect(said).toContain(board)
        expect((held.match(/(Panel|Rail|Shelf|Divider|Toe kick|Rod) \d+/g) ?? []).toSorted()).toEqual(boards.toSorted())
      }
    }
    // One step of one golden plan has such an end: the shelf stored 1/2 in deep.
    expect(bare).toEqual(['Balanced with the lowest tower shelf 1/2: Shelf 1'])
  })

  it('counts over the whole build as many pocket-hole screws as the shopping list buys', () => {
    for (const name of READY) {
      const plan = joinery(fixtures.cases.find((c) => c.name === name).result)
      const ready = rowsOf(name).map(({ step, join: joined }) => stepDetail(step, joined).find((each) => each.name === 'Have ready')?.text ?? '')
      const counted = ready.map((text) => Number(/(\d+) pocket-hole screws?/.exec(text)?.[1] ?? 0)).reduce((sum, n) => sum + n, 0)
      expect(counted, name).toBe(joineryLines(plan)[0].count)
    }
  })

  it('asks for a jig only at a step that drills, and at every step that does', () => {
    for (const name of READY) {
      for (const { step, join: joined } of rowsOf(name)) {
        const tools = stepDetail(step, joined).find((each) => each.name === 'Tools').text
        expect(tools.includes('a pocket-hole jig'), `${name}: ${step.label}`).toBe(joined.drill.length > 0)
      }
    }
  })

  it('does not say a board is held at an end that is too short for a pocket hole, nor ask for a jig or a screw there', () => {
    // The golden plan for Balanced with one board made shallow: the engine gives the joints
    // where it meets the panels no holes.
    const golden = fixtures.cases.find((c) => c.name.startsWith(BALANCED)).result
    const shallow = (id, deep) => {
      const plan = joinery({ ...golden, nodes: golden.nodes.map((node) => (node.id === id ? { ...node, box: { ...node.box, z1: deep * 32 } } : node)) })
      const joins = joinSteps(plan)
      const rows = buildSteps(plan).steps.map((step, i) => ({ step, join: joins[i] }))
      return (label) => {
        const { step, join: joined } = rows.find((each) => each.step.label === label)
        return Object.fromEntries(stepDetail(step, joined).map((row) => [row.name, row.text]))
      }
    }
    // Shelf 1, 1 1/2 in deep: no screw holds either of its ends, so nothing holds it.
    expect(shallow('shelf-1', 1.5)('Shelf 1')).toEqual({ 'This piece': 'Shelf 1, a shelf', Tools: 'a tape measure and a level' })
    // The top shelf, 1 in deep: it still lies on the panels and the rails, with no screw
    // to have ready, and the panels are not drilled for it.
    const top = shallow('shelf-5', 1)
    expect(top('Shelf 5')).toEqual({ 'This piece': 'Shelf 5, a shelf', 'Held by': 'the tops of Panel 1, Panel 2, Panel 3, Panel 4, Rail 1, Rail 2 and Rail 3', Tools: 'a tape measure and a level' })
    expect(top('Panel 1')).toEqual({ 'This piece': 'Panel 1, an upright panel', 'Held by': 'the floor', Tools: 'a tape measure and a level' })
  })

  it('leaves out of "Held by" only the end that is bare, by its end and its board', () => {
    const shelf = row('shelf', [meet('end_on_face', 'left', 'Panel 1'), meet('end_on_face', 'right', 'Panel 2'), meet('on_top', null, 'Divider 1')])
    const held = (fields) => stepDetail(shelf, join(fields)).find((each) => each.name === 'Held by')?.text
    expect(held({})).toBe('Panel 1 (at its left end), Panel 2 (at its right end) and the top of Divider 1')
    expect(held({ bare: [] })).toBe('Panel 1 (at its left end), Panel 2 (at its right end) and the top of Divider 1')
    expect(held({ bare: [{ end: 'left', to: 'Panel 1' }] })).toBe('Panel 2 (at its right end) and the top of Divider 1')
    // The same board at the other end is another joint.
    expect(held({ bare: [{ end: 'right', to: 'Panel 1' }] })).toBe('Panel 1 (at its left end), Panel 2 (at its right end) and the top of Divider 1')
    // A board it lies on with no screw still holds it up.
    expect(held({ bare: [{ end: null, to: 'Divider 1' }] })).toBe('Panel 1 (at its left end), Panel 2 (at its right end) and the top of Divider 1')
  })

  it('leaves its rows unchanged, and gives nothing of them back', () => {
    const { step, join: joined } = rowsOf(BALANCED).find((each) => each.step.label === 'Shelf 1')
    freeze(step)
    freeze(joined)
    const first = stepDetail(step, joined)
    first.push({ name: 'changed', text: 'changed' })
    first[0].text = 'changed'
    expect(stepDetail(step, joined)[0]).toEqual({ name: 'This piece', text: 'Shelf 1, a shelf' })
    expect(stepDetail(step, joined)).toHaveLength(4)
  })
})