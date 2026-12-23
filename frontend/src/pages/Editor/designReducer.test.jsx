// The editor's reducer: every edit is an action, and undo covers zone, parts, doors and finish.
import { describe, expect, it } from 'vitest'

import { designReducer, initialState } from './designReducer.jsx'
import { BOARD_T } from './edits.jsx'
import { buildProblems, sections, withReading } from '../../engine'
import fixtures from '../../engine/fixtures/balanced_before_end_panels.json'

// The Balanced layout at 72 x 96 x 24 in with drawers.
const balanced = fixtures.cases[0].parts
const W = 72 * 32
const inches = (n) => n * 32
const size = (n) => ({ value: inches(n), source: 'entered' })
const [left, , right] = sections(balanced, W, BOARD_T)

// The state after a design loads. Pass parts to start from something other than Balanced.
function loaded(parts = balanced) {
  const design = {
    id: 1,
    version: 3,
    name: 'Hall closet',
    description: '',
    zone: { width: size(72), height: size(96), depth: size(24) },
    parts,
    doors: {},
    finish: {},
  }
  return designReducer(initialState, { type: 'loaded', design })
}

// Runs the actions in order.
const run = (state, ...actions) => actions.reduce(designReducer, state)
const byId = (state, id) => state.design.parts.find((p) => p.id === id)
const setWidth = (n) => ({ type: 'setIn', section: 'zone', key: 'width', value: size(n), group: 'zone.width' })
const setZone = (key, n) => ({ type: 'setIn', section: 'zone', key, value: size(n), group: `zone.${key}` })
// One key typed into a field of a part, as the selected-part panel sends it.
const type = (id, key, value) => ({ type: 'updatePart', id, changes: { [key]: value }, group: `${id}.${key}` })
const commit = { type: 'commit' }
// What the buildability check says can't be built, leaving out its warnings.
const errors = (state) => buildProblems(state.design).filter((p) => p.severity === 'error')

describe('loading', () => {
  it('starts with no history and nothing selected', () => {
    expect(loaded()).toMatchObject({ past: [], future: [], group: null, selection: null })
  })

  it('clears the history and the selection when another design loads', () => {
    const state = run(loaded(), { type: 'flip' }, { type: 'select', selection: { kind: 'part', id: 'rod-1' } })
    const next = designReducer(state, { type: 'loaded', design: { ...state.design, id: 2 } })
    expect(next).toMatchObject({ past: [], future: [], selection: null })
    expect(next.design.id).toBe(2)
  })
})

describe('undo steps', () => {
  it('adds a step for a change to the doors, and none for a change to the name', () => {
    const named = designReducer(loaded(), { type: 'set', name: 'name', value: 'Coat closet' })
    expect(named.design.name).toBe('Coat closet')
    expect(named.past).toHaveLength(0)

    const doors = designReducer(named, { type: 'setIn', section: 'doors', key: 'current', value: 'bifold' })
    expect(doors.past).toHaveLength(1)
  })

  it('makes one step of the keys typed into one field', () => {
    const state = run(loaded(), setWidth(9), setWidth(96), { type: 'commit' })
    expect(state.design.zone.width.value).toBe(inches(96))
    expect(state.past).toHaveLength(1)
    expect(designReducer(state, { type: 'undo' }).design.zone.width.value).toBe(inches(72))
  })

  it('starts a new step once the field has been left', () => {
    const state = run(loaded(), setWidth(96), { type: 'commit' }, setWidth(90), { type: 'commit' })
    expect(state.past).toHaveLength(2)
  })

  it('drops a step that ended where it began, such as a typo that was put back', () => {
    const state = run(loaded(), setWidth(7), setWidth(72), { type: 'commit' })
    expect(state.past).toHaveLength(0)
    expect(state.group).toBeNull()
  })

  it('makes each change without a group its own step', () => {
    const doors = (value) => ({ type: 'setIn', section: 'doors', key: 'current', value })
    expect(run(loaded(), doors('bifold'), doors('sliding')).past).toHaveLength(2)
  })
})

