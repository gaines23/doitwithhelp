// What the build steps do not cover.
import { describe, expect, it } from 'vitest'
import { notCovered } from './notcovered.jsx'
import { hungJoints, looseBoards } from './loose.jsx'
import { boardJoints, groundJoints } from './joints.jsx'
import { assemblyNodes } from './nodes.jsx'
import { MATERIALS_DEFAULTS, cutList } from '../materials/index.js'
import { wallMount } from '../mount/index.jsx'
import { balanced } from '../solve/balanced.jsx'
import { hanging } from '../solve/hanging.jsx'
import { shelving } from '../solve/shelving.jsx'
import old from '../fixtures/balanced_before_end_panels.json'

const s = { boardT: 24, rodR: 21 }   // 3/4 in and 21/32 in, the starting values in stored units

const size = (inches) => ({ value: inches * 32, source: 'measured' })
const zone = (w, h, d) => ({ width: size(w), height: size(h), depth: size(d) })

// A stock layout in a space 72 in wide, 96 in high and 24 in deep, as a design. `change`
// changes its parts, and `more` is added to the space: studs, obstacles or a baseboard.
const asIs = (parts) => parts
async function stock(layout, drawers, change = asIs, more = {}) {
  const { parts, reason } = await layout(zone(72, 96, 24), { drawers })
  expect(reason).toBeNull()
  return { zone: { ...zone(72, 96, 24), ...more }, parts: change(parts) }
}

// Everything notCovered is given, for a design: [nodes, joints, loose, leftOut, notes].
// The loose boards are the ones the plan has: a board that hangs under a shelf is held.
async function given(design, settings = MATERIALS_DEFAULTS) {
  const list = await cutList(design, {}, settings)
  expect(list.ready).toBe(true)
  const mount = await wallMount(design, settings)
  const nodes = assemblyNodes(list.rows, design.parts, mount.rails, s)
  const joints = [...groundJoints(nodes, 2304), ...boardJoints(nodes)]
  return [nodes, joints, looseBoards(nodes, joints, hungJoints(nodes, joints)), list.leftOut, mount.notes]
}

// What the steps of a design do not cover.
const of = async (design, settings) => notCovered(...await given(design, settings))

// The words of each entry. The last is wallMount's own.
const LOOSE = 'Nothing in these steps holds this board in place. It may rest on a toe kick or sit between two drawers, but it still has to be fixed in place there.'
const ON_LOOSE = 'This board is joined to one that nothing in these steps holds. That one still has to be fixed in place.'
const NO_RAIL = 'No rail is joined to this panel. A rail is what fixes the unit to the back wall, so that it cannot tip over.'
const DRAWERS = 'The drawer boxes and their slides are not in these steps.'
const WALLS = 'An end of this shelf or rod is held only by a side wall. What holds it there is not in these steps yet.'
const BASEBOARD = 'This board is where the baseboard is. Cut it to fit over the baseboard, or take the baseboard off there.'
const FIXINGS = 'How the boards are joined to each other, and the screws for it, are not in these steps yet.'
const STUDS = 'No stud is marked as found on the back wall, so no wall screw has a place yet. Mark the studs you find.'

// The two entries nearly every design has: no joint has a method yet, and no stud is
// marked as found, which is about every rail.
const fixings = { what: 'fixings', nodes: [], message: FIXINGS }
const studs = (...rails) => ({ what: 'studs', nodes: rails, message: STUDS })
const drawers = { what: 'drawers', nodes: [], message: DRAWERS }

// Studs marked on the back wall. Each is found, but for the ones named as guessed.
const marked = (xs, guessed = []) => ({ studs: { back: xs.map((x, i) => ({ id: `stud-${i + 1}`, x, source: guessed.includes(x) ? 'estimated' : 'measured' })) } })

// An outlet on the back wall, where the first rail of Balanced goes.
const outlet = { id: 'o-1', kind: 'outlet', source: 'measured', x0: 320, x1: 448, y0: 2560, y1: 2650, z0: 0, z1: 16 }

