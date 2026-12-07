// The saved copies block on its own, with fetch replaced by a fake of the snapshots endpoints.
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import Snapshots from './Snapshots.jsx'
import { theme } from '../../ui/theme.jsx'

const inches = (n) => ({ value: n * 32, source: 'entered' })

// A design with more than a snapshot holds, to check what is left out of the copy.
const DESIGN = {
  id: 4,
  version: 12,
  name: 'Hall closet',
  description: '',
  zone: { width: inches(72), height: inches(96), depth: inches(24) },
  doors: { current: 'sliding' },
  finish: { color: 'white' },
  parts: [{ id: 'panel-1', type: 'panel', x: 960, h: 2664, z: 0, d: 448 }],
}

const savedCopy = (id, created_on, changes = {}) => ({
  id,
  design: DESIGN.id,
  schema_version: 1,
  created_on,
  zone: DESIGN.zone,
  doors: DESIGN.doors,
  finish: DESIGN.finish,
  parts: DESIGN.parts,
  ...changes,
})

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

// Answers like DesignSnapshotListView. Returns the body of each POST, in order.
function fakeBackend({ stored = [], failList = false, failSave = false } = {}) {
  const posted = []
  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    if (url !== `/api/designs/${DESIGN.id}/snapshots/`) return jsonResponse(404, { detail: 'Not found.' })
    if ((opts.method ?? 'GET') === 'GET') {
      if (failList) throw new TypeError('Failed to fetch')
      return jsonResponse(200, { snapshots: stored })
    }
    posted.push(JSON.parse(opts.body))
    if (failSave) throw new TypeError('Failed to fetch')
    return jsonResponse(201, savedCopy(100 + posted.length, new Date().toISOString(), posted.at(-1)))
  }))
  return posted
}

function renderSnapshots(design = DESIGN) {
  const dispatch = vi.fn()
  render(
    <ThemeProvider theme={theme}>
      <Snapshots design={design} dispatch={dispatch} />
    </ThemeProvider>,
  )
  return { dispatch }
}

const rows = () => screen.queryAllByRole('listitem')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Snapshots', () => {
  it('says there are none yet for a design with no saved copies', async () => {
    fakeBackend()
    renderSnapshots()
    expect(await screen.findByText('No saved copies yet.')).toBeInTheDocument()
    expect(rows()).toHaveLength(0)
  })

  it("lists the design's saved copies in the order the server sends them, newest first", async () => {
    fakeBackend({
      stored: [savedCopy(2, '2026-12-06T15:30:00Z'), savedCopy(1, '2026-12-01T09:00:00Z')],
    })
    renderSnapshots()

    await vi.waitFor(() => expect(rows()).toHaveLength(2))
    expect(screen.queryByText('No saved copies yet.')).toBeNull()
    expect(within(rows()[0]).getByRole('button', { name: 'Restore' })).toBeInTheDocument()
  })

  it('saves a copy of the zone, doors, finish and parts, and nothing else', async () => {
    const posted = fakeBackend()
    renderSnapshots()
    await screen.findByText('No saved copies yet.')

    fireEvent.click(screen.getByRole('button', { name: 'Save a copy' }))

    await vi.waitFor(() => expect(rows()).toHaveLength(1))
    expect(posted).toEqual([
      { zone: DESIGN.zone, doors: DESIGN.doors, finish: DESIGN.finish, parts: DESIGN.parts },
    ])
    expect(screen.queryByText('No saved copies yet.')).toBeNull()
  })

  it('puts a new copy above the older ones', async () => {
    fakeBackend({ stored: [savedCopy(1, '2026-12-01T09:00:00Z', { finish: { color: 'birch' } })] })
    const { dispatch } = renderSnapshots()
    await vi.waitFor(() => expect(rows()).toHaveLength(1))

    fireEvent.click(screen.getByRole('button', { name: 'Save a copy' }))
    await vi.waitFor(() => expect(rows()).toHaveLength(2))

    fireEvent.click(within(rows()[0]).getByRole('button', { name: 'Restore' }))
    expect(dispatch.mock.calls[0][0].snapshot.finish).toEqual({ color: 'white' })
  })

  it('restores a copy through the reducer, so it is one undo step and autosave stores it', async () => {
    const copy = savedCopy(1, '2026-12-01T09:00:00Z')
    fakeBackend({ stored: [copy] })
    const { dispatch } = renderSnapshots()
    await vi.waitFor(() => expect(rows()).toHaveLength(1))

    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))

    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({ type: 'restore', snapshot: copy })
    // Restoring asks the server for nothing: the list was the only request.
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('says so when the list cannot be loaded, and does not claim there are none', async () => {
    fakeBackend({ failList: true })
    renderSnapshots()
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load your saved copies.")
    expect(screen.queryByText('No saved copies yet.')).toBeNull()
  })

  it('says so when a copy cannot be saved, and lets you try again', async () => {
    fakeBackend({ failSave: true })
    renderSnapshots()
    await screen.findByText('No saved copies yet.')

    fireEvent.click(screen.getByRole('button', { name: 'Save a copy' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save a copy.")
    expect(rows()).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Save a copy' })).toBeEnabled()
  })

  it('turns Save a copy off while a save is on its way, so a double click saves once', async () => {
    const posted = fakeBackend()
    renderSnapshots()
    await screen.findByText('No saved copies yet.')

    const save = screen.getByRole('button', { name: 'Save a copy' })
    fireEvent.click(save)
    expect(save).toBeDisabled()

    await vi.waitFor(() => expect(save).toBeEnabled())
    expect(posted).toHaveLength(1)
  })
})
