// The call that asks the server to read a design's photo. fetch is replaced.
import { describe, it, expect, vi, afterEach } from 'vitest'

import { readPhoto } from './api.jsx'

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const READING = {
  sizes: { width: 2304, height: 3072, depth: 768 },
  obstacles: ['outlet'],
  description: 'A reach-in closet.',
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

describe('readPhoto', () => {
  it('posts to the reading address of the design, with the CSRF token and nothing else', async () => {
    document.cookie = 'csrftoken=abc123'
    vi.stubGlobal('fetch', vi.fn(async () => json(200, READING)))

    expect(await readPhoto(7)).toEqual(READING)

    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/designs/7/photo/reading/')
    expect(options.method).toBe('POST')
    expect(options.body).toBeUndefined()
    expect(options.headers['X-CSRFToken']).toBe('abc123')
  })

  it('fails with the status and the message when the limit is reached', async () => {
    const detail = "You've used all 10 photo readings for now. Type the sizes in instead, or try again tomorrow."
    vi.stubGlobal('fetch', vi.fn(async () => json(429, { detail })))

    await expect(readPhoto(7)).rejects.toMatchObject({ status: 429, body: { detail } })
  })
})