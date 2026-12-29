// The boxes a user has ticked, loaded from the server and saved to it one change at a
// time. The server is replaced: each test says what it answers.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, cleanup, waitFor } from '@testing-library/react'

import * as api from '../api'
import { useTicks, whenTicksSaved } from './useTicks'

vi.mock('../api')

const LOAD_FAILED = "Couldn't load the boxes you ticked before. Check your connection and reload."
const SAVE_FAILED = "Couldn't save that. Check your connection and try again."

// An answer that is held until it is let go, with what it then gives or fails with.
function held() {
  let give
  let fail
  const answer = new Promise((resolve, reject) => { give = resolve; fail = reject })
  return { answer, give, fail }
}
// Lets every answer that is ready be taken in.
const settle = () => act(async () => {})

// The requests of a design wait for one another, whichever test made them, and some tests
// hold an answer back for good. So each test has a design of its own, and a second one.
let designs = 0
let ID
let OTHER

beforeEach(() => {
  designs += 2
  ID = String(designs)
  OTHER = String(designs + 1)
  api.getProgress.mockReset()
  api.updateProgress.mockReset()
  api.getProgress.mockResolvedValue([])
})
afterEach(cleanup)

// These come first in the file. whenTicksSaved waits for the requests of every design, and
// some tests after these hold an answer back for good. Each test here ends every request
// it makes.
describe('waiting for the changes on their way, as logging out does', () => {
  // Whether the wait has ended, read after the answers that are ready have been taken in.
  function waiting() {
    const wait = { ended: false }
    whenTicksSaved().then(() => { wait.ended = true })
    return wait
  }

  it('ends at once when nothing was ever asked, and when every request has been answered', async () => {
    await expect(whenTicksSaved()).resolves.toBeUndefined()

    api.updateProgress.mockResolvedValue(['a'])
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    await waitFor(() => expect(result.current.ticks).toEqual(['a']))
    await settle()
    const wait = waiting()
    await settle()
    expect(wait.ended).toBe(true)
  })

  it('does not end while a change is on its way, and ends when it has been saved', async () => {
    const save = held()
    api.updateProgress.mockReturnValue(save.answer)
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))

    const wait = waiting()
    await settle()
    expect(wait.ended).toBe(false)
    await act(async () => save.give(['a']))
    await settle()
    expect(wait.ended).toBe(true)
    expect(result.current.ticks).toEqual(['a'])
  })

  it('waits for every change in line, not only the one being sent', async () => {
    const first = held()
    const second = held()
    api.updateProgress.mockReturnValueOnce(first.answer).mockReturnValueOnce(second.answer)
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    act(() => result.current.change({ add: ['b'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))

    const wait = waiting()
    await act(async () => first.give(['a']))
    await settle()
    expect(api.updateProgress).toHaveBeenCalledTimes(2)
    expect(wait.ended).toBe(false)
    await act(async () => second.give(['a', 'b']))
    await settle()
    expect(wait.ended).toBe(true)
  })

  it('ends when the change could not be saved: it waits for an answer, not for a save', async () => {
    const save = held()
    api.updateProgress.mockReturnValue(save.answer)
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))

    const wait = waiting()
    await settle()
    expect(wait.ended).toBe(false)
    await act(async () => save.fail(new Error('offline')))
    await settle()
    expect(wait.ended).toBe(true)
    expect(result.current.message).toBe(SAVE_FAILED)
  })

  it('waits for the changes of every design, and of a page that has gone', async () => {
    const one = held()
    const other = held()
    api.updateProgress.mockImplementation((id) => (id === ID ? one.answer : other.answer))
    const first = renderHook(() => useTicks(ID))
    const second = renderHook(() => useTicks(OTHER))
    await settle()
    act(() => first.result.current.change({ add: ['a'] }))
    act(() => second.result.current.change({ add: ['x'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(2))
    // The reader leaves the first design's page before its change is answered.
    first.unmount()

    const wait = waiting()
    await act(async () => other.give(['x']))
    await settle()
    expect(wait.ended).toBe(false)
    await act(async () => one.give(['a']))
    await settle()
    expect(wait.ended).toBe(true)
  })

  it('waits for a change made while it waits', async () => {
    const first = held()
    const second = held()
    api.updateProgress.mockReturnValueOnce(first.answer).mockReturnValueOnce(second.answer)
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))

    const wait = waiting()
    await settle()
    act(() => result.current.change({ add: ['b'] }))
    await act(async () => first.give(['a']))
    await settle()
    expect(api.updateProgress).toHaveBeenCalledTimes(2)
    expect(wait.ended).toBe(false)
    await act(async () => second.give(['a', 'b']))
    await settle()
    expect(wait.ended).toBe(true)
  })

  it('waits no longer than 10 s for a request that never answers', async () => {
    const save = held()
    api.updateProgress.mockReturnValue(save.answer)
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    await settle()
    expect(api.updateProgress).toHaveBeenCalledTimes(1)

    vi.useFakeTimers()
    try {
      const wait = waiting()
      await act(async () => { await vi.advanceTimersByTimeAsync(9999) })
      expect(wait.ended).toBe(false)
      await act(async () => { await vi.advanceTimersByTimeAsync(1) })
      expect(wait.ended).toBe(true)
      // It leaves no timer behind, whichever way it ended.
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
      // The request is ended, so it is not still in line in the tests after this one.
      await act(async () => save.give(['a']))
    }
  })

  it('leaves no timer behind when the requests end first', async () => {
    api.updateProgress.mockResolvedValue(['a'])
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    vi.useFakeTimers()
    try {
      act(() => result.current.change({ add: ['a'] }))
      const wait = waiting()
      await act(async () => { await vi.advanceTimersByTimeAsync(0) })
      expect(wait.ended).toBe(true)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('loading', () => {
  it('has no tick until the server has answered, then the ticks it gave', async () => {
    const load = held()
    api.getProgress.mockReturnValue(load.answer)
    const { result } = renderHook(() => useTicks(ID))
    expect(result.current.ticks).toEqual([])
    expect(result.current.message).toBe('')
    await act(async () => load.give(['a', 'b']))
    expect(result.current.ticks).toEqual(['a', 'b'])
    expect(api.getProgress).toHaveBeenCalledTimes(1)
    expect(api.getProgress.mock.calls[0][0]).toBe(ID)
    expect(api.updateProgress).not.toHaveBeenCalled()
  })

  it('says so, and has no tick, when the server cannot be reached', async () => {
    api.getProgress.mockRejectedValue(new Error('offline'))
    const { result } = renderHook(() => useTicks(ID))
    await waitFor(() => expect(result.current.message).toBe(LOAD_FAILED))
    expect(result.current.ticks).toEqual([])
  })

  it('takes an answer that is not a list of keys as no answer, and keeps only the text of a list', async () => {
    for (const answer of [undefined, null, 'a', { ticks: ['a'] }, 7]) {
      api.getProgress.mockResolvedValue(answer)
      const { result, unmount } = renderHook(() => useTicks(ID))
      await waitFor(() => expect(result.current.message, String(answer)).toBe(LOAD_FAILED))
      expect(result.current.ticks).toEqual([])
      unmount()
    }
    api.getProgress.mockResolvedValue(['a', 3, null, 'b'])
    const { result } = renderHook(() => useTicks(ID))
    await waitFor(() => expect(result.current.ticks).toEqual(['a', 'b']))
    expect(result.current.message).toBe('')
  })

  it('asks once, however often it is drawn again', async () => {
    const { result, rerender } = renderHook(() => useTicks(ID))
    await settle()
    rerender()
    rerender()
    expect(api.getProgress).toHaveBeenCalledTimes(1)
    expect(result.current.ticks).toEqual([])
  })

  it('stops asking when the page goes: the request is called off', async () => {
    const load = held()
    api.getProgress.mockReturnValue(load.answer)
    const { unmount } = renderHook(() => useTicks(ID))
    await settle()
    const signal = api.getProgress.mock.calls[0][1]
    expect(signal.aborted).toBe(false)
    unmount()
    expect(signal.aborted).toBe(true)
  })

  it('says nothing when the request was called off', async () => {
    const off = new Error('called off')
    off.name = 'AbortError'
    api.getProgress.mockRejectedValue(off)
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    expect(result.current.message).toBe('')
  })
})

describe('a change', () => {
  it('ticks at once, sends only the key that changed, and then has what the server answered', async () => {
    api.getProgress.mockResolvedValue(['a'])
    const save = held()
    api.updateProgress.mockReturnValue(save.answer)
    const { result } = renderHook(() => useTicks(ID))
    await waitFor(() => expect(result.current.ticks).toEqual(['a']))

    act(() => result.current.change({ add: ['b'] }))
    expect(result.current.ticks).toEqual(['a', 'b'])
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
    expect(api.updateProgress.mock.calls[0]).toEqual([ID, { add: ['b'], remove: [] }])
    // The server also has a tick made on another device: it shows once the save is answered.
    await act(async () => save.give(['a', 'z', 'b']))
    expect(result.current.ticks).toEqual(['a', 'z', 'b'])
    expect(result.current.message).toBe('')
  })

  it('unticks at once and sends the key to remove', async () => {
    api.getProgress.mockResolvedValue(['a', 'b'])
    api.updateProgress.mockResolvedValue(['b'])
    const { result } = renderHook(() => useTicks(ID))
    await waitFor(() => expect(result.current.ticks).toEqual(['a', 'b']))
    act(() => result.current.change({ remove: ['a'] }))
    expect(result.current.ticks).toEqual(['b'])
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
    expect(api.updateProgress.mock.calls[0]).toEqual([ID, { add: [], remove: ['a'] }])
    await settle()
    expect(result.current.ticks).toEqual(['b'])
  })

  it('replaces the whole list when it is given one: an empty one unticks everything', async () => {
    api.getProgress.mockResolvedValue(['a', 'b'])
    api.updateProgress.mockResolvedValue([])
    const { result } = renderHook(() => useTicks(ID))
    await waitFor(() => expect(result.current.ticks).toEqual(['a', 'b']))
    act(() => result.current.change({ ticks: [] }))
    expect(result.current.ticks).toEqual([])
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
    expect(api.updateProgress.mock.calls[0]).toEqual([ID, { ticks: [] }])
    await settle()
    expect(result.current.ticks).toEqual([])
  })

  it('has each key once: a key that is ticked again keeps its place', async () => {
    api.getProgress.mockResolvedValue(['a', 'b'])
    api.updateProgress.mockReturnValue(held().answer)
    const { result } = renderHook(() => useTicks(ID))
    await waitFor(() => expect(result.current.ticks).toEqual(['a', 'b']))
    act(() => result.current.change({ add: ['a'] }))
    expect(result.current.ticks).toEqual(['a', 'b'])
  })

  it('sends changes one at a time, in the order made, and shows them all while they wait', async () => {
    const first = held()
    const second = held()
    api.updateProgress.mockReturnValueOnce(first.answer).mockReturnValueOnce(second.answer)
    const { result } = renderHook(() => useTicks(ID))
    await settle()

    act(() => result.current.change({ add: ['a'] }))
    act(() => result.current.change({ add: ['b'] }))
    act(() => result.current.change({ remove: ['a'] }))
    expect(result.current.ticks).toEqual(['b'])
    await settle()
    // The second is not sent until the first is answered.
    expect(api.updateProgress).toHaveBeenCalledTimes(1)

    await act(async () => first.give(['a']))
    // The answer to the first does not undo the two that are still on their way.
    expect(result.current.ticks).toEqual(['b'])
    expect(api.updateProgress).toHaveBeenCalledTimes(2)
    api.updateProgress.mockResolvedValue(['b'])
    await act(async () => second.give(['a', 'b']))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(3))
    expect(api.updateProgress.mock.calls.map(([, change]) => change)).toEqual([{ add: ['a'], remove: [] }, { add: ['b'], remove: [] }, { add: [], remove: ['a'] }])
    await settle()
    expect(result.current.ticks).toEqual(['b'])
  })

  it('waits for the load before it sends, and keeps a tick made before the load was answered', async () => {
    const load = held()
    api.getProgress.mockReturnValue(load.answer)
    api.updateProgress.mockResolvedValue(['x', 'a'])
    const { result } = renderHook(() => useTicks(ID))
    act(() => result.current.change({ add: ['a'] }))
    expect(result.current.ticks).toEqual(['a'])
    await settle()
    expect(api.updateProgress).not.toHaveBeenCalled()

    await act(async () => load.give(['x']))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
    await settle()
    expect(result.current.ticks).toEqual(['x', 'a'])
  })

  it('goes back to what is saved, and says so, when a change cannot be saved', async () => {
    api.getProgress.mockResolvedValue(['a'])
    api.updateProgress.mockRejectedValueOnce(new Error('offline'))
    const { result } = renderHook(() => useTicks(ID))
    await waitFor(() => expect(result.current.ticks).toEqual(['a']))
    act(() => result.current.change({ add: ['b'] }))
    expect(result.current.ticks).toEqual(['a', 'b'])
    await waitFor(() => expect(result.current.message).toBe(SAVE_FAILED))
    expect(result.current.ticks).toEqual(['a'])

    // The next change clears the message at once, and is saved.
    api.updateProgress.mockResolvedValue(['a', 'c'])
    act(() => result.current.change({ add: ['c'] }))
    expect(result.current.message).toBe('')
    await settle()
    expect(result.current.ticks).toEqual(['a', 'c'])
    expect(result.current.message).toBe('')
  })

  it('still sends the changes after one that failed', async () => {
    api.updateProgress.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(['b'])
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    act(() => result.current.change({ add: ['b'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(2))
    await settle()
    expect(result.current.ticks).toEqual(['b'])
    expect(result.current.message).toBe(SAVE_FAILED)
  })

  it('takes a save answered with something that is not a list as not saved', async () => {
    api.updateProgress.mockResolvedValue(undefined)
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    await waitFor(() => expect(result.current.message).toBe(SAVE_FAILED))
    expect(result.current.ticks).toEqual([])
  })

  it('sends a change though the load failed, and then has what the server answered', async () => {
    api.getProgress.mockRejectedValue(new Error('offline'))
    api.updateProgress.mockResolvedValue(['old', 'a'])
    const { result } = renderHook(() => useTicks(ID))
    await waitFor(() => expect(result.current.message).toBe(LOAD_FAILED))
    act(() => result.current.change({ add: ['a'] }))
    await waitFor(() => expect(result.current.ticks).toEqual(['old', 'a']))
    expect(result.current.message).toBe('')
  })

  it('still sends a change made just before the page goes', async () => {
    api.updateProgress.mockResolvedValue(['a'])
    const { result, unmount } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    unmount()
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
    expect(api.updateProgress.mock.calls[0]).toEqual([ID, { add: ['a'], remove: [] }])
  })
})

describe('a sign-in that has ended', () => {
  const SIGNED_OUT = "You have been signed out, so the boxes can't be saved. Reload the page and sign in again."
  const refused = (status) => Object.assign(new Error('refused'), { status })

  it('says to sign in again, not to check the connection, when the server refuses a change', async () => {
    for (const status of [401, 403]) {
      api.updateProgress.mockRejectedValueOnce(refused(status))
      const { result, unmount } = renderHook(() => useTicks(ID))
      await settle()
      act(() => result.current.change({ add: ['a'] }))
      await waitFor(() => expect(result.current.message, String(status)).toBe(SIGNED_OUT))
      expect(result.current.ticks).toEqual([])
      unmount()
    }
  })

  it('says the same when the ticks cannot be loaded for that reason', async () => {
    api.getProgress.mockRejectedValue(refused(403))
    const { result } = renderHook(() => useTicks(ID))
    await waitFor(() => expect(result.current.message).toBe(SIGNED_OUT))
  })

  it('keeps the words about the connection for a server that fails, and for one that cannot be reached', async () => {
    for (const failure of [refused(500), refused(404), new Error('offline')]) {
      api.updateProgress.mockRejectedValueOnce(failure)
      const { result, unmount } = renderHook(() => useTicks(ID))
      await settle()
      act(() => result.current.change({ add: ['a'] }))
      await waitFor(() => expect(result.current.message).toBe(SAVE_FAILED))
      unmount()
    }
  })
})

describe('a page opened again while changes are still on their way', () => {
  it('loads the ticks after the changes of the page before have been saved, so it shows them', async () => {
    let server = []
    const save = held()
    api.getProgress.mockImplementation(async () => [...server])
    api.updateProgress.mockImplementation(async (id, change) => {
      await save.answer
      server = [...server, ...change.add]
      return [...server]
    })
    const first = renderHook(() => useTicks(ID))
    await settle()
    act(() => first.result.current.change({ add: ['a'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
    // The reader leaves and comes straight back, before the save is answered.
    first.unmount()
    const second = renderHook(() => useTicks(ID))
    await settle()
    // Its load waits its turn behind that save.
    expect(api.getProgress).toHaveBeenCalledTimes(1)
    expect(second.result.current.ticks).toEqual([])

    await act(async () => save.give())
    await waitFor(() => expect(second.result.current.ticks).toEqual(['a']))
    expect(api.getProgress).toHaveBeenCalledTimes(2)
    expect(second.result.current.message).toBe('')
  })

  it('still loads when the change before it could not be saved', async () => {
    const save = held()
    api.getProgress.mockResolvedValue(['x'])
    api.updateProgress.mockReturnValue(save.answer)
    const first = renderHook(() => useTicks(ID))
    await settle()
    act(() => first.result.current.change({ add: ['a'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
    first.unmount()
    const second = renderHook(() => useTicks(ID))
    await act(async () => save.fail(new Error('offline')))
    await waitFor(() => expect(second.result.current.ticks).toEqual(['x']))
    // The failure was the first page's to tell: this one loaded, and says nothing.
    expect(second.result.current.message).toBe('')
  })

  it('does not wait for the requests of another design', async () => {
    api.updateProgress.mockReturnValue(held().answer)
    api.getProgress.mockImplementation(async (id) => (id === OTHER ? ['x'] : []))
    const first = renderHook(() => useTicks(ID))
    await settle()
    act(() => first.result.current.change({ add: ['a'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
    const other = renderHook(() => useTicks(OTHER))
    await waitFor(() => expect(other.result.current.ticks).toEqual(['x']))
  })
})

describe('another design', () => {
  it('starts again: no tick of the design before, a load of its own, and changes sent for it', async () => {
    api.getProgress.mockImplementation(async (id) => (id === ID ? ['a'] : ['x']))
    api.updateProgress.mockResolvedValue(['x', 'y'])
    const { result, rerender } = renderHook(({ id }) => useTicks(id), { initialProps: { id: ID } })
    await waitFor(() => expect(result.current.ticks).toEqual(['a']))

    rerender({ id: OTHER })
    expect(result.current.ticks).toEqual([])
    await waitFor(() => expect(result.current.ticks).toEqual(['x']))
    expect(api.getProgress.mock.calls.map(([id]) => id)).toEqual([ID, OTHER])
    act(() => result.current.change({ add: ['y'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
    expect(api.updateProgress.mock.calls[0][0]).toBe(OTHER)
    await settle()
    expect(result.current.ticks).toEqual(['x', 'y'])
  })

  it('drops an answer that arrives for the design before', async () => {
    const slow = held()
    api.getProgress.mockImplementation((id) => (id === ID ? slow.answer : Promise.resolve(['x'])))
    const { result, rerender } = renderHook(({ id }) => useTicks(id), { initialProps: { id: ID } })
    rerender({ id: OTHER })
    await waitFor(() => expect(result.current.ticks).toEqual(['x']))
    await act(async () => slow.give(['a']))
    expect(result.current.ticks).toEqual(['x'])
    expect(result.current.message).toBe('')
  })

  it('drops the answer to a save of the design before, and does not blame the new design for its failure', async () => {
    const save = held()
    api.getProgress.mockImplementation(async (id) => (id === ID ? [] : ['x']))
    api.updateProgress.mockReturnValue(save.answer)
    const { result, rerender } = renderHook(({ id }) => useTicks(id), { initialProps: { id: ID } })
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    await waitFor(() => expect(api.updateProgress).toHaveBeenCalledTimes(1))
    rerender({ id: OTHER })
    await waitFor(() => expect(result.current.ticks).toEqual(['x']))
    await act(async () => save.fail(new Error('offline')))
    expect(result.current.ticks).toEqual(['x'])
    expect(result.current.message).toBe('')
  })
})

describe('closing the tab while a change is on its way', () => {
  // Whether the browser is asked to confirm when the tab is closed or reloaded now.
  const asked = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }

  it('asks the browser to confirm while a change waits, and no longer once it is saved', async () => {
    const save = held()
    api.updateProgress.mockReturnValue(save.answer)
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    expect(asked()).toBe(false)

    act(() => result.current.change({ add: ['a'] }))
    expect(asked()).toBe(true)
    await settle()
    expect(asked()).toBe(true)
    await act(async () => save.give(['a']))
    expect(asked()).toBe(false)
  })

  it('does not ask while only the load is on its way: nothing is lost with it', async () => {
    const load = held()
    api.getProgress.mockReturnValue(load.answer)
    renderHook(() => useTicks(ID))
    await settle()
    expect(asked()).toBe(false)
    await act(async () => load.give([]))
    expect(asked()).toBe(false)
  })

  it('asks until the last of the changes in line is answered', async () => {
    const first = held()
    const second = held()
    api.updateProgress.mockReturnValueOnce(first.answer).mockReturnValueOnce(second.answer)
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    act(() => result.current.change({ add: ['b'] }))
    await act(async () => first.give(['a']))
    expect(asked()).toBe(true)
    await act(async () => second.give(['a', 'b']))
    expect(asked()).toBe(false)
  })

  it('no longer asks once a change could not be saved: the box is back, and nothing waits', async () => {
    const save = held()
    api.updateProgress.mockReturnValue(save.answer)
    const { result } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    expect(asked()).toBe(true)
    await act(async () => save.fail(new Error('offline')))
    expect(result.current.message).toBe(SAVE_FAILED)
    expect(asked()).toBe(false)
  })

  it('listens once, however many changes wait and however often it is drawn again, and stops when the page goes', async () => {
    api.updateProgress.mockReturnValue(held().answer)
    const added = vi.spyOn(window, 'addEventListener')
    const removed = vi.spyOn(window, 'removeEventListener')
    const count = (spy) => spy.mock.calls.filter(([type]) => type === 'beforeunload').length
    try {
      const { result, rerender, unmount } = renderHook(() => useTicks(ID))
      await settle()
      expect(count(added)).toBe(0)
      act(() => result.current.change({ add: ['a'] }))
      act(() => result.current.change({ add: ['b'] }))
      rerender()
      expect(count(added)).toBe(1)
      expect(count(removed)).toBe(0)
      unmount()
      expect(count(removed)).toBe(1)
    } finally {
      added.mockRestore()
      removed.mockRestore()
    }
  })

  it('no longer asks when the page has gone', async () => {
    api.updateProgress.mockReturnValue(held().answer)
    const { result, unmount } = renderHook(() => useTicks(ID))
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    expect(asked()).toBe(true)
    unmount()
    expect(asked()).toBe(false)
  })

  it('no longer asks for the design before when another design is on the page', async () => {
    api.updateProgress.mockReturnValue(held().answer)
    const { result, rerender } = renderHook(({ id }) => useTicks(id), { initialProps: { id: ID } })
    await settle()
    act(() => result.current.change({ add: ['a'] }))
    expect(asked()).toBe(true)
    rerender({ id: OTHER })
    expect(asked()).toBe(false)
    // A change of the design now on the page is asked about.
    await settle()
    act(() => result.current.change({ add: ['x'] }))
    expect(asked()).toBe(true)
  })
})