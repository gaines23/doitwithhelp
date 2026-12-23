import { describe, expect, it } from 'vitest'
import { box, boxesTouch } from './boxes.js'

// A box from its six edges, in stored units.
const at = (x0, x1, y0, y1, z0, z1) => ({ x0, x1, y0, y1, z0, z1 })

// A cube 10 units on a side, and one the same size on each of its six sides.
const cube = at(10, 20, 10, 20, 10, 20)
const SIDES = [
  ['x', 'left', at(0, 10, 10, 20, 10, 20)],
  ['x', 'right', at(20, 30, 10, 20, 10, 20)],
  ['y', 'below', at(10, 20, 0, 10, 10, 20)],
  ['y', 'above', at(10, 20, 20, 30, 10, 20)],
  ['z', 'back', at(10, 20, 10, 20, 0, 10)],
  ['z', 'front', at(10, 20, 10, 20, 20, 30)],
]
const OPPOSITE = { left: 'right', right: 'left', below: 'above', above: 'below', back: 'front', front: 'back' }

describe('boxesTouch', () => {
  for (const [axis, side, other] of SIDES) {
    it(`${side}: finds a box that touches that side`, () => {
      expect(boxesTouch(cube, other)).toEqual({ axis, side })
    })
  }

  it('names the side of the first box that the second is on, so swapping them gives the opposite side', () => {
    for (const [axis, side, other] of SIDES) {
      expect(boxesTouch(other, cube), side).toEqual({ axis, side: OPPOSITE[side] })
    }
  })

  it('still touches when the two faces only partly cover each other', () => {
    expect(boxesTouch(cube, at(20, 30, 19, 40, 19, 40))).toEqual({ axis: 'x', side: 'right' })
    expect(boxesTouch(cube, at(0, 11, 20, 30, 0, 11))).toEqual({ axis: 'y', side: 'above' })
    expect(boxesTouch(cube, at(19, 40, 19, 40, 0, 10))).toEqual({ axis: 'z', side: 'back' })
  })

  it('does not touch a box that meets it only along an edge', () => {
    expect(boxesTouch(cube, at(20, 30, 20, 30, 10, 20))).toBeNull()
    expect(boxesTouch(cube, at(20, 30, 10, 20, 20, 30))).toBeNull()
    expect(boxesTouch(cube, at(10, 20, 20, 30, 20, 30))).toBeNull()
    expect(boxesTouch(cube, at(0, 10, 0, 10, 10, 20))).toBeNull()
    expect(boxesTouch(cube, at(0, 10, 10, 20, 0, 10))).toBeNull()
  })

  it('does not touch a box that meets it only at a corner', () => {
    expect(boxesTouch(cube, at(20, 30, 20, 30, 20, 30))).toBeNull()
    expect(boxesTouch(cube, at(0, 10, 0, 10, 0, 10))).toBeNull()
  })

  it('does not touch a box 1/32 in away', () => {
    expect(boxesTouch(cube, at(21, 30, 10, 20, 10, 20))).toBeNull()
    expect(boxesTouch(cube, at(0, 9, 10, 20, 10, 20))).toBeNull()
    expect(boxesTouch(cube, at(10, 20, 21, 30, 10, 20))).toBeNull()
    expect(boxesTouch(cube, at(10, 20, 0, 9, 10, 20))).toBeNull()
    expect(boxesTouch(cube, at(10, 20, 10, 20, 21, 30))).toBeNull()
    expect(boxesTouch(cube, at(10, 20, 10, 20, 0, 9))).toBeNull()
  })

  it('does not touch a box that shares any volume with it', () => {
    expect(boxesTouch(cube, at(19, 30, 10, 20, 10, 20))).toBeNull()   // 1/32 in into it, from each side
    expect(boxesTouch(cube, at(0, 11, 10, 20, 10, 20))).toBeNull()
    expect(boxesTouch(cube, at(10, 20, 19, 30, 10, 20))).toBeNull()
    expect(boxesTouch(cube, at(10, 20, 0, 11, 10, 20))).toBeNull()
    expect(boxesTouch(cube, at(10, 20, 10, 20, 19, 30))).toBeNull()
    expect(boxesTouch(cube, at(10, 20, 10, 20, 0, 11))).toBeNull()
    expect(boxesTouch(cube, cube)).toBeNull()                         // the same box
    expect(boxesTouch(cube, at(12, 18, 12, 18, 12, 18))).toBeNull()   // inside it
    expect(boxesTouch(cube, at(12, 18, 10, 20, 10, 20))).toBeNull()   // inside it, with faces level
    expect(boxesTouch(cube, at(0, 30, 0, 30, 0, 30))).toBeNull()      // around it
  })

  it('leaves the boxes it was given unchanged', () => {
    const a = at(10, 20, 10, 20, 10, 20)
    const b = at(20, 30, 10, 20, 10, 20)     // touches a
    const far = at(40, 50, 10, 20, 10, 20)   // does not
    const before = JSON.stringify([a, b, far])
    boxesTouch(a, b)
    boxesTouch(a, far)
    expect(JSON.stringify([a, b, far])).toBe(before)
  })
})

// Real parts, as the Balanced layout with drawers stores them in a space 72 in wide and 96 in high.
describe('boxesTouch, on the boxes of stored parts', () => {
  const s = { boardT: 24, rodR: 21 }   // 3/4 in and 21/32 in
  const panel = box({ id: 'panel-1', type: 'panel', x: 960, h: 2664, z: 0, d: 448 }, s)
  const part = (fields) => box({ z: 0, d: 448, ...fields }, s)

  it('finds a shelf end on a face of the panel', () => {
    const shelf = part({ id: 'shelf-1', type: 'shelf', x0: 984, x1: 1544, y: 1152 })
    expect(boxesTouch(panel, shelf)).toEqual({ axis: 'x', side: 'right' })
    expect(boxesTouch(shelf, panel)).toEqual({ axis: 'x', side: 'left' })
  })

  it('finds a shelf that lies on top of the panel, also when it runs on past both faces', () => {
    const top = part({ id: 'shelf-5', type: 'shelf', x0: 0, x1: 2304, y: 2688 })
    expect(boxesTouch(panel, top)).toEqual({ axis: 'y', side: 'above' })
  })

  it('finds a rod end on a face of the panel', () => {
    const rod = part({ id: 'rod-1', type: 'rod', x0: 24, x1: 960, y: 2576, z: 352 })
    expect(boxesTouch(panel, rod)).toEqual({ axis: 'x', side: 'left' })
  })

  it('does not find a shelf 1/32 in above the top of the panel, or one that stops 1/32 in short of its face', () => {
    expect(boxesTouch(panel, part({ id: 'shelf-5', type: 'shelf', x0: 0, x1: 2304, y: 2689 }))).toBeNull()
    expect(boxesTouch(panel, part({ id: 'shelf-1', type: 'shelf', x0: 985, x1: 1544, y: 1152 }))).toBeNull()
  })

  it('does not find a shelf that is on the same face but higher than the panel reaches', () => {
    expect(boxesTouch(panel, part({ id: 'shelf-9', type: 'shelf', x0: 984, x1: 1544, y: 2712 }))).toBeNull()
  })
})