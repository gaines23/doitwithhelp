// The ends that only a side wall holds, and the warning for them.
import { describe, expect, it } from 'vitest'
import { wallHeldEnds, wallProblems } from './support.js'
import { box } from '../geometry/boxes.js'
import before from '../fixtures/balanced_before_end_panels.json'
import now from '../fixtures/balanced.json'

const W = 72 * 32
const zone = { W, H: 96 * 32, D: 24 * 32 }
const SIZES = { boardT: 24, rodR: 21 }   // 3/4 in boards and a 21/32 in rod radius, in stored units
// The parts as the checks get them: each with its box.
const items = (parts) => parts.map((part) => ({ part, box: box(part, SIZES) }))
// The ends found, as 'id end'.
const ends = (parts, space = zone) => wallHeldEnds(items(parts), space).map(({ part, end }) => `${part.id} ${end}`)

const panel = (id, x, h) => ({ id, type: 'panel', x, h, z: 0, d: 448 })
const shelf = (id, x0, x1, y) => ({ id, type: 'shelf', x0, x1, y, z: 0, d: 448, contents: 'folded' })
const rod = (id, x0, x1, y) => ({ id, type: 'rod', x0, x1, y, z: 352, contents: 'mixed' })

describe('wallHeldEnds', () => {
  it('finds the five ends of the Balanced layout as it was before panels stood at the walls', () => {
    expect(ends(before.cases[0].parts)).toEqual(['shelf-5 left', 'shelf-5 right', 'rod-1 left', 'rod-2 left', 'rod-3 right'])
  })

  it('finds none in the Balanced layout as it is now', () => {
    expect(ends(now.cases[0].parts)).toEqual([])
  })

  it('does not count an end on the face of a panel, or a shelf lying on top of a panel at the wall', () => {
    const parts = [panel('panel-1', 0, 2664), panel('panel-2', W - 24, 2664), shelf('shelf-1', 0, W, 2688), shelf('shelf-2', 24, W - 24, 1152), rod('rod-1', 24, W - 24, 2576)]
    expect(ends(parts)).toEqual([])
  })

  it('counts a shelf lifted 1/32 in off the panels at the walls, at both ends', () => {
    const parts = [panel('panel-1', 0, 2664), panel('panel-2', W - 24, 2664), shelf('shelf-1', 0, W, 2689)]
    expect(ends(parts)).toEqual(['shelf-1 left', 'shelf-1 right'])
  })

  it('counts a rod and a shelf that run to a wall above a short panel standing there', () => {
    const parts = [panel('panel-1', 0, 1000), panel('panel-2', 960, 2664), shelf('shelf-1', 0, 960, 1152), rod('rod-1', 0, 960, 2176)]
    expect(ends(parts)).toEqual(['shelf-1 left', 'rod-1 left'])
  })

  it('never counts a rod that runs to the wall as held by a panel there, even one it rests on: it is on no face', () => {
    // The panel's top is the rod's underside: they touch and do not overlap. Only a shelf rests on a top.
    const parts = [panel('panel-1', 0, 2176 - 21), panel('panel-2', 960, 2664), rod('rod-1', 0, 960, 2176)]
    expect(ends(parts)).toEqual(['rod-1 left'])
  })

  it('does not count a shelf that rests on a divider standing at the wall, but counts the shelf the divider stands on', () => {
    const divider = { id: 'divider-1', type: 'divider', x: 0, y0: 1152, h: 360, z: 0, d: 432 }
    const parts = [panel('panel-1', 960, 2664), shelf('shelf-1', 0, 960, 1152), divider, shelf('shelf-2', 0, 960, 1536)]
    expect(ends(parts)).toEqual(['shelf-1 left'])
  })

  it('leaves out an end that stops short of everything: that is the support check\'s error, not a wall end', () => {
    expect(ends([panel('panel-1', 960, 2664), rod('rod-1', 1, 960, 2176)])).toEqual([])
    expect(ends([panel('panel-1', 960, 2664), rod('rod-1', 984, W - 1, 2176)])).toEqual([])
  })

  it('does not take a toe kick, a drawer or another shelf under a shelf at the wall for a board', () => {
    const kick = { id: 'kick-1', type: 'kick', x0: 0, x1: 960, h: 112, z: 372 }
    const drawer = { id: 'drawer-1', type: 'drawer', x0: 0, x1: 960, y0: 136, h: 339, z: 0, d: 448, contents: 'folded' }
    const parts = [panel('panel-1', 960, 2664), kick, shelf('shelf-1', 0, 960, 136), drawer, shelf('shelf-2', 0, 960, 499), shelf('shelf-3', 0, 960, 523)]
    expect(ends(parts)).toEqual(['shelf-1 left', 'shelf-2 left', 'shelf-3 left'])
  })

  it('looks at shelves and rods only: a toe kick and a drawer at a wall are not counted', () => {
    const parts = [
      panel('panel-1', 960, 2664),
      { id: 'kick-1', type: 'kick', x0: 0, x1: 960, h: 112, z: 372 },
      { id: 'drawer-1', type: 'drawer', x0: 0, x1: 960, y0: 112, h: 339, z: 0, d: 448, contents: 'folded' },
    ]
    expect(ends(parts)).toEqual([])
  })

  it('reads the right wall from the width it is given', () => {
    const parts = [panel('panel-1', 960, 2664), rod('rod-1', 984, W, 2176)]
    expect(ends(parts)).toEqual(['rod-1 right'])
    expect(ends(parts, { ...zone, W: W + 32 })).toEqual([])
    expect(ends(parts, { ...zone, W: W - 32 })).toEqual([])   // past the wall is not at it
  })

  it('gives the parts themselves, in their order, left before right, and changes nothing', () => {
    const parts = [rod('rod-1', 0, W, 2176), shelf('shelf-1', 0, W, 1152)]
    const given = items(parts)
    const copy = JSON.stringify(given)
    const found = wallHeldEnds(given, zone)
    expect(found.map(({ part, end }) => [part, end])).toEqual([[parts[0], 'left'], [parts[0], 'right'], [parts[1], 'left'], [parts[1], 'right']])
    expect(found[0].part).toBe(parts[0])
    expect(JSON.stringify(given)).toBe(copy)
  })
})

describe('wallProblems', () => {
  const left = 'A shelf or rod end at the left wall is held only by the wall. The cut list has no board or fixings for it.'
  const right = 'A shelf or rod end at the right wall is held only by the wall. The cut list has no board or fixings for it.'

  it('gives one warning for each side wall, naming every part with an end held only by that wall', () => {
    expect(wallProblems(items(before.cases[0].parts), zone)).toEqual([
      { check: 'wall', severity: 'warning', parts: ['shelf-5', 'rod-1', 'rod-2'], message: left },
      { check: 'wall', severity: 'warning', parts: ['shelf-5', 'rod-3'], message: right },
    ])
  })

  it('gives only the warning for the wall that has such an end', () => {
    const parts = [panel('panel-1', 960, 2664), panel('panel-2', 0, 2664), rod('rod-1', 24, 960, 2176), rod('rod-2', 984, W, 2176)]
    expect(wallProblems(items(parts), zone)).toEqual([{ check: 'wall', severity: 'warning', parts: ['rod-2'], message: right }])
  })

  it('gives nothing for the Balanced layout as it is now, or for a space with no parts', () => {
    expect(wallProblems(items(now.cases[0].parts), zone)).toEqual([])
    expect(wallProblems([], zone)).toEqual([])
  })
})