describe('undo and redo', () => {
  it('goes back and forward through the steps', () => {
    const start = loaded()
    const flipped = designReducer(start, { type: 'flip' })
    const undone = designReducer(flipped, { type: 'undo' })
    expect(undone.design.parts).toEqual(start.design.parts)
    expect(undone.future).toHaveLength(1)

    const redone = designReducer(undone, { type: 'redo' })
    expect(redone.design.parts).toEqual(flipped.design.parts)
    expect(redone).toMatchObject({ past: [expect.anything()], future: [] })
  })

  it('keeps a name typed since the step it undoes', () => {
    const state = run(
      loaded(),
      { type: 'flip' },
      { type: 'set', name: 'name', value: 'Coat closet' },
      { type: 'undo' },
    )
    expect(state.design.name).toBe('Coat closet')
    expect(state.design.parts).toEqual(balanced)
    expect(state.design).toMatchObject({ id: 1, version: 3 })
  })

  it('clears redo when a new edit is made', () => {
    const state = run(loaded(), { type: 'flip' }, { type: 'undo' }, { type: 'flip' })
    expect(state.future).toHaveLength(0)
  })

  it('does nothing when there is nothing to undo or redo', () => {
    const start = loaded()
    expect(designReducer(start, { type: 'undo' })).toBe(start)
    expect(designReducer(start, { type: 'redo' })).toBe(start)
  })

  it('keeps the selection', () => {
    const selection = { kind: 'part', id: 'shelf-2' }
    const state = run(loaded(), { type: 'select', selection }, { type: 'flip' }, { type: 'undo' }, { type: 'redo' })
    expect(state.selection).toEqual(selection)
  })

  it('moves a selected section back with its panel, so a part added next fits it', () => {
    const dragged = run(
      loaded(),
      { type: 'select', selection: { kind: 'section', ...left } },
      { type: 'movePanel', id: 'panel-1', x: inches(24), group: 'drag:panel-1' },
      { type: 'commit' },
    )
    expect(dragged.selection).toEqual({ kind: 'section', x0: 0, x1: inches(24) })

    const undone = designReducer(dragged, { type: 'undo' })
    expect(undone.selection).toEqual({ kind: 'section', ...left })

    const redone = designReducer(undone, { type: 'redo' })
    expect(redone.selection).toEqual({ kind: 'section', x0: 0, x1: inches(24) })

    // What the panel's "+ rod" button sends: the selected section.
    const withRod = designReducer(undone, { type: 'addRod', section: undone.selection })
    expect(byId(withRod, withRod.selection.id)).toMatchObject({ x0: left.x0, x1: left.x1 })
  })

  it('selects the section that is there now when an undo takes the panels away', () => {
    const [, tower] = sections(balanced, W, BOARD_T)
    const state = run(
      loaded([]),
      { type: 'set', name: 'parts', value: balanced },
      { type: 'select', selection: { kind: 'section', ...tower } },
      { type: 'undo' },
    )
    expect(state.design.parts).toEqual([])
    expect(state.selection).toEqual({ kind: 'section', x0: 0, x1: W })
  })

  it('leaves the same selection object when the section has not moved', () => {
    const selected = run(
      loaded(),
      { type: 'updatePart', id: 'shelf-2', changes: { contents: 'shoes' } },
      { type: 'select', selection: { kind: 'section', ...left } },
    )
    expect(designReducer(selected, { type: 'undo' }).selection).toBe(selected.selection)
  })
})

describe('selection', () => {
  it('is not an undo step', () => {
    const state = designReducer(loaded(), { type: 'select', selection: { kind: 'part', id: 'rod-1' } })
    expect(state.past).toHaveLength(0)
  })

  it('closes an open step, so the next move of the same part starts a new one', () => {
    const move = (y) => ({ type: 'moveY', id: 'shelf-3', y: inches(y), group: 'move:shelf-3' })
    const select = (id) => ({ type: 'select', selection: { kind: 'part', id } })
    expect(run(loaded(), move(61), move(62)).past).toHaveLength(1)
    expect(run(loaded(), move(61), select('rod-1'), select('shelf-3'), move(62)).past).toHaveLength(2)
  })
})

