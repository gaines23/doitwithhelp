// The calls to the server for a design's photo: the address, the method, and that the
// picture goes as a form with a file in it, not as JSON. fetch is replaced.
import { describe, it, expect, vi, afterEach } from 'vitest'

import { createDesign, deletePhoto, uploadPhoto } from './api.jsx'

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, created_on: '2026-12-29T10:00:00Z' }

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

describe('uploadPhoto', () => {
  it('posts the picture to the design as a form field named photo, with the CSRF token', async () => {
    document.cookie = 'csrftoken=abc123'
    vi.stubGlobal('fetch', vi.fn(async () => json(200, PHOTO)))
    const picture = new Blob(['pretend jpeg'], { type: 'image/jpeg' })

    expect(await uploadPhoto(7, picture)).toEqual(PHOTO)

    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/designs/7/photo/')
    expect(options.method).toBe('POST')
    expect(options.body).toBeInstanceOf(FormData)
    const sent = options.body.get('photo')
    expect(sent).toBeInstanceOf(File)
    expect(sent.name).toBe('photo.jpg')
    expect(await sent.text()).toBe('pretend jpeg')
    expect(options.headers['X-CSRFToken']).toBe('abc123')
    // No Content-Type of our own: the browser writes it, with the form's boundary in it.
    expect(options.headers).not.toHaveProperty('Content-Type')
  })

  it('fails with the status and the message of the answer when the server refuses the picture', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(400, { photo: "That file isn't a photo we can read." })))
    await expect(uploadPhoto(7, new Blob(['x']))).rejects.toMatchObject({ status: 400, body: { photo: "That file isn't a photo we can read." } })
  })
})

describe('deletePhoto', () => {
  it('sends DELETE to the same address', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))
    await deletePhoto(7)
    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/designs/7/photo/')
    expect(options.method).toBe('DELETE')
  })
})

describe('a call that sends an object', () => {
  it('still goes as JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { id: 1 })))
    await createDesign({ name: 'Hall closet' })
    const options = fetch.mock.calls[0][1]
    expect(options.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(options.body)).toEqual({ name: 'Hall closet' })
  })
})