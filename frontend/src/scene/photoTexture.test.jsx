// The picture and the shape three.js draws the photo on the back wall with. No picture is
// loaded here: three.js's loader is replaced by one the tests finish by hand.
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { PlaneGeometry, SRGBColorSpace } from 'three'

import { GRID, usePhotoTexture, useWallPhotoGeometry, wallPhotoGeometry } from './photoTexture'
import { wallPhotoUVs } from './wallPhoto'

// Every picture asked for: { url, finish }. finish(texture) is what three.js calls once the
// picture has loaded.
const asked = vi.hoisted(() => [])

vi.mock('three', async (importOriginal) => ({
  ...(await importOriginal()),
  TextureLoader: class {
    load(url, finish) {
      asked.push({ url, finish })
    }
  },
}))

const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, corners: null, created_on: '2026-12-30T10:00:00Z' }
// A back wall seen a little from the left: top left, top right, bottom right, bottom left.
const WALL = [[400, 200], [1600, 260], [1580, 1300], [420, 1400]]
// The whole photo, corner to corner.
const WHOLE = [[0, 0], [2048, 0], [2048, 1536], [0, 1536]]

// Stands in for a loaded picture.
const picture = () => ({ dispose: vi.fn() })

beforeEach(() => {
  asked.length = 0
})

describe('wallPhotoGeometry', () => {
  it('is a flat wall of the size asked for, cut into the grid', () => {
    const geometry = wallPhotoGeometry(72, 96, WALL, PHOTO)

    const points = (GRID + 1) * (GRID + 1)
    expect(geometry.attributes.position.count).toBe(points)
    expect(geometry.attributes.uv.count).toBe(points)
    // The first point is the wall's top left and the last its bottom right, measured from
    // the wall's middle.
    const at = (i) => [geometry.attributes.position.getX(i), geometry.attributes.position.getY(i)]
    expect(at(0)).toEqual([-36, 48])
    expect(at(GRID)).toEqual([36, 48])
    expect(at(points - 1)).toEqual([36, -48])
  })

  it('gives each point the spot of the photo that wallPhoto.jsx works out for it', () => {
    const geometry = wallPhotoGeometry(72, 96, WALL, PHOTO)

    const want = wallPhotoUVs(WALL, PHOTO, GRID, GRID)
    const got = Array.from(geometry.attributes.uv.array)
    expect(got).toHaveLength(want.length)
    got.forEach((n, i) => expect(n).toBeCloseTo(want[i], 5))
  })

  // three.js gives a plain flat shape UVs that spread the whole picture over it. Marks on
  // the photo's own corners must come to the same thing, point for point. This is the check
  // that the points are counted in the order three.js keeps them in.
  it('matches three.js itself when the marks are the corners of the photo', () => {
    const ours = Array.from(wallPhotoGeometry(72, 96, WHOLE, PHOTO).attributes.uv.array)
    const theirs = Array.from(new PlaneGeometry(72, 96, GRID, GRID).attributes.uv.array)

    expect(ours).toHaveLength(theirs.length)
    ours.forEach((n, i) => expect(n).toBeCloseTo(theirs[i], 5))
  })
})