// One drawer of Balanced cut in two side by side, as the editor's split does it: a
// divider between the halves, as high as the drawer.
const splitDrawer = (id) => (parts) => parts.flatMap((part) => (part.id === id
  ? [{ ...part, x1: 1252 }, { ...part, id: 'drawer-9', x0: 1276 }, { id: 'divider-1', type: 'divider', x: 1252, y0: part.y0, h: part.h, z: 0, d: 424 }]
  : [part]))

// One shelf lifted 3 in, so the top shelf no longer lies on the panels.
const lifted = (id) => (parts) => parts.map((part) => (part.id === id ? { ...part, y: part.y + 96 } : part))

// A design saved before panels stood at the walls.
const before = () => structuredClone(old.cases[0].parts)

// Nodes, joints, entries and notes made by hand: only what notCovered reads.
const node = (id, type, parts = [id]) => ({ id, type, parts })
const rail = (id) => node(id, 'rail', [])                  // a rail is cut for no stored part
const on = (part, to) => ({ part, to })                    // `part` is held by the board `to`
const lies = (part, to) => ({ kind: 'on_top', part, to })  // `part` lies on the top of the board `to`
const grounded = (part) => ({ part, to: null })            // `part` is held by the floor or a wall
const left = (what, parts = []) => ({ what, parts, message: `the cut list's words for ${what}` })

