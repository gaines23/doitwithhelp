// How the board of each step is joined, as rows: the holes to drill in it, the screws to
// drive at its step, and the supports of a rod. Where the holes go is the engine's, tested
// in engine/assembly.
import { describe, it, expect } from 'vitest'

import { joinSteps } from './joinSteps'
import { buildSteps } from './buildSteps'
import { joinery } from '../engine'
import fixtures from '../engine/fixtures/assembly.json'

const inches = (n) => n * 32   // stored units are 1/32 in

// The golden plan whose name starts with these words, as the engine gives it, and with
// its joinery filled in.
const plain = (start) => fixtures.cases.find((c) => c.name.startsWith(start)).result
const joined = (start) => joinery(plain(start))
const BALANCED = 'Balanced at 72 x 96 x 24 in with drawers'
const OLD = 'Balanced as saved before panels stood at the side walls, measured'
const TYPED = 'Balanced as saved before panels stood at the side walls, with its space typed in'
const rowOf = (rows, id) => rows.find((row) => row.id === id)

const POCKET = '1 1/4 in coarse-thread washer-head pocket-hole screw'
const PACKED = 'the screws packed with the sockets'
const THREE = [inches(1), inches(7), inches(13)]
const TWO = [inches(1), inches(2.5)]

// A value that cannot be changed, all the way down.
const freeze = (value) => {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(freeze)
  return Object.freeze(value)
}