describe('useWallPhotoGeometry', () => {
  const shapeFor = (props) => renderHook(({ W, corners, photo }) => useWallPhotoGeometry(W, 96, corners, photo), { initialProps: { W: 72, corners: WALL, photo: PHOTO, ...props } })

  it('gives the shape wallPhotoGeometry makes', () => {
    const { result } = shapeFor()

    const want = Array.from(wallPhotoGeometry(72, 96, WALL, PHOTO).attributes.uv.array)
    expect(Array.from(result.current.attributes.uv.array)).toEqual(want)
    expect(result.current.attributes.position.getX(0)).toBe(-36)
  })

  it('keeps the same shape while nothing about it changes', () => {
    const { result, rerender } = shapeFor()
    const first = result.current
    const dispose = vi.spyOn(first, 'dispose')

    rerender({ W: 72, corners: WALL, photo: PHOTO })

    expect(result.current).toBe(first)
    expect(dispose).not.toHaveBeenCalled()
  })

  it('makes a new shape when the wall or the marks change, and lets the old one go', () => {
    const { result, rerender } = shapeFor()
    const first = result.current
    const firstGone = vi.spyOn(first, 'dispose')

    rerender({ W: 60, corners: WALL, photo: PHOTO })

    const second = result.current
    expect(second).not.toBe(first)
    expect(second.attributes.position.getX(0)).toBe(-30)
    expect(firstGone).toHaveBeenCalledTimes(1)

    const secondGone = vi.spyOn(second, 'dispose')
    const moved = [[410, 200], WALL[1], WALL[2], WALL[3]]
    rerender({ W: 60, corners: moved, photo: { ...PHOTO, corners: moved } })

    expect(result.current).not.toBe(second)
    expect(secondGone).toHaveBeenCalledTimes(1)
  })

  it('lets the shape go when the scene closes', () => {
    const { result, unmount } = shapeFor()
    const dispose = vi.spyOn(result.current, 'dispose')

    unmount()

    expect(dispose).toHaveBeenCalledTimes(1)
  })
})

describe('usePhotoTexture', () => {
  it('gives nothing until the picture has loaded, then the picture', () => {
    const { result } = renderHook(() => usePhotoTexture(PHOTO.url))

    expect(result.current).toBeNull()
    expect(asked.map((load) => load.url)).toEqual([PHOTO.url])

    const loaded = picture()
    act(() => asked[0].finish(loaded))

    expect(result.current).toBe(loaded)
  })

  it('marks the picture as screen colours, and keeps it sharp from the side', () => {
    const { result } = renderHook(() => usePhotoTexture(PHOTO.url))

    act(() => asked[0].finish(picture()))

    expect(result.current.colorSpace).toBe(SRGBColorSpace)
    expect(result.current.anisotropy).toBe(16)
  })

  it('asks once, however often the scene is drawn again', () => {
    const { rerender } = renderHook(() => usePhotoTexture(PHOTO.url))

    rerender()
    rerender()

    expect(asked).toHaveLength(1)
  })

  it('loads the new picture when the address changes, and lets the old one go', () => {
    const { result, rerender } = renderHook(({ url }) => usePhotoTexture(url), { initialProps: { url: PHOTO.url } })
    const first = picture()
    act(() => asked[0].finish(first))

    rerender({ url: '/api/designs/7/photo/?v=4' })

    // Not the old picture while the new one loads.
    expect(result.current).toBeNull()
    expect(first.dispose).toHaveBeenCalledTimes(1)
    expect(asked.map((load) => load.url)).toEqual([PHOTO.url, '/api/designs/7/photo/?v=4'])

    const second = picture()
    act(() => asked[1].finish(second))

    expect(result.current).toBe(second)
    expect(second.dispose).not.toHaveBeenCalled()
  })

  it('lets the picture go when the scene closes', () => {
    const { unmount } = renderHook(() => usePhotoTexture(PHOTO.url))
    const loaded = picture()
    act(() => asked[0].finish(loaded))
    expect(loaded.dispose).not.toHaveBeenCalled()

    unmount()

    expect(loaded.dispose).toHaveBeenCalledTimes(1)
  })

  it('lets go of a picture that finishes loading after it is no longer wanted', () => {
    const { result, rerender, unmount } = renderHook(({ url }) => usePhotoTexture(url), { initialProps: { url: PHOTO.url } })
    rerender({ url: '/api/designs/7/photo/?v=4' })

    // The first picture arrives late.
    const late = picture()
    act(() => asked[0].finish(late))

    expect(late.dispose).toHaveBeenCalledTimes(1)
    expect(result.current).toBeNull()

    unmount()
    const later = picture()
    asked[1].finish(later)
    expect(later.dispose).toHaveBeenCalledTimes(1)
  })
})