describe('edits to parts', () => {
  it('flip adds no step to a design with no parts', () => {
    const empty = loaded([])
    expect(designReducer(empty, { type: 'flip' })).toBe(empty)
  })

  it('updatePart changes one field of one part, and ignores an id that is not there', () => {
    const state = designReducer(loaded(), { type: 'updatePart', id: 'shelf-2', changes: { contents: 'shoes' } })
    expect(byId(state, 'shelf-2').contents).toBe('shoes')
    expect(state.past).toHaveLength(1)

    const start = loaded()
    expect(designReducer(start, { type: 'updatePart', id: 'nothing', changes: { contents: 'shoes' } })).toBe(start)
  })

  it('moveY adds no step when the part is already at its limit', () => {
    const state = designReducer(loaded(), { type: 'moveY', id: 'rod-3', y: inches(68), group: 'move:rod-3' })
    expect(state.past).toHaveLength(0)
    expect(state.design.parts).toBe(balanced)
  })

  it('removePart removes the part and clears the selection', () => {
    const state = run(
      loaded(),
      { type: 'select', selection: { kind: 'part', id: 'shelf-2' } },
      { type: 'removePart', id: 'shelf-2' },
    )
    expect(byId(state, 'shelf-2')).toBeUndefined()
    expect(state.selection).toBeNull()
    expect(byId(designReducer(state, { type: 'undo' }), 'shelf-2')).toBeDefined()
  })

  it('removePart takes along a drawer that sat on the removed shelf', () => {
    const shelf = byId(loaded(), 'shelf-2')
    const drawer = { id: 'drawer-9', type: 'drawer', x0: shelf.x0, x1: shelf.x1, y0: shelf.y, h: inches(6), z: 0, d: inches(14), contents: 'folded' }
    const state = designReducer(loaded([...balanced, drawer]), { type: 'removePart', id: 'shelf-2' })
    expect(byId(state, 'shelf-2')).toBeUndefined()
    expect(byId(state, 'drawer-9')).toBeUndefined()
    expect(errors(state)).toEqual([])
    expect(state.past).toHaveLength(1)
  })

  it('removePart leaves a panel alone', () => {
    const start = loaded()
    expect(designReducer(start, { type: 'removePart', id: 'panel-1' })).toBe(start)
  })

  it.each(['addShelf', 'addRod', 'addDrawer'])('%s adds to the section in one step and selects the new part', (type) => {
    const state = designReducer(loaded(), { type, section: right })
    expect(state.past).toHaveLength(1)
    expect(state.selection.kind).toBe('part')
    expect(byId(state, state.selection.id)).toMatchObject({ x0: right.x0, x1: right.x1 })
    expect(designReducer(state, { type: 'undo' }).design.parts).toEqual(balanced)
  })

  it('addDrawer changes nothing when the drawer would not fit', () => {
    let state = loaded()
    for (let i = 0; i < 7; i++) state = designReducer(state, { type: 'addDrawer', section: right })
    expect(designReducer(state, { type: 'addDrawer', section: right })).toBe(state)
  })

  it('duplicate selects the copy, and changes nothing for a panel', () => {
    const state = designReducer(loaded(), { type: 'duplicate', id: 'shelf-2' })
    expect(state.selection).toEqual({ kind: 'part', id: 'shelf-6' })

    const start = loaded()
    expect(designReducer(start, { type: 'duplicate', id: 'panel-1' })).toBe(start)
  })

  it('movePanel is one step for a whole drag, and a selected section follows the panel', () => {
    const drag = (x) => ({ type: 'movePanel', id: 'panel-1', x: inches(x), group: 'drag:panel-1' })
    const state = run(
      loaded(),
      { type: 'select', selection: { kind: 'section', ...left } },
      drag(29),
      drag(27),
      drag(26),
      { type: 'commit' },
    )
    expect(byId(state, 'panel-1').x).toBe(inches(26))
    expect(state.selection).toEqual({ kind: 'section', x0: 0, x1: inches(26) })
    expect(state.design.parts).toHaveLength(balanced.length)   // the selection is not left in the parts
    expect(state.past).toHaveLength(1)
  })

  it('movePanel leaves a selected part selected', () => {
    const selection = { kind: 'part', id: 'shelf-2' }
    const state = run(
      loaded(),
      { type: 'select', selection },
      { type: 'movePanel', id: 'panel-1', x: inches(26), group: 'drag:panel-1' },
    )
    expect(state.selection).toEqual(selection)
    expect(byId(state, 'shelf-2').x0).toBe(inches(26) + BOARD_T)
  })

  it('split keeps the first half selected, and is one step', () => {
    const selection = { kind: 'part', id: 'shelf-2' }
    const state = run(loaded(), { type: 'select', selection }, { type: 'split', id: 'shelf-2', way: 'side' })
    expect(state.selection).toEqual(selection)
    expect(state.design.parts).toHaveLength(balanced.length + 2)
    expect(designReducer(state, { type: 'undo' }).design.parts).toEqual(balanced)
  })
})