describe('joinSteps', () => {
  it('gives one row for each step, for the same boards in the same order as buildSteps', () => {
    const plan = joined(BALANCED)
    const rows = joinSteps(plan)
    expect(rows).toHaveLength(16)
    expect(rows.map((row) => row.id)).toEqual(buildSteps(plan).steps.map((step) => step.id))
    for (const row of rows) expect(Object.keys(row)).toEqual(['id', 'drill', 'drive', 'supports'])
  })

  it('drills a shelf under each end, and drives its screws at its own step', () => {
    const row = rowOf(joinSteps(joined(BALANCED)), 'shelf-1')
    expect(row.drill).toEqual([
      { end: 'left', face: 'under', from: 'back', at: THREE, into: 'Panel 1' },
      { end: 'right', face: 'under', from: 'back', at: THREE, into: 'Panel 2' },
    ])
    expect(row.drive).toEqual([
      { board: 'Shelf 1', end: 'left', into: 'Panel 1', count: 3, screw: POCKET },
      { board: 'Shelf 1', end: 'right', into: 'Panel 2', count: 3, screw: POCKET },
    ])
    expect(row.supports).toEqual([])
  })

  it('drills a rail in its front at each end, the left end first', () => {
    const row = rowOf(joinSteps(joined(BALANCED)), 'rail-1')
    expect(row.drill).toEqual([
      { end: 'left', face: 'front', from: 'bottom', at: TWO, into: 'Panel 3' },
      { end: 'right', face: 'front', from: 'bottom', at: TWO, into: 'Panel 1' },
    ])
    expect(row.drive.map((each) => [each.end, each.into, each.count])).toEqual([['right', 'Panel 1', 2], ['left', 'Panel 3', 2]])
  })

  it('drills a panel at its top at its own step, for the shelf that comes later, and drives nothing then', () => {
    const rows = joinSteps(joined(BALANCED))
    // Panel 3 is step 1, at the left wall. The top shelf is step 13.
    expect(rows[0]).toEqual({ id: 'panel-3', drill: [{ end: 'top', face: 'right', from: 'back', at: THREE, into: 'Shelf 5' }], drive: [], supports: [] })
    expect(rowOf(rows, 'panel-1').drill).toEqual([{ end: 'top', face: 'left', from: 'back', at: THREE, into: 'Shelf 5' }])
  })

  it('drives the screws of the top shelf at its step, through the holes at the top of each panel', () => {
    const row = rowOf(joinSteps(joined(BALANCED)), 'shelf-5')
    // The shelf itself has no holes: it lies on the panels, and only rests on the rails.
    expect(row.drill).toEqual([])
    expect(row.drive).toEqual([
      { board: 'Panel 1', end: 'top', into: 'Shelf 5', count: 3, screw: POCKET },
      { board: 'Panel 2', end: 'top', into: 'Shelf 5', count: 3, screw: POCKET },
      { board: 'Panel 3', end: 'top', into: 'Shelf 5', count: 3, screw: POCKET },
      { board: 'Panel 4', end: 'top', into: 'Shelf 5', count: 3, screw: POCKET },
    ])
  })

  it('gives a rod its two supports, the closed one first, and no holes or screws of its own', () => {
    const row = rowOf(joinSteps(joined(BALANCED)), 'rod-1')
    expect(row.supports).toEqual([
      { board: 'Panel 3', face: 'right', support: 'closed', screws: 3, up: inches(80.5), out: inches(11), screw: PACKED },
      { board: 'Panel 1', face: 'left', support: 'open', screws: 3, up: inches(80.5), out: inches(11), screw: PACKED },
    ])
    expect([row.drill, row.drive]).toEqual([[], []])
  })

  it('drills every hole of the plan once and drives a screw through every one once', () => {
    const plan = joined(BALANCED)
    const rows = joinSteps(plan)
    const holes = plan.joints.reduce((sum, joint) => sum + (joint.holes?.at.length ?? 0), 0)
    expect(holes).toBe(52)
    expect(rows.flatMap((row) => row.drill).reduce((sum, each) => sum + each.at.length, 0)).toBe(52)
    expect(rows.flatMap((row) => row.drive).reduce((sum, each) => sum + each.count, 0)).toBe(52)
    expect(rows.flatMap((row) => row.supports)).toHaveLength(6)
  })

  it('never drives a screw through a board that has not been drilled and put up yet', () => {
    for (const start of [BALANCED, OLD, 'Hanging with studs marked', 'Balanced with the top drawer split']) {
      const plan = joined(start)
      const labels = new Map(plan.nodes.map((node) => [node.id, node.label]))
      const up = []        // the labels of the boards whose step has come, with their drilled ends
      for (const row of joinSteps(plan)) {
        for (const each of row.drill) up.push(`${labels.get(row.id)} ${each.end}`)
        for (const each of row.drive) expect(up, `${start} ${row.id}`).toContain(`${each.board} ${each.end}`)
      }
    }
  })

  it('gives an end that only a side wall holds nothing to drill, drive or screw on', () => {
    const rows = joinSteps(joined(OLD))
    // In this plan Rod 1 runs from the left wall to Panel 1: one support, at the panel.
    expect(rowOf(rows, 'rod-1').supports.map((each) => [each.board, each.support])).toEqual([['Panel 1', 'open']])
    // Its top shelf runs from wall to wall over two panels.
    expect(rowOf(rows, 'shelf-5').drive.map((each) => each.board)).toEqual(['Panel 1', 'Panel 2'])
  })

  it('gives rows with nothing in them for a plan that has not been through the joinery', () => {
    const rows = joinSteps(plain(BALANCED))
    expect(rows).toHaveLength(16)
    for (const row of rows) expect([row.drill, row.drive, row.supports], row.id).toEqual([[], [], []])
  })

  it('gives no rows for a plan that is not ready', () => {
    expect(joinSteps(joined(TYPED))).toEqual([])
    expect(joinSteps(plain(TYPED))).toEqual([])
  })

  it('leaves the plan unchanged, and gives nothing of it back', () => {
    const plan = freeze(structuredClone(joined(BALANCED)))
    const was = JSON.stringify(plan)
    const rows = joinSteps(plan)
    expect(JSON.stringify(plan)).toBe(was)
    const joint = plan.joints.find((each) => each.id === 'shelf-1.left>panel-1')
    expect(rowOf(rows, 'shelf-1').drill[0].at).toEqual(joint.holes.at)
    expect(rowOf(rows, 'shelf-1').drill[0].at).not.toBe(joint.holes.at)
    const rod = plan.joints.find((each) => each.id === 'rod-1.left>panel-3')
    expect(rowOf(rows, 'rod-1').supports[0]).not.toBe(rod.support)
  })
})