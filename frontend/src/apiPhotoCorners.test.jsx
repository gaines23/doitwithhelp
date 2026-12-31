// The call that saves where the back wall is on a design's photo. fetch is replaced.
import { describe, it, expect, vi, afterEach } from 'vitest'

import { savePhotoCorners } from './api.jsx'

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const WALL = [[400, 200], [1600, 260], [1580, 1300], [420, 1400]]
const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, corners: WALL, created_on: '2026-12-30T10:00:00Z' }

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

describe('savePhotoCorners', () => {
  it('puts the corners to the corners address of the design, and gives back the photo', async () => {
    document.cookie = 'csrftoken=abc123'
    vi.stubGlobal('fetch', vi.fn(async () => json(200, PHOTO)))

    expect(await savePhotoCorners(7, WALL)).toEqual(PHOTO)

    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/designs/7/photo/corners/')
    expect(options.method).toBe('PUT')
    expect(options.headers['Content-Type']).toBe('application/json')
    expect(options.headers['X-CSRFToken']).toBe('abc123')
    expect(JSON.parse(options.body)).toEqual({ corners: WALL })
  })

  it('sends null to clear the corners', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { ...PHOTO, corners: null })))

    expect((await savePhotoCorners(7, null)).corners).toBeNull()

    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ corners: null })
  })

  it('fails with the status and the message when the server refuses the corners', async () => {
    const corners = "Those corners don't make the shape of a wall. Put one on each corner of the back wall."
    vi.stubGlobal('fetch', vi.fn(async () => json(400, { corners })))

    await expect(savePhotoCorners(7, WALL)).rejects.toMatchObject({ status: 400, body: { corners } })
  })
})