// Where the pocket holes go along a joint. Which joints have them is tested in
// methods.test.jsx.
import { describe, expect, it } from 'vitest'
import { holePositions, JOINT_DEFAULTS } from './holes.jsx'

const inches = (n) => n * 32   // stored units are 1/32 in
// The space between each hole and the next.
const gaps = (holes) => holes.slice(1).map((at, i) => at - holes[i])

describe('JOINT_DEFAULTS', () => {
  it('has the screw as text, and the three distances in inches', () => {
    expect(JOINT_DEFAULTS).toEqual({
      pocketScrew: '1 1/4 in coarse-thread washer-head pocket-hole screw',
      pocketEdge: 1,
      pocketSpacing: 6,
      pocketStagger: 0.25,
    })
  })

  it('moves two facing holes half an inch apart, and leaves an end hole 3/4 in or more from its edge', () => {
    // Each of the two is moved by pocketStagger, in opposite directions.
    expect(2 * JOINT_DEFAULTS.pocketStagger).toBe(0.5)
    expect(JOINT_DEFAULTS.pocketEdge - JOINT_DEFAULTS.pocketStagger).toBe(0.75)
    expect(JOINT_DEFAULTS.pocketEdge + JOINT_DEFAULTS.pocketStagger).toBe(1.25)
    // A hole that is moved stays half of pocketEdge or more from the end of its joint.
    expect(JOINT_DEFAULTS.pocketEdge - JOINT_DEFAULTS.pocketStagger).toBeGreaterThanOrEqual(JOINT_DEFAULTS.pocketEdge / 2)
  })
})

describe('holePositions', () => {
  it('puts three holes on the end of a 14 in shelf: 1 in from each edge and one in the middle', () => {
    expect(holePositions(inches(14))).toEqual([inches(1), inches(7), inches(13)])
  })

  it('puts two holes on a rail or a toe kick 3 1/2 in wide, 1 in from each edge', () => {
    expect(holePositions(inches(3.5))).toEqual([inches(1), inches(2.5)])
  })

  it('puts one hole, in the middle, on a joint under 3 in long', () => {
    expect(holePositions(inches(2.5))).toEqual([inches(1.25)])
    expect(holePositions(95)).toEqual([47])
    // At 3 in there is room for two, 1 in apart.
    expect(holePositions(inches(3))).toEqual([inches(1), inches(2)])
  })

  it('puts none on a joint under 2 in long: a hole in its middle would be less than 1 in from both ends', () => {
    expect(holePositions(inches(1))).toEqual([])
    expect(holePositions(inches(0.5))).toEqual([])
    // A sliver, where the middle is the edge itself.
    expect(holePositions(1)).toEqual([])
    expect(holePositions(inches(2) - 1)).toEqual([])
    // At 2 in the one hole is 1 in from each end, which is as near as a hole may be.
    expect(holePositions(inches(2))).toEqual([inches(1)])
    expect(holePositions(inches(2) + 1)).toEqual([inches(1)])
  })

  it('adds a hole each time the holes would be more than 6 in apart', () => {
    // 12 in between the first and the last is two spaces of 6 in. One more unit makes three.
    expect(holePositions(inches(14))).toHaveLength(3)
    expect(holePositions(inches(14) + 1)).toHaveLength(4)
    expect(holePositions(inches(8))).toEqual([inches(1), inches(7)])
    expect(holePositions(inches(8) + 1)).toHaveLength(3)
    expect(holePositions(inches(24))).toEqual([inches(1), inches(6.5), inches(12), inches(17.5), inches(23)])
  })

  it('gives whole units where the spaces do not divide evenly', () => {
    // 15 in: 13 in between the first and the last, in three spaces.
    expect(holePositions(inches(15))).toEqual([32, 170, 309, 448])
    expect(gaps(holePositions(inches(15)))).toEqual([138, 139, 139])
  })

  it('keeps its promises for every length up to 8 ft', () => {
    for (let length = 1; length <= inches(96); length++) {
      const holes = holePositions(length)
      expect(holes.every(Number.isInteger), `${length}`).toBe(true)
      expect(holes.every((at) => at >= 0 && at < length), `${length}`).toBe(true)
      // Under 2 in there is no room for a hole, and under 3 in there is room for one,
      // which is 1 in or more from both ends.
      if (length < inches(2)) {
        expect(holes, `${length}`).toEqual([])
        continue
      }
      if (length < inches(3)) {
        expect(holes, `${length}`).toHaveLength(1)
        expect(holes[0] >= inches(1) && length - holes[0] >= inches(1), `${length}`).toBe(true)
        continue
      }
      // 1 in from each end, in order, and never more than 6 in apart.
      expect([holes[0], holes.at(-1)], `${length}`).toEqual([inches(1), length - inches(1)])
      expect(gaps(holes).every((gap) => gap > 0 && gap <= inches(6)), `${length}`).toBe(true)
      // No more holes than that takes.
      expect(holes, `${length}`).toHaveLength(Math.ceil((length - inches(2)) / inches(6)) + 1)
      // The spaces differ by no more than one unit.
      expect(Math.max(...gaps(holes)) - Math.min(...gaps(holes)), `${length}`).toBeLessThanOrEqual(1)
    }
  })

  it('gives none for a joint with no length', () => {
    expect(holePositions(0)).toEqual([])
    expect(holePositions(-32)).toEqual([])
    expect(holePositions(undefined)).toEqual([])
    expect(holePositions(NaN)).toEqual([])
  })

  it('goes by the settings it is given, and changes nothing in them', () => {
    const settings = Object.freeze({ pocketScrew: 'any', pocketEdge: 2, pocketSpacing: 4 })
    // 2 in from each edge, and 10 in between in three spaces of no more than 4 in.
    expect(holePositions(inches(14), settings)).toEqual([64, 170, 277, 384])
    expect(gaps(holePositions(inches(14), settings)).every((gap) => gap <= inches(4))).toBe(true)
    // Under three times the edge distance: one hole.
    expect(holePositions(inches(5), settings)).toEqual([inches(2.5)])
    // Under twice the edge distance: none. 3 1/2 in has two holes at the starting values.
    expect(holePositions(inches(4), settings)).toEqual([inches(2)])
    expect(holePositions(inches(3.5), settings)).toEqual([])
    expect(holePositions(inches(3.5))).toEqual([inches(1), inches(2.5)])
  })
})