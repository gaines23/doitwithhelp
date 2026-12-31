// Laying the photo of the back wall flat: which spot of the photo shows each place on the wall.
import { describe, expect, it } from 'vitest'
import { photoSpot, wallPhotoUVs, wallToPhoto } from './wallPhoto'

const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, corners: null, created_on: '2026-12-30T10:00:00Z' }

// A back wall seen a little from the left: top left, top right, bottom right, bottom left.
const WALL = [[400, 200], [1600, 260], [1580, 1300], [420, 1400]]
// A wall seen square on: its sides are straight up and down, and its top and bottom level.
const SQUARE_ON = [[200, 100], [1000, 100], [1000, 700], [200, 700]]
// A wall seen from its left end: the left edge is near and tall, the right edge far and short.
const FROM_THE_LEFT = [[0, 0], [100, 25], [100, 75], [0, 100]]

const spot = (corners, u, v) => photoSpot(wallToPhoto(corners), u, v)

// Where two lines cross, each given by two points on it. Worked out another way than
// wallToPhoto does it, to check one against the other.
function crossing([a, b], [c, d]) {
  const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0]))
    / ((b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]))
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
}

// How far the middle one of three spots is from the straight line through the other two.
function offLine(a, b, c) {
  const cross = (c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])
  return Math.abs(cross) / Math.hypot(c[0] - a[0], c[1] - a[1])
}

function expectSpot(got, want) {
  expect(got[0]).toBeCloseTo(want[0], 6)
  expect(got[1]).toBeCloseTo(want[1], 6)
}

describe('photoSpot', () => {
  it.each([
    ['a leaning wall', WALL],
    ['a wall seen square on', SQUARE_ON],
    ['a wall seen from its left end', FROM_THE_LEFT],
  ])('puts the four corners of %s on its four marks', (name, corners) => {
    expectSpot(spot(corners, 0, 0), corners[0])
    expectSpot(spot(corners, 1, 0), corners[1])
    expectSpot(spot(corners, 1, 1), corners[2])
    expectSpot(spot(corners, 0, 1), corners[3])
  })

  it('is plain stretching for a wall seen square on', () => {
    expectSpot(spot(SQUARE_ON, 0.5, 0.5), [600, 400])
    expectSpot(spot(SQUARE_ON, 0.25, 0.75), [400, 550])
    // No leaning-away in it.
    const [, , , , , , g, h] = wallToPhoto(SQUARE_ON)
    expect(g).toBeCloseTo(0, 12)
    expect(h).toBeCloseTo(0, 12)
  })

  it('puts the middle of the wall where the lines between opposite marks cross', () => {
    for (const corners of [WALL, SQUARE_ON, FROM_THE_LEFT]) {
      const middle = crossing([corners[0], corners[2]], [corners[1], corners[3]])
      expectSpot(spot(corners, 0.5, 0.5), middle)
    }
  })

  it('gives the near half of a wall more of the photo than the far half', () => {
    // Half way along the wall is two thirds of the way across its shape on the photo.
    expectSpot(spot(FROM_THE_LEFT, 0.5, 0.5), [200 / 3, 50])
    expectSpot(spot(FROM_THE_LEFT, 0.5, 0), [200 / 3, 50 / 3])
    expectSpot(spot(FROM_THE_LEFT, 0.5, 1), [200 / 3, 250 / 3])
  })

  it('keeps straight lines on the wall straight on the photo', () => {
    const numbers = wallToPhoto(WALL)
    // Three places in a line on the wall: along a shelf, up a panel, and on a slant.
    const lines = [
      [[0.1, 0.4], [0.5, 0.4], [0.9, 0.4]],
      [[0.3, 0.05], [0.3, 0.6], [0.3, 0.95]],
      [[0.1, 0.2], [0.4, 0.5], [0.8, 0.9]],
    ]
    for (const line of lines) {
      const [a, b, c] = line.map(([u, v]) => photoSpot(numbers, u, v))
      expect(offLine(a, b, c)).toBeLessThan(1e-6)
    }
  })

  it('keeps every place on the wall inside the marks', () => {
    const numbers = wallToPhoto(WALL)
    for (const u of [0.01, 0.3, 0.5, 0.77, 0.99]) {
      for (const v of [0.01, 0.3, 0.5, 0.77, 0.99]) {
        const [x, y] = photoSpot(numbers, u, v)
        expect(x).toBeGreaterThan(400)
        expect(x).toBeLessThan(1600)
        expect(y).toBeGreaterThan(200)
        expect(y).toBeLessThan(1400)
      }
    }
  })
})

describe('wallPhotoUVs', () => {
  it('gives two numbers for every point of the grid', () => {
    expect(wallPhotoUVs(WALL, PHOTO, 1, 1)).toHaveLength(2 * 2 * 2)
    expect(wallPhotoUVs(WALL, PHOTO, 4, 3)).toHaveLength(5 * 4 * 2)
    expect(wallPhotoUVs(WALL, PHOTO, 24, 24)).toHaveLength(25 * 25 * 2)
  })

  it('goes row by row from the top left, counting across the photo and up it', () => {
    // One square: its four points are the four marks. Top left, top right, bottom left,
    // bottom right.
    const uvs = wallPhotoUVs(WALL, PHOTO, 1, 1)

    const want = [
      400 / 2048, 1 - 200 / 1536,
      1600 / 2048, 1 - 260 / 1536,
      420 / 2048, 1 - 1400 / 1536,
      1580 / 2048, 1 - 1300 / 1536,
    ]
    uvs.forEach((n, i) => expect(n).toBeCloseTo(want[i], 9))
  })

  it('is the whole photo, corner to corner, when the marks are on its corners', () => {
    const whole = [[0, 0], [2048, 0], [2048, 1536], [0, 1536]]

    const uvs = wallPhotoUVs(whole, PHOTO, 2, 2)

    const want = [
      0, 1, 0.5, 1, 1, 1,
      0, 0.5, 0.5, 0.5, 1, 0.5,
      0, 0, 0.5, 0, 1, 0,
    ]
    uvs.forEach((n, i) => expect(n).toBeCloseTo(want[i], 9))
  })

  it('puts the grid point in the middle of the wall where photoSpot does', () => {
    // Two squares each way: the fifth point of nine is the middle of the wall.
    const uvs = wallPhotoUVs(FROM_THE_LEFT, { px_width: 100, px_height: 100 }, 2, 2)

    expect(uvs[8]).toBeCloseTo(2 / 3, 9)
    expect(uvs[9]).toBeCloseTo(0.5, 9)
  })

  it('stays on the photo for marks that are on the photo', () => {
    for (const n of wallPhotoUVs(WALL, PHOTO, 12, 12)) {
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThanOrEqual(1)
    }
  })
})