describe('restoring a saved copy', () => {
  // A copy as the server returns it: the four things undo covers, plus the row's own fields.
  const copyOf = (state) => ({
    id: 7,
    design: 1,
    created_on: '2026-12-07T10:00:00Z',
    ...structuredClone({
      zone: state.design.zone,
      doors: state.design.doors,
      finish: state.design.finish,
      parts: state.design.parts,
    }),
  })

  it('puts back the zone, doors, finish and parts in one undo step', () => {
    const start = loaded()
    const snapshot = copyOf(start)
    const changed = run(
      start,
      { type: 'flip' },
      { type: 'setIn', section: 'doors', key: 'current', value: 'bifold' },
      { type: 'setIn', section: 'finish', key: 'color', value: 'white' },
      setWidth(90),
      { type: 'commit' },
    )
    const restored = designReducer(changed, { type: 'restore', snapshot })

    expect(restored.design.parts).toEqual(balanced)
    expect(restored.design).toMatchObject({ zone: start.design.zone, doors: {}, finish: {} })
    expect(restored.past).toHaveLength(changed.past.length + 1)

    const undone = designReducer(restored, { type: 'undo' })
    expect(undone.design.zone.width.value).toBe(inches(90))
    expect(undone.design.parts).toEqual(changed.design.parts)
    expect(undone.design.finish).toEqual({ color: 'white' })
  })

  it('keeps the name, and the id and version the next save needs', () => {
    const snapshot = copyOf(loaded())
    const state = run(
      loaded(),
      { type: 'set', name: 'name', value: 'Coat closet' },
      { type: 'restore', snapshot },
    )
    expect(state.design).toMatchObject({ id: 1, version: 3, name: 'Coat closet' })
    expect(state.design).not.toHaveProperty('created_on')
    expect(state.design).not.toHaveProperty('design')
  })

  it('does not refit the parts to the width again: the copy already fits its own width', () => {
    const wide = run(loaded(), setWidth(90), { type: 'commit' })
    const snapshot = copyOf(wide)
    const restored = run(loaded(), { type: 'restore', snapshot })
    expect(restored.design.zone.width.value).toBe(inches(90))
    expect(restored.design.parts).toEqual(wide.design.parts)
  })

  it('selects nothing afterwards, since the selected part may not be in the copy', () => {
    const snapshot = copyOf(loaded())
    const state = run(
      loaded(),
      { type: 'addShelf', section: right },
      { type: 'restore', snapshot },
    )
    expect(state.selection).toBeNull()
  })

  it('clears redo, like any other edit', () => {
    const snapshot = copyOf(loaded())
    const state = run(loaded(), { type: 'flip' }, { type: 'undo' }, { type: 'restore', snapshot })
    expect(state.future).toHaveLength(0)
  })
})

describe('a typed part field, when the field is left', () => {
  it('keeps a value that leaves the design buildable', () => {
    const state = run(loaded(), type('shelf-2', 'd', inches(12)), commit)
    expect(byId(state, 'shelf-2').d).toBe(inches(12))
    expect(state.past).toHaveLength(1)
  })

  it('goes back to how it was when the value would leave an error, with no undo step', () => {
    // 3 in on the way to 30 in: the right end of the shelf no longer reaches its panel.
    const state = run(loaded(), type('shelf-2', 'x1', inches(3)), commit)
    expect(state.design.parts).toEqual(balanced)
    expect(state.past).toHaveLength(0)
  })

  it('says why a value was put back, until the next change', () => {
    const state = run(loaded(), type('shelf-2', 'd', inches(30)), commit)   // the space is 24 in deep
    expect(byId(state, 'shelf-2').d).toBe(inches(14))
    expect(state.notice).toEqual({
      id: 'shelf-2', key: 'd', message: 'Put back. With that value, a shelf sticks out past the front of the space.',
    })
    expect(designReducer(state, commit).notice).toBe(state.notice)   // leaving a field with nothing typed
    expect(designReducer(state, { type: 'flip' }).notice).toBeNull()
    expect(designReducer(state, { type: 'select', selection: null }).notice).toBeNull()
  })

  it('says when a typed height or position stopped short, and nothing when the value was kept', () => {
    const stopped = run(loaded(), type('shelf-3', 'y', inches(10)), commit)
    expect(stopped.notice).toEqual({ id: 'shelf-3', key: 'y', message: 'Stopped where it still fits.' })
    const kept = run(loaded(), type('shelf-3', 'y', inches(62)), commit)
    expect(byId(kept, 'shelf-3').y).toBe(inches(62))
    expect(kept.notice).toBeNull()
  })

  it('shows what is typed until then, so a value typed a key at a time is not undone half way', () => {
    const state = run(loaded(), type('shelf-2', 'd', inches(1)))
    expect(byId(state, 'shelf-2').d).toBe(inches(1))
  })

  it('moves a shelf to a typed height as a drag would: it stops at the shelf under it', () => {
    const state = run(loaded(), type('shelf-3', 'y', inches(10)), commit)
    expect(byId(state, 'shelf-3').y).toBe(inches(48) + BOARD_T)
    expect(errors(state)).toEqual([])
  })

  it('moves a panel to a typed position as a drag would: the parts at its faces come along', () => {
    const state = run(loaded(), type('panel-1', 'x', inches(26)), commit)
    expect(byId(state, 'panel-1').x).toBe(inches(26))
    expect(byId(state, 'rod-1').x1).toBe(inches(26))
    expect(byId(state, 'shelf-1').x0).toBe(inches(26) + BOARD_T)
    expect(errors(state)).toEqual([])
    expect(state.past).toHaveLength(1)
  })
})

