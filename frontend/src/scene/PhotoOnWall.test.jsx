// The photo on the back wall of the 3D room. Nothing of three.js runs here: the picture and
// the shape are replaced, the component is called as a function, and what it asks three.js
// to draw is read.
import { describe, expect, it, vi, beforeEach } from 'vitest'

import PhotoOnWall from './PhotoOnWall.jsx'
import { usePhotoTexture, useWallPhotoGeometry } from './photoTexture'

vi.mock('./photoTexture', () => ({ usePhotoTexture: vi.fn(), useWallPhotoGeometry: vi.fn() }))

// A back wall seen a little from the left: top left, top right, bottom right, bottom left.
const WALL = [[400, 200], [1600, 260], [1580, 1300], [420, 1400]]
const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, corners: WALL, created_on: '2026-12-30T10:00:00Z' }

// Stand in for the loaded picture and the wall's shape.
const PICTURE = { name: 'the picture' }
const SHAPE = { name: 'the shape' }

const drawn = (props) => PhotoOnWall({ photo: PHOTO, W: 72, H: 96, ...props })

beforeEach(() => {
  vi.clearAllMocks()
  usePhotoTexture.mockReturnValue(PICTURE)
  useWallPhotoGeometry.mockReturnValue(SHAPE)
})

describe('PhotoOnWall', () => {
  it('draws nothing until the picture has loaded', () => {
    usePhotoTexture.mockReturnValue(null)

    expect(drawn()).toBeNull()
    expect(usePhotoTexture).toHaveBeenCalledWith(PHOTO.url)
  })

  it('is a mesh in the middle of the back wall, just in front of it', () => {
    const mesh = drawn()

    expect(mesh.type).toBe('mesh')
    // 36 in is half of 72, 48 in is half of 96, and 0.02 in keeps it off the wall's face.
    expect(mesh.props.position).toEqual([36, 48, 0.02])
    expect(drawn({ W: 60, H: 84 }).props.position).toEqual([30, 42, 0.02])
  })

  it('wears the shape made from the wall size, the marks and the photo', () => {
    const mesh = drawn()

    expect(useWallPhotoGeometry).toHaveBeenCalledWith(72, 96, WALL, PHOTO)
    expect(mesh.props.geometry).toBe(SHAPE)
  })

  it('is painted with the picture as it is, not lit by the room', () => {
    const material = drawn().props.children

    expect(material.type).toBe('meshBasicMaterial')
    expect(material.props.map).toBe(PICTURE)
    expect(material.props.toneMapped).toBe(false)
  })
})