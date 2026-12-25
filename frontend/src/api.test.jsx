// The calls to the server for the boxes ticked on a design's instructions: the address,
// the method, what is sent and what is given back. fetch is replaced.
import { describe, it, expect, vi, afterEach } from 'vitest'

import { getProgress, updateProgress } from './api.jsx'

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
})

describe('getProgress', () => {
  it('reads the ticks of a design from its own address, and gives back the list', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { ticks: ['a', 'b'] })))
    const controller = new AbortController()
    expect(await getProgress('7', controller.signal)).toEqual(['a', 'b'])
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/designs/7/progress/')
    expect(options.method).toBe('GET')
    expect(options.body).toBeUndefined()
    expect(options.signal).toBe(controller.signal)
  })

  it('fails with the status of the answer for a design that is not there', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(404, { detail: 'Not found.' })))
    await expect(getProgress('7')).rejects.toMatchObject({ status: 404 })
  })
})

describe('updateProgress', () => {
  it('sends a change to the same address with PUT, as JSON, with the CSRF token, and gives back the list', async () => {
    document.cookie = 'csrftoken=abc123'
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { ticks: ['a', 'c'] })))
    expect(await updateProgress('7', { add: ['c'], remove: ['b'] })).toEqual(['a', 'c'])
    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/designs/7/progress/')
    expect(options.method).toBe('PUT')
    expect(JSON.parse(options.body)).toEqual({ add: ['c'], remove: ['b'] })
    expect(options.headers).toMatchObject({ 'Content-Type': 'application/json', 'X-CSRFToken': 'abc123' })
  })

  it('sends the whole list when it is given one', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { ticks: [] })))
    expect(await updateProgress('7', { ticks: [] })).toEqual([])
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ ticks: [] })
  })

  it('fails with the status and the body of the answer when the server refuses the change', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(400, { add: ['A build keeps 5000 ticks at most.'] })))
    await expect(updateProgress('7', { add: ['x'] })).rejects.toMatchObject({ status: 400, body: { add: ['A build keeps 5000 ticks at most.'] } })
  })
})