describe('a change to the height or depth, when the field is left', () => {
  it('refits the parts to a lower ceiling and removes what no longer fits, in one undo step', () => {
    const state = run(loaded(), setZone('height', 8), setZone('height', 80), commit)
    expect(byId(state, 'shelf-5').y).toBe(inches(68))
    expect(byId(state, 'shelf-4')).toBeUndefined()
    expect(errors(state)).toEqual([])
    expect(state.past).toHaveLength(1)
    expect(designReducer(state, { type: 'undo' }).design.parts).toBe(balanced)
  })

  it('cuts the parts back to a smaller depth', () => {
    const state = run(loaded(), setZone('depth', 10), commit)
    expect(byId(state, 'shelf-1').d).toBe(inches(10))
    expect(errors(state)).toEqual([])
  })

  it('leaves the parts alone while they still fit', () => {
    const state = run(loaded(), setZone('height', 108), commit, setZone('depth', 30), commit)
    expect(state.design.parts).toBe(balanced)
  })

  it('removes the drawers a smaller depth leaves in an obstacle, also when the toe kick is in it', () => {
    // Something on the floor at the front of the tower, measured from the front, so it moves
    // back with the front wall. At 26 in deep it is clear of the drawers.
    const obstacle = { id: 'thing-1', kind: 'other', source: 'measured', x0: 1100, x1: 1300, y0: 0, y1: 300, z0: 0, z1: 64, from: { z: 'front' } }
    const { design } = loaded()
    const start = designReducer(initialState, {
      type: 'loaded', design: { ...design, zone: { ...design.zone, depth: size(26), obstacles: [obstacle] } },
    })
    expect(errors(start)).toEqual([])
    const state = run(start, setZone('depth', 14), commit)
    expect(state.design.parts.filter((p) => p.type === 'drawer')).toEqual([])
    expect(state.design.parts.filter((p) => p.type === 'kick')).toEqual([])
    expect(errors(state)).toEqual([])
  })
})

describe('a tape reading, when the field is left', () => {
  const reading = (state, key, units) => ({
    type: 'setIn', section: 'zone', key: 'width', group: 'zone.width',
    value: withReading('width', state.design.zone.width, key, units),
  })
  // Each key typed into a reading field stores a reading, as the size fields do.
  const typed = (state, key, ...values) => values.reduce((s, units) => designReducer(s, reading(s, key, units)), state)

  function measured() {
    const first = typed(loaded(), 'top', inches(72))
    const second = typed(first, 'middle', inches(71.5))
    return designReducer(typed(second, 'bottom', inches(72.25)), commit)
  }

  it('makes the width the smallest reading, measured, and refits the parts in one undo step', () => {
    const state = measured()
    expect(state.design.zone.width).toMatchObject({ value: inches(71.5), source: 'measured' })
    expect(errors(state)).toEqual([])
    expect(state.past).toHaveLength(1)
    expect(designReducer(state, { type: 'undo' }).design.parts).toBe(balanced)
  })

  it('leaves no undo step when a reading is cleared and typed again', () => {
    const start = measured()
    for (const key of ['top', 'middle', 'bottom']) {
      const now = start.design.zone.width.readings[key]
      const state = designReducer(typed(start, key, inches(7), null, inches(7), now), commit)
      expect(state.design.zone.width).toEqual(start.design.zone.width)
      expect(state.design.parts).toEqual(start.design.parts)
      expect(state.past).toHaveLength(start.past.length)
    }
  })

  it('keeps the undo step when a reading really changes', () => {
    const start = measured()
    const state = designReducer(typed(start, 'top', inches(71)), commit)
    expect(state.design.zone.width.value).toBe(inches(71))
    expect(state.past).toHaveLength(start.past.length + 1)
  })
})

