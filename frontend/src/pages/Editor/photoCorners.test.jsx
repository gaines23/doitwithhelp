// The working-out behind marking the back wall's corners on a photo.
import { describe, expect, it } from 'vitest'
import { isWall, moveCorner, onPhoto, startCorners, toPhoto } from './photoCorners'

const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, corners: null, created_on: '2026-12-30T10:00:00Z' }

// A back wall seen a little from the left: top left, top right, bottom right, bottom left.
const WALL = [[400, 200], [1600, 260], [1580, 1300], [420, 1400]]

describe('startCorners', () => {
  it('starts a quarter of the way in from each edge', () => {
    expect(startCorners(PHOTO)).toEqual([[512, 384], [1536, 384], [1536, 1152], [512, 1152]])
  })

  it('gives whole pixels for a photo whose size does not divide by four', () => {
    const corners = startCorners({ ...PHOTO, px_width: 301, px_height: 402 })

    expect(corners).toEqual([[75, 101], [226, 101], [226, 301], [75, 301]])
  })

  it('starts as a shape that can be saved, on wide photos and tall ones', () => {
    expect(isWall(startCorners(PHOTO))).toBe(true)
    expect(isWall(startCorners({ ...PHOTO, px_width: 1536, px_height: 2048 }))).toBe(true)
    expect(isWall(startCorners({ ...PHOTO, px_width: 300, px_height: 400 }))).toBe(true)
  })
})

describe('onPhoto', () => {
  it('leaves a whole pixel on the photo as it is', () => {
    expect(onPhoto([400, 200], PHOTO)).toEqual([400, 200])
  })

  it('moves a point to the nearest whole pixel', () => {
    expect(onPhoto([400.4, 199.5], PHOTO)).toEqual([400, 200])
  })

  it('moves a point that is off the photo onto its nearest edge', () => {
    expect(onPhoto([-30, 200], PHOTO)).toEqual([0, 200])
    expect(onPhoto([400, -0.2], PHOTO)).toEqual([400, 0])
    expect(onPhoto([2500, 200], PHOTO)).toEqual([2048, 200])
    expect(onPhoto([400, 1536.4], PHOTO)).toEqual([400, 1536])
    expect(onPhoto([-5, 9000], PHOTO)).toEqual([0, 1536])
  })
})

describe('toPhoto', () => {
  // The photo drawn at a quarter of its size, 100 px in from the left and 50 px down.
  const rect = { left: 100, top: 50, width: 512, height: 384 }

  it('turns a place on the screen into a place on the photo', () => {
    expect(toPhoto(100, 50, rect, PHOTO)).toEqual([0, 0])
    expect(toPhoto(612, 434, rect, PHOTO)).toEqual([2048, 1536])
    expect(toPhoto(356, 242, rect, PHOTO)).toEqual([1024, 768])
    expect(toPhoto(200, 100, rect, PHOTO)).toEqual([400, 200])
  })

  it('gives whole pixels when the screen place falls between them', () => {
    // The photo drawn at 300 by 225: one screen pixel is nearly 7 photo pixels.
    const small = { left: 0, top: 0, width: 300, height: 225 }

    expect(toPhoto(100, 100, small, PHOTO)).toEqual([683, 683])
  })

  it('keeps a pointer that has left the photo on its edge', () => {
    expect(toPhoto(20, 242, rect, PHOTO)).toEqual([0, 768])
    expect(toPhoto(356, 900, rect, PHOTO)).toEqual([1024, 1536])
  })

  it('gives nothing while the photo has no size on the screen', () => {
    expect(toPhoto(10, 10, { left: 0, top: 0, width: 0, height: 0 }, PHOTO)).toBeNull()
    expect(toPhoto(10, 10, { left: 0, top: 0, width: 512, height: 0 }, PHOTO)).toBeNull()
  })
})

describe('moveCorner', () => {
  it('moves one corner and keeps the other three', () => {
    expect(moveCorner(WALL, 2, [1500, 1250])).toEqual([[400, 200], [1600, 260], [1500, 1250], [420, 1400]])
  })

  it('gives a new list and leaves the one it was given alone', () => {
    const before = structuredClone(WALL)

    const moved = moveCorner(WALL, 0, [1, 2])

    expect(moved).not.toBe(WALL)
    expect(WALL).toEqual(before)
  })
})

describe('isWall', () => {
  it('takes a wall seen from the front, the side, and with the phone tipped over', () => {
    expect(isWall(WALL)).toBe(true)
    expect(isWall([[0, 0], [2048, 0], [2048, 1536], [0, 1536]])).toBe(true)
    expect(isWall([[1000, 100], [1100, 300], [1100, 1100], [1000, 1500]])).toBe(true)
    expect(isWall([[1000, 100], [1900, 700], [1000, 1400], [100, 700]])).toBe(true)
    expect(isWall([[0, 0], [2, 0], [2, 2], [0, 2]])).toBe(true)
  })

  // The same cases the server refuses (backend/designs/test_photo_corners.py, NOT_WALLS).
  // Every one is four good points on the photo. What is wrong is the shape, or the order.
  it.each([
    ['backwards', [WALL[0], WALL[3], WALL[2], WALL[1]]],
    ['starting at the top right', [WALL[1], WALL[2], WALL[3], WALL[0]]],
    ['starting at the bottom right', [WALL[2], WALL[3], WALL[0], WALL[1]]],
    ['starting at the bottom left', [WALL[3], WALL[0], WALL[1], WALL[2]]],
    ['upside down', [WALL[3], WALL[2], WALL[1], WALL[0]]],
    ['left and right swapped', [WALL[1], WALL[0], WALL[3], WALL[2]]],
    ['crossed over', [WALL[0], WALL[1], WALL[3], WALL[2]]],
    ['a corner pushed inwards', [[400, 200], [1600, 260], [900, 700], [420, 1400]]],
    ['three in a line', [[400, 200], [1000, 200], [1600, 200], [420, 1400]]],
    ['three in a line on a slant', [[0, 0], [100, 100], [200, 200], [50, 150]]],
    ['all in a line', [[100, 100], [200, 100], [300, 100], [400, 100]]],
    ['two the same', [[400, 200], [400, 200], [1580, 1300], [420, 1400]]],
    ['all the same', [[400, 200], [400, 200], [400, 200], [400, 200]]],
  ])('refuses corners that are %s', (name, corners) => {
    expect(isWall(corners)).toBe(false)
  })
})