describe('notCovered', () => {
  it('says only that no joint has a method, and that no stud is found, for a stock layout', async () => {
    expect(await of(await stock(balanced, false))).toEqual([fixings, studs('rail-1', 'rail-2', 'rail-3')])
    expect(await of(await stock(hanging, false))).toEqual([fixings, studs('rail-1', 'rail-2')])
    expect(await of(await stock(shelving, false))).toEqual([fixings, studs('rail-1', 'rail-2', 'rail-3')])
    // With drawers there is one more: the drawers themselves.
    expect(await of(await stock(balanced, true))).toEqual([drawers, fixings, studs('rail-1', 'rail-2', 'rail-3')])
    expect(await of(await stock(shelving, true))).toEqual([drawers, fixings, studs('rail-1', 'rail-2', 'rail-3')])
  })

  it('has one entry left once a found stud is behind every rail', async () => {
    // The rails of Balanced run from 24 to 960, from 984 to 1544 and from 1568 to 2280.
    expect(await of(await stock(balanced, false, asIs, marked([512, 1280, 2048])))).toEqual([fixings])
  })

  it('names a board nothing holds, first, and then the board that is joined to it', async () => {
    // The top drawer split, with every joint read as it is written: nothing then holds
    // the divider between the halves, and the shelf over the stack lies on it.
    const [nodes, joints, , leftOut, notes] = await given(await stock(balanced, true, splitDrawer('drawer-3')))
    expect(looseBoards(nodes, joints)).toEqual(['divider-1'])
    expect(notCovered(nodes, joints, looseBoards(nodes, joints), leftOut, notes)).toEqual([
      { what: 'loose', nodes: ['divider-1'], message: LOOSE },
      { what: 'on_loose', nodes: ['shelf-1'], message: ON_LOOSE },
      drawers,
      fixings,
      studs('rail-1', 'rail-2', 'rail-3'),
    ])
  })

  it('names neither for a divider that hangs under the shelf on its top: the shelf holds it', async () => {
    // The same design as the plan has it. The divider goes up after the shelf, hung under
    // it, so it is not loose, and the shelf is joined to no loose board.
    const all = await given(await stock(balanced, true, splitDrawer('drawer-3')))
    expect(all[2]).toEqual([])
    expect(notCovered(...all)).toEqual([drawers, fixings, studs('rail-1', 'rail-2', 'rail-3')])
  })

  it('still names a loose board with no shelf on its top: it hangs under nothing', async () => {
    // The dividers of the two lower drawers have a drawer over them, and a drawer is no node.
    for (const id of ['drawer-1', 'drawer-2']) {
      const whats = (await of(await stock(balanced, true, splitDrawer(id)))).map((entry) => entry.what)
      expect(whats, id).toEqual(['loose', 'drawers', 'fixings', 'studs'])
    }
  })

  it('has no entry of its own for a loose board that a shelf lies on: the ids it is given say which boards are loose', () => {
    const nodes = [node('panel-1', 'panel'), node('divider-1', 'divider'), node('divider-2', 'divider'), node('divider-3', 'divider'), node('shelf-1', 'shelf'), node('shelf-2', 'shelf'), node('rod-1', 'rod')]
    const kinds = (entries) => entries.map((entry) => [entry.what, entry.nodes])
    // Two shelves lie on the second divider and one of them on the first too, and a rod
    // ends on the third divider.
    const joints = [
      grounded('panel-1'), on('shelf-1', 'panel-1'), on('shelf-2', 'panel-1'),
      lies('shelf-2', 'divider-2'), lies('shelf-1', 'divider-2'), lies('shelf-1', 'divider-1'),
      { kind: 'end_on_face', part: 'rod-1', to: 'divider-3' }, on('rod-1', 'panel-1'),
    ]
    // Given all three dividers as loose, it names them and the boards joined to them, and
    // says nothing more of the two that a shelf lies on. No rail is in these nodes.
    expect(kinds(notCovered(nodes, joints, ['divider-1', 'divider-2', 'divider-3'], [], []))).toEqual([
      ['loose', ['divider-1', 'divider-2', 'divider-3']],
      ['on_loose', ['shelf-1', 'shelf-2', 'rod-1']],
      ['no_rail', ['panel-1']],
    ])
    // Given only the third, as when the first two hang under their shelves, it names that
    // one and the rod on it.
    expect(kinds(notCovered(nodes, joints, ['divider-3'], [], []))).toEqual([
      ['loose', ['divider-3']],
      ['on_loose', ['rod-1']],
      ['no_rail', ['panel-1']],
    ])
  })

  it('says the same of a divider that rests on the toe kick as of one that touches no board', async () => {
    // The divider of the bottom drawer rests on the top edge of the toe kick. The one of
    // the middle drawer is between drawers only, and a drawer is no node.
    for (const id of ['drawer-1', 'drawer-2']) {
      expect((await of(await stock(balanced, true, splitDrawer(id))))[0], id).toEqual({ what: 'loose', nodes: ['divider-1'], message: LOOSE })
    }
  })

  it('names a board joined to a loose one once, and not a board that is loose itself', () => {
    // Made by hand: joints.jsx joins no divider to a divider. Both dividers are loose.
    // The shelf lies on both and its ends are on the panel, the second divider stands on
    // the first, and the rod is joined to the panel only.
    const nodes = [node('panel-1', 'panel'), node('divider-1', 'divider'), node('divider-2', 'divider'), node('shelf-1', 'shelf'), node('rod-1', 'rod')]
    const joints = [grounded('panel-1'), on('shelf-1', 'panel-1'), on('shelf-1', 'divider-1'), on('shelf-1', 'divider-2'), on('divider-2', 'divider-1'), on('rod-1', 'panel-1')]
    expect(notCovered(nodes, joints, ['divider-1', 'divider-2'], [], []).slice(0, 2)).toEqual([
      { what: 'loose', nodes: ['divider-1', 'divider-2'], message: LOOSE },
      { what: 'on_loose', nodes: ['shelf-1'], message: ON_LOOSE },
    ])
  })

  it('names every board joined to a loose one, in the order of the nodes, and not the boards joined to those', () => {
    // The shelf and the rod are each joined to the loose divider. The second divider
    // stands on the shelf, which is held, so it is not named.
    const nodes = [node('panel-1', 'panel'), node('divider-1', 'divider'), node('shelf-1', 'shelf'), node('rod-1', 'rod'), node('divider-2', 'divider')]
    const joints = [grounded('panel-1'), on('rod-1', 'panel-1'), on('rod-1', 'divider-1'), on('divider-2', 'shelf-1'), on('shelf-1', 'panel-1'), on('shelf-1', 'divider-1')]
    expect(notCovered(nodes, joints, ['divider-1'], [], [])[1]).toEqual({ what: 'on_loose', nodes: ['shelf-1', 'rod-1'], message: ON_LOOSE })
  })

  it('names the panels that no rail is joined to', async () => {
    // Hanging with its one shelf lifted off the panels: no section has a rail, and only
    // rods are between the panels. The shelf is now held by the two side walls alone.
    expect(await of(await stock(hanging, false, lifted('shelf-1')))).toEqual([
      { what: 'no_rail', nodes: ['panel-1', 'panel-2', 'panel-3'], message: NO_RAIL },
      { what: 'walls', nodes: ['shelf-1'], message: WALLS },
      fixings,
      { what: 'no_shelf', nodes: [], message: '2 sections have no shelf lying on the panels across the top, so no rail goes there.' },
    ])
  })

  it('names a panel that shelves are joined to as well, when no rail is', async () => {
    // Balanced with its top shelf lifted. The tower shelves join Panel 1 and Panel 2 to
    // each other, but no section has a rail.
    const entries = await of(await stock(balanced, false, lifted('shelf-7')))
    expect(entries).toEqual([
      { what: 'no_rail', nodes: ['panel-1', 'panel-2', 'panel-3', 'panel-4'], message: NO_RAIL },
      { what: 'walls', nodes: ['shelf-7'], message: WALLS },
      fixings,
      { what: 'no_shelf', nodes: [], message: '3 sections have no shelf lying on the panels across the top, so no rail goes there.' },
    ])
  })

  it('counts only a rail that is joined to the panel: not a shelf, a rod, a toe kick or a divider', () => {
    const nodes = [
      node('railed', 'panel'), node('shelved', 'panel'), node('hung', 'panel'), node('kicked', 'panel'), node('stood', 'panel'), node('alone', 'panel'),
      rail('rail-1'), node('top', 'shelf'), node('rod-1', 'rod'), node('kick-1', 'kick'), node('divider-1', 'divider'),
    ]
    const floor = nodes.slice(0, 6).map((panel) => grounded(panel.id))
    // The rail's joint is found by its type, not by its id.
    const joints = [...floor, on('rail-1', 'railed'), on('top', 'shelved'), on('rod-1', 'hung'), on('kick-1', 'kicked'), on('divider-1', 'stood'), grounded('rail-1'), grounded('kick-1')]
    expect(notCovered(nodes, joints, [], [], [])).toEqual([{ what: 'no_rail', nodes: ['shelved', 'hung', 'kicked', 'stood', 'alone'], message: NO_RAIL }])
    // The rail must be the one that is joined to the panel: here the panel is said to be
    // held by the rail, which no rail of joints.jsx does.
    expect(notCovered([node('panel-1', 'panel'), rail('rail-1')], [on('panel-1', 'rail-1'), grounded('rail-1')], [], [], [])[0].nodes).toEqual(['panel-1'])
  })

  it('names only panels as having no rail', () => {
    // Nothing is joined to any of these, and only one is a panel.
    const nodes = [node('shelf-1', 'shelf'), node('divider-1', 'divider'), node('kick-1', 'kick'), rail('rail-1'), node('rod-1', 'rod'), node('panel-1', 'panel')]
    expect(notCovered(nodes, nodes.map((each) => grounded(each.id)), [], [], [])).toEqual([{ what: 'no_rail', nodes: ['panel-1'], message: NO_RAIL }])
  })

  it('says that the drawers are not in the steps, and ties it to no step: a drawer is no node', async () => {
    // The cut list has three sentences for the drawers, by the tool answers. Here it is one.
    const answers = [undefined, { tools: ['drill'], cutting: 'store', experience: 'none' }, { tools: ['circular_saw', 'saw_guide', 'pocket_hole_jig'], cutting: 'self', experience: 'kits' }]
    const said = []
    for (const tool_profile of answers) {
      const all = await given({ ...await stock(balanced, true), tool_profile })
      const entry = all[3].find((each) => each.what === 'drawers')
      expect(entry.parts).toEqual(['drawer-1', 'drawer-2', 'drawer-3'])
      said.push(entry.message)
      expect(notCovered(...all)[0]).toEqual({ what: 'drawers', nodes: [], message: DRAWERS })
    }
    expect(new Set(said).size).toBe(3)
  })

  it('names the shelves and rods with an end that only a side wall holds', async () => {
    // A design saved before panels stood at the walls. Both ends of the top shelf are at
    // a wall, and one end of each rod.
    expect(await of(await stock(balanced, true, before))).toEqual([
      drawers,
      { what: 'walls', nodes: ['shelf-5', 'rod-1', 'rod-2', 'rod-3'], message: WALLS },
      fixings,
      studs('rail-1', 'rail-2', 'rail-3'),
    ])
  })

  it('names a split shelf once, by its one node', async () => {
    // The top shelf of the same design cut in two. The cut list names both halves, and
    // the two are one board: one node, named after the half stored first.
    const halves = () => before().flatMap((part) => (part.id === 'shelf-5' ? [{ ...part, x1: 1152 }, { ...part, id: 'shelf-6', x0: 1152 }] : [part]))
    const all = await given(await stock(balanced, true, halves))
    expect(all[3].find((entry) => entry.what === 'walls').parts).toEqual(['shelf-5', 'shelf-6', 'rod-1', 'rod-2', 'rod-3'])
    expect(notCovered(...all)[1]).toEqual({ what: 'walls', nodes: ['shelf-5', 'rod-1', 'rod-2', 'rod-3'], message: WALLS })

    // By hand: a node is found through any of its stored parts, whichever is named.
    const nodes = [node('shelf-1', 'shelf', ['shelf-1', 'shelf-9']), node('shelf-2', 'shelf'), node('rod-1', 'rod')]
    const joints = []
    expect(notCovered(nodes, joints, [], [left('walls', ['shelf-9'])], [])[0].nodes).toEqual(['shelf-1'])
    expect(notCovered(nodes, joints, [], [left('walls', ['shelf-1'])], [])[0].nodes).toEqual(['shelf-1'])
    expect(notCovered(nodes, joints, [], [left('walls', ['rod-1', 'shelf-9', 'shelf-1'])], [])[0].nodes).toEqual(['shelf-1', 'rod-1'])
  })

  it('names the boards that are where the baseboard is, in its own words', async () => {
    // A baseboard 4 in high and 1/2 in thick, measured. Every panel stands against the
    // back wall. The cut list's sentence names the boards and gives the sizes.
    const baseboard = { height: { value: 128, source: 'measured' }, thickness: { value: 16, source: 'measured' } }
    const all = await given(await stock(balanced, false, asIs, { baseboard }))
    expect(all[3][0].message).toBe('Panel 1, Panel 2, Panel 3 and Panel 4 stand where the baseboard is (4 in high, 1/2 in thick). Cut a notch in each to fit over the baseboard, or take the baseboard off there. The sizes in this list are the full boards.')
    expect(notCovered(...all)).toEqual([
      { what: 'baseboard', nodes: ['panel-1', 'panel-2', 'panel-3', 'panel-4'], message: BASEBOARD },
      fixings,
      studs('rail-1', 'rail-2', 'rail-3'),
    ])
    // Not only panels: a toe kick and a low shelf can be there too.
    expect(notCovered([node('kick-1', 'kick'), node('shelf-1', 'shelf')], [], [], [left('baseboard', ['shelf-1', 'kick-1'])], [])).toEqual([
      { what: 'baseboard', nodes: ['kick-1', 'shelf-1'], message: BASEBOARD },
    ])
  })

  it('names the rails with no found stud a screw can go into, when a stud is found for some', async () => {
    // Found studs behind the first two rails. The one behind the third is a guess.
    expect(await of(await stock(balanced, false, asIs, marked([512, 1280, 2048], [2048])))).toEqual([
      fixings,
      { what: 'no_stud', nodes: ['rail-3'], message: '1 rail has no found stud a screw can go into.' },
    ])
    expect(await of(await stock(balanced, false, asIs, marked([1280])))).toEqual([
      fixings,
      { what: 'no_stud', nodes: ['rail-1', 'rail-3'], message: '2 rails have no found stud a screw can go into.' },
    ])
  })

  it('names a rail with an outlet in its way', async () => {
    const all = await given(await stock(balanced, false, asIs, { obstacles: [outlet] }))
    // The cut list says it as well, in its 'rails' entry. That one is not carried.
    expect(all[3].map((entry) => entry.what)).toEqual(['rails', 'fixings'])
    expect(notCovered(...all)).toEqual([
      fixings,
      studs('rail-1', 'rail-2', 'rail-3'),
      { what: 'in_way', nodes: ['rail-1'], message: 'The outlet is in the way of Rail 1.' },
    ])
  })

  it('names a board in the way of a rail with the rail', async () => {
    // A shelf in the right section, 1 1/2 in under the top shelf: where the third rail goes.
    const shelf = { id: 'shelf-8', type: 'shelf', x0: 1568, x1: 2280, y: 2616, z: 0, d: 448, contents: 'folded' }
    const design = await stock(balanced, false, (parts) => [...parts, shelf], { obstacles: [outlet] })
    expect((await of(design))[2]).toEqual({
      what: 'in_way',
      nodes: ['shelf-8', 'rail-1', 'rail-3'],
      message: 'The outlet is in the way of Rail 1. Shelf 8 is in the way of Rail 3.',
    })

    // By hand: the boards come from the cut list's 'rails' entry, and only for 'in_way'.
    const nodes = [node('shelf-1', 'shelf', ['shelf-1', 'shelf-2']), node('shelf-3', 'shelf'), rail('rail-1'), rail('rail-2'), node('rod-1', 'rod')]
    const leftOut = [{ ...left('rails', ['rod-1', 'shelf-2']), rails: ['rail-2'] }]
    const notes = [{ what: 'no_stud', rails: ['rail-2'], message: 'no stud' }, { what: 'in_way', rails: ['rail-2'], message: 'in the way' }]
    expect(notCovered(nodes, [], [], leftOut, notes)).toEqual([
      { what: 'no_stud', nodes: ['rail-2'], message: 'no stud' },
      { what: 'in_way', nodes: ['shelf-1', 'rail-2', 'rod-1'], message: 'in the way' },
    ])
    // With no 'rails' entry in the cut list, the note is about its rails only.
    expect(notCovered(nodes, [], [], [], notes)[1]).toEqual({ what: 'in_way', nodes: ['rail-2'], message: 'in the way' })
  })

  it('carries a note that a setting is not chosen, and names no rail that has no width', async () => {
    // With no width a rail is no row of the cut list, so it is no node: no panel has a
    // rail joined to it, and the note about the studs names no rail.
    const design = await stock(balanced, false)
    expect(await of(design, { ...MATERIALS_DEFAULTS, railW: null })).toEqual([
      { what: 'no_rail', nodes: ['panel-1', 'panel-2', 'panel-3', 'panel-4'], message: NO_RAIL },
      fixings,
      { what: 'settings', nodes: [], message: 'The rails and their wall screws are not in the cut list or the shopping list yet.' },
      studs(),
    ])
    expect(await of(design, { ...MATERIALS_DEFAULTS, screw: null })).toEqual([
      fixings,
      { what: 'settings', nodes: [], message: 'The wall screws for the rails are not in the shopping list yet.' },
      studs('rail-1', 'rail-2', 'rail-3'),
    ])
  })

  it('lists the loose boards, the boards joined to them, the panels with no rail, the entries of the cut list in its order, then the notes in theirs', () => {
    const nodes = [node('panel-1', 'panel'), node('shelf-1', 'shelf'), node('divider-1', 'divider'), rail('rail-1'), node('rod-1', 'rod')]
    const leftOut = [left('fixings'), left('baseboard', ['panel-1']), left('walls', ['shelf-1', 'rod-1']), left('drawers', ['drawer-1'])]
    const notes = [
      { what: 'in_way', rails: ['rail-1'], message: 'a' }, { what: 'no_stud', rails: ['rail-1'], message: 'b' }, { what: 'studs', message: 'c' },
      { what: 'no_shelf', sections: [{ x0: 0, x1: 100 }], message: 'd' }, { what: 'settings', names: ['screw'], choose: 'e', message: 'f' },
    ]
    expect(notCovered(nodes, [grounded('panel-1'), on('rod-1', 'divider-1')], ['divider-1'], leftOut, notes)).toEqual([
      { what: 'loose', nodes: ['divider-1'], message: LOOSE },
      { what: 'on_loose', nodes: ['rod-1'], message: ON_LOOSE },
      { what: 'no_rail', nodes: ['panel-1'], message: NO_RAIL },
      { what: 'fixings', nodes: [], message: FIXINGS },
      { what: 'baseboard', nodes: ['panel-1'], message: BASEBOARD },
      { what: 'walls', nodes: ['shelf-1', 'rod-1'], message: WALLS },
      { what: 'drawers', nodes: [], message: DRAWERS },
      { what: 'in_way', nodes: ['rail-1'], message: 'a' },
      { what: 'no_stud', nodes: ['rail-1'], message: 'b' },
      { what: 'studs', nodes: ['rail-1'], message: 'c' },
      { what: 'no_shelf', nodes: [], message: 'd' },
      { what: 'settings', nodes: [], message: 'f' },
    ])
  })

  it('gives the nodes of an entry in the order of the nodes, each once, and leaves out an id that is no node', () => {
    const nodes = [node('a', 'divider'), node('b', 'shelf', ['b', 'c']), rail('rail-1'), rail('rail-2')]
    const joints = [grounded('rail-1'), grounded('rail-2')]
    const leftOut = [left('walls', ['c', 'gone', 'b', 'a', 'c'])]
    const notes = [{ what: 'no_stud', rails: ['rail-2', 'rail-9', 'rail-1', 'rail-2'], message: 'no stud' }]
    const loose = ['b', 'gone', 'a', 'b']
    expect(notCovered(nodes, joints, loose, leftOut, notes)).toEqual([
      { what: 'loose', nodes: ['a', 'b'], message: LOOSE },
      { what: 'walls', nodes: ['a', 'b'], message: WALLS },
      { what: 'no_stud', nodes: ['rail-1', 'rail-2'], message: 'no stud' },
    ])
    // The lists it was given are still in the order they came in.
    expect(loose).toEqual(['b', 'gone', 'a', 'b'])
    expect(leftOut[0].parts).toEqual(['c', 'gone', 'b', 'a', 'c'])
    expect(notes[0].rails).toEqual(['rail-2', 'rail-9', 'rail-1', 'rail-2'])
    // Ids that are all of no node leave no loose entry at all. "c" is a stored part, the
    // second half of the shelf, and the ids of the loose boards are ids of nodes.
    expect(notCovered(nodes, joints, ['gone', 'c'], [], [])).toEqual([])
  })

  it('does not take a stored part named like a rail for the rail', () => {
    // A shelf stored as "rail-1", in a design whose rails have no width and are no nodes.
    const nodes = [node('rail-1', 'shelf'), node('rod-1', 'rod')]
    const notes = [{ what: 'studs', message: 'none found' }, { what: 'no_stud', rails: ['rail-1'], message: 'no stud' }]
    expect(notCovered(nodes, [], [], [], notes)).toEqual([
      { what: 'studs', nodes: [], message: 'none found' },
      { what: 'no_stud', nodes: [], message: 'no stud' },
    ])
  })

  it("leaves out an entry of the cut list it has no words for, and carries every note of wallMount's", () => {
    const nodes = [node('shelf-1', 'shelf'), rail('rail-1')]
    const leftOut = [left('rails', ['shelf-1']), left('size', ['shelf-1']), left('toString'), left('fixings')]
    const notes = [{ what: 'later', rails: ['rail-1'], message: 'a note made later' }, { what: 'whole', message: 'about no rail' }]
    expect(notCovered(nodes, [], [], leftOut, notes)).toEqual([
      fixings,
      { what: 'later', nodes: ['rail-1'], message: 'a note made later' },
      { what: 'whole', nodes: [], message: 'about no rail' },
    ])
  })

  it('has no entry for a thing with nothing to say', async () => {
    expect(notCovered([], [], [], [], [])).toEqual([])
    // A panel with a rail joined to it, a loose list that is empty, and nothing from the
    // cut list or from wallMount.
    const nodes = [node('panel-1', 'panel'), rail('rail-1')]
    expect(notCovered(nodes, [grounded('panel-1'), on('rail-1', 'panel-1'), grounded('rail-1')], [], [], [])).toEqual([])
    // A stock layout has three of the twelve.
    const whats = (await of(await stock(balanced, true))).map((entry) => entry.what)
    expect(whats).toEqual(['drawers', 'fixings', 'studs'])
  })

  it('gives each entry only what it is, its nodes and its message', async () => {
    const design = await stock(hanging, false, lifted('shelf-1'), { ...marked([512]), obstacles: [outlet] })
    const entries = [
      ...await of(design),
      ...await of(await stock(balanced, true, splitDrawer('drawer-1'), marked([512]))),
      ...await of(await stock(balanced, false), { ...MATERIALS_DEFAULTS, screwEnd: null }),
    ]
    expect(entries.map((entry) => entry.what)).toEqual(['no_rail', 'walls', 'fixings', 'no_shelf', 'loose', 'drawers', 'fixings', 'no_stud', 'fixings', 'settings', 'studs'])
    for (const entry of entries) expect(Object.keys(entry), entry.what).toEqual(['what', 'nodes', 'message'])
  })

  it('leaves what it was given unchanged, and gives a new answer each time', async () => {
    const shelf = { id: 'shelf-9', type: 'shelf', x0: 1568, x1: 2280, y: 2616, z: 0, d: 448, contents: 'folded' }
    const all = await given(await stock(balanced, true, (parts) => [...splitDrawer('drawer-2')(parts), shelf], marked([512])))
    const start = JSON.stringify(all)
    const first = notCovered(...all)
    expect(first.map((entry) => entry.what)).toEqual(['loose', 'drawers', 'fixings', 'no_stud', 'in_way'])
    expect(JSON.stringify(all)).toBe(start)

    // Changing one answer changes neither what was given nor the next answer.
    const copy = structuredClone(first)
    for (const entry of first) entry.nodes.push('changed')
    first[3].message = 'changed'
    first.reverse()
    expect(JSON.stringify(all)).toBe(start)
    expect(notCovered(...all)).toEqual(copy)
    expect(notCovered(...all)).not.toBe(notCovered(...all))

    // The ids of the loose boards are given back in a list of their own.
    const loose = ['divider-1']
    const [entry] = notCovered([node('divider-1', 'divider')], [], loose, [], [])
    expect(entry.nodes).toEqual(loose)
    expect(entry.nodes).not.toBe(loose)

    // Lists and objects that cannot be changed give no error.
    const freeze = (value) => {
      if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
      return Object.freeze(value)
    }
    expect(notCovered(...freeze(all))).toEqual(copy)
  })
})