describe('drawers behind a door', () => {
  const measured = (value) => ({ value, source: 'measured' })
  // Balanced with drawers and sliding doors on a measured opening. The drawers are behind
  // the middle of the doors: in a 30 in deep space they open short of them, in 24 in they don't.
  function behindDoors(depth) {
    const { design } = loaded()
    const zone = { ...design.zone, depth: size(depth), opening: { left: measured(120), right: measured(120) } }
    return designReducer(initialState, { type: 'loaded', design: { ...design, zone, doors: { planned: 'sliding' } } })
  }
  const kept = ['kick-1', 'drawer-1', 'drawer-2', 'drawer-3']
  const behind = [['error', ['drawer-1']], ['error', ['drawer-2']], ['error', ['drawer-3']]]
  const doorProblems = (state) => buildProblems(state.design).filter((p) => p.check === 'door')

  it('keeps every drawer and the toe kick when a smaller depth puts them behind the doors, and reports them', () => {
    const start = behindDoors(30)
    expect(buildProblems(start.design).map((p) => p.check)).toEqual(['wall', 'wall']) // no errors: only the two wall warnings

    const state = run(start, setZone('depth', 24), commit)
    expect(state.design.parts).toBe(balanced)
    for (const id of kept) expect(byId(state, id)).toBeDefined()
    expect(doorProblems(state).map((p) => [p.severity, p.parts])).toEqual(behind)
    expect(errors(state)).toEqual(doorProblems(state))   // nothing else is wrong
  })

  it('keeps them when the depth is typed a key at a time', () => {
    const state = run(behindDoors(30), setZone('depth', 2), setZone('depth', 24), commit)
    for (const id of kept) expect(byId(state, id)).toBeDefined()
    expect(doorProblems(state).map((p) => [p.severity, p.parts])).toEqual(behind)
    expect(state.past).toHaveLength(1)
  })

  it('keeps them when the height changes too, and still removes what no longer fits', () => {
    const state = run(behindDoors(24), setZone('height', 80), commit)
    for (const id of kept) expect(byId(state, id)).toBeDefined()
    expect(byId(state, 'shelf-4')).toBeUndefined()   // above the new top shelf
  })

  it('still adds a drawer that will be behind the wall beside the opening', () => {
    const state = designReducer(behindDoors(24), { type: 'addDrawer', section: right })
    expect(state.design.parts).toHaveLength(balanced.length + 2)   // the drawer and its toe kick
    expect(doorProblems(state)).toHaveLength(4)
  })

  it('still puts a typed value back for any other error', () => {
    const state = run(behindDoors(24), type('drawer-1', 'd', inches(30)), commit)   // the space is 24 in deep
    expect(byId(state, 'drawer-1').d).toBe(inches(14))
    expect(state.notice.message).toBe('Put back. With that value, a drawer sticks out past the front of the space.')
  })
})

describe('obstacles', () => {
  // An outlet on the back wall, 4 in high, in the section and at the height given.
  const outlet = (section, y0) => ({
    id: 'outlet-1', kind: 'outlet', source: 'measured', x0: section.x0 + 64, x1: section.x0 + 160, y0, y1: y0 + inches(4), z0: 0, z1: 16,
  })
  function marked(obstacle) {
    const { design } = loaded()
    return designReducer(initialState, { type: 'loaded', design: { ...design, zone: { ...design.zone, obstacles: [obstacle] } } })
  }
  const inTower = { x0: byId(loaded(), 'shelf-2').x0, x1: byId(loaded(), 'shelf-2').x1 }

  it('addShelf puts the shelf in the next gap when an obstacle is in the first', () => {
    const clear = designReducer(loaded(), { type: 'addShelf', section: inTower })
    expect(byId(clear, clear.selection.id).y).toBe(inches(42))     // the middle of the largest gap
    const state = designReducer(marked(outlet(inTower, inches(40))), { type: 'addShelf', section: inTower })
    expect(byId(state, state.selection.id).y).toBe(inches(54))     // the outlet is at 40 to 44 in
    expect(errors(state)).toEqual([])
  })

  it('duplicate puts the copy in the next gap when an obstacle is in the first', () => {
    const state = designReducer(marked(outlet(inTower, inches(40))), { type: 'duplicate', id: 'shelf-2' })
    expect(byId(state, state.selection.id).y).toBe(inches(54))
    expect(errors(state)).toEqual([])
  })

  it('addDrawer changes nothing when the drawer would be in an obstacle', () => {
    const start = marked(outlet(right, inches(12)))
    expect(designReducer(start, { type: 'addDrawer', section: right })).toBe(start)
  })

  it('addDrawer adds the drawer when the obstacle is clear of it', () => {
    const state = designReducer(marked(outlet(right, inches(20))), { type: 'addDrawer', section: right })
    expect(state.selection).toEqual({ kind: 'part', id: 'drawer-4' })
    expect(errors(state)).toEqual([])
  })

  it('moveY does not move a part into an obstacle', () => {
    const start = marked(outlet(inTower, inches(50)))   // shelf-2 is at 48 in
    expect(designReducer(start, { type: 'moveY', id: 'shelf-2', y: inches(52), group: 'move:shelf-2' })).toBe(start)
    const up = designReducer(start, { type: 'moveY', id: 'shelf-2', y: inches(50), group: 'move:shelf-2' })
    expect(byId(up, 'shelf-2').y).toBe(inches(50))      // its top against the underside of the outlet
  })

  it('puts back a typed height that leaves a shelf in an obstacle, and says why', () => {
    const state = run(marked(outlet(inTower, inches(50))), type('shelf-2', 'y', inches(52)), commit)
    expect(byId(state, 'shelf-2').y).toBe(inches(48))
    expect(state.notice).toEqual({
      id: 'shelf-2', key: 'y', message: 'Put back. With that value, a shelf runs into the outlet.',
    })
    expect(state.past).toHaveLength(0)
  })
})

describe('the wall answer', () => {
  // What the walls are made of is a tool question that is stored with the space.
  const wall = (type) => ({ type: 'setIn', section: 'zone', key: 'wall', value: { type } })
  const flip = { type: 'flip' }
  const undo = { type: 'undo' }
  const redo = { type: 'redo' }

  it('is stored, and adds no undo step', () => {
    const start = loaded()
    const state = designReducer(start, wall('drywall'))
    expect(state.design.zone.wall).toEqual({ type: 'drywall' })
    expect(state.past).toHaveLength(0)
    // The rest of the space is as it was.
    expect(state.design.zone.width).toBe(start.design.zone.width)
  })

  it('stays as it is when an earlier change is undone, and when it is redone', () => {
    const answered = run(loaded(), flip, wall('drywall'))
    expect(answered.past).toHaveLength(1)

    const undone = designReducer(answered, undo)
    expect(undone.design.parts).toBe(balanced)
    expect(undone.design.zone.wall).toEqual({ type: 'drywall' })

    // Answered again after the undo: the redo brings back the flip, not the old answer.
    const redone = run(undone, wall('plaster'), redo)
    expect(redone.design.parts).toEqual(answered.design.parts)
    expect(redone.design.zone.wall).toEqual({ type: 'plaster' })
  })

  it('does not throw away what could be redone', () => {
    const state = run(loaded(), flip, undo, wall('drywall'))
    expect(state.future).toHaveLength(1)
    expect(designReducer(state, redo).design.parts).not.toBe(balanced)
  })

  it('leaves a design with no wall answer without one after an undo', () => {
    const state = run(loaded(), flip, undo)
    expect('wall' in state.design.zone).toBe(false)
  })

  // A saved copy as the server returns it. It holds the whole space, the wall answer included.
  const copyOf = (state) => ({
    id: 7,
    design: 1,
    created_on: '2026-12-07T10:00:00Z',
    ...structuredClone({ zone: state.design.zone, doors: state.design.doors, finish: state.design.finish, parts: state.design.parts }),
  })
  const restore = (snapshot) => ({ type: 'restore', snapshot })

  it('stays as it is when a saved copy is restored, and when the restore is undone', () => {
    const answered = run(loaded(), wall('drywall'))
    const snapshot = copyOf(answered)
    const state = run(answered, wall('plaster'), flip, restore(snapshot))
    expect(state.design.parts).toEqual(balanced)
    expect(state.design.zone.wall).toEqual({ type: 'plaster' })

    const undone = designReducer(state, undo)
    expect(undone.design.parts).not.toEqual(balanced)
    expect(undone.design.zone.wall).toEqual({ type: 'plaster' })
  })

  it('is not lost to a copy saved before the question was answered', () => {
    const snapshot = copyOf(loaded())
    const state = run(loaded(), wall('plaster'), flip, restore(snapshot))
    expect(state.design.zone.wall).toEqual({ type: 'plaster' })
    expect(designReducer(state, undo).design.zone.wall).toEqual({ type: 'plaster' })
  })

  it('is not taken from a copy by a design that has no answer', () => {
    const snapshot = copyOf(run(loaded(), wall('drywall'), setZone('depth', 30), commit))
    const state = run(loaded(), restore(snapshot))
    expect('wall' in state.design.zone).toBe(false)
    // The rest of the copy's space is restored.
    expect(state.design.zone.depth).toEqual(size(30))
  })

  it('does not keep an open step that changed nothing else', () => {
    // Move up, move back down, answer the question, then click away from the shelf.
    const move = (y) => ({ type: 'moveY', id: 'shelf-3', y: inches(y), group: 'move:shelf-3' })
    const moved = run(loaded(), move(61), move(60))
    expect(moved.past).toHaveLength(1)
    expect(byId(moved, 'shelf-3').y).toBe(inches(60))

    const state = run(moved, wall('drywall'), { type: 'select', selection: null })
    expect(state.past).toHaveLength(0)
    expect(state.design.zone.wall).toEqual({ type: 'drywall' })
  })

  it('still makes an undo step of any other change to the space', () => {
    const state = run(loaded(), wall('drywall'), setZone('depth', 30), commit)
    expect(state.past).toHaveLength(1)
    const undone = designReducer(state, undo)
    expect(undone.design.zone.depth).toEqual(size(24))
    expect(undone.design.zone.wall).toEqual({ type: 'drywall' })
  })
})

describe('a height that leaves a panel with no size', () => {
  it('removes that panel with the parts that no longer fit, in one undo step', () => {
    // 9 in is a real height typed by mistake on the way to 96: no panel can stand in it.
    const state = run(loaded(), setZone('height', 9), commit)
    const panels = state.design.parts.filter((part) => part.type === 'panel')
    expect(panels.filter((panel) => panel.h <= 0)).toEqual([])
    expect(errors(state).filter((error) => error.check === 'size')).toEqual([])
    expect(state.past).toHaveLength(1)
    // Undo brings every part back.
    expect(designReducer(state, { type: 'undo' }).design.parts).toBe(balanced)
  })

  it('keeps every panel when the new height still leaves it a size', () => {
    const state = run(loaded(), setZone('height', 80), commit)
    expect(state.design.parts.filter((part) => part.type === 'panel')).toHaveLength(balanced.filter((part) => part.type === 'panel').length)
  })

describe('a panel standing at a side wall', () => {
  // Balanced with two more panels like its own, at the left wall and at the right. The rods
  // stop at their faces. The top shelf still runs wall to wall and lies on top of all four.
  const tower = balanced.find((p) => p.id === 'panel-1')
  const walled = [
    ...balanced.map((p) => (p.type === 'rod' ? { ...p, x0: Math.max(p.x0, BOARD_T), x1: Math.min(p.x1, W - BOARD_T) } : p)),
    { ...tower, id: 'panel-3', x: 0 },
    { ...tower, id: 'panel-4', x: W - BOARD_T },
  ]

  it('is not moved by a drag: the state is the same one, with no undo step', () => {
    const [first] = sections(walled, W, BOARD_T)
    const start = run(loaded(walled), { type: 'select', selection: { kind: 'section', ...first } })
    for (const id of ['panel-3', 'panel-4']) {
      for (const x of [0, inches(8), inches(40), W]) {
        expect(designReducer(start, { type: 'movePanel', id, x, group: `drag:${id}` }), `${id} to ${x}`).toBe(start)
      }
    }
    // The same with nothing selected.
    const plain = loaded(walled)
    expect(designReducer(plain, { type: 'movePanel', id: 'panel-3', x: inches(8), group: 'drag:panel-3' })).toBe(plain)
  })

  it('goes back to its wall when a position is typed for it, with the note that it stopped and no undo step', () => {
    for (const [id, at] of [['panel-3', 0], ['panel-4', W - BOARD_T]]) {
      const state = run(loaded(walled), type(id, 'x', inches(20)), commit)
      expect(byId(state, id).x, id).toBe(at)
      expect(state.design.parts, id).toEqual(walled)
      expect(state.notice, id).toEqual({ id, key: 'x', message: 'Stopped where it still fits.' })
      expect(state.past, id).toHaveLength(0)
    }
  })

  it('still lets a panel between the two be dragged, in one undo step', () => {
    const state = run(loaded(walled), { type: 'movePanel', id: 'panel-1', x: inches(26), group: 'drag:panel-1' }, commit)
    expect(byId(state, 'panel-1').x).toBe(inches(26))
    expect(byId(state, 'rod-1')).toMatchObject({ x0: BOARD_T, x1: inches(26) })
    expect(errors(state)).toEqual([])
    expect(state.past).toHaveLength(1)
  })
})
})
