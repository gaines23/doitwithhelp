// Marking the back wall in the real editor page: the marks go to the server, and the
// design in the editor then carries them. fetch answers like Django for one stored design.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import App from '../../App.jsx'
import { AuthProvider } from '../../auth/AuthProvider.jsx'
import { theme } from '../../ui/theme.jsx'

// The 3D canvas needs WebGL, which jsdom doesn't have.
vi.mock('../../scene/Scene.jsx', () => ({ default: () => <p>The 3D scene</p> }))

const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, corners: null, created_on: '2026-12-30T10:00:00Z' }
// Where the marks start on that photo when it has none.
const START = [[512, 384], [1536, 384], [1536, 1152], [512, 1152]]
const WALL = [[400, 200], [1600, 260], [1580, 1300], [420, 1400]]

const inches = (n) => ({ value: n * 32, source: 'entered' })
const DESIGN = {
  id: 7,
  version: 1,
  name: 'Hall closet',
  description: '',
  space: 'closet',
  step: 'design',
  card_image: '',
  zone: { width: inches(72), height: inches(96), depth: inches(24) },
  parts: [],
  photo: PHOTO,
  updated_on: '2026-12-30T10:00:00Z',
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

// saveCorners answers the PUT that stores the marks. It is given what was sent.
function fakeBackend(design, saveCorners) {
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const method = options.method ?? 'GET'
    if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false })
    if (url === '/api/designs/') return json(200, { designs: [design] })
    if (url === `/api/designs/${design.id}/` && method === 'GET') return json(200, design)
    if (url === `/api/designs/${design.id}/snapshots/`) return json(200, { snapshots: [] })
    if (url === `/api/designs/${design.id}/photo/corners/` && method === 'PUT') return saveCorners(JSON.parse(options.body))
    // Autosave. Django takes the design, and answers with it at the next version.
    if (url === `/api/designs/${design.id}/${design.version}/` && method === 'PUT') {
      return json(200, { ...JSON.parse(options.body), version: design.version + 1 })
    }
    return json(404, { detail: 'Not found.' })
  }))
}

async function openEditor(design, saveCorners) {
  fakeBackend(design, saveCorners)
  render(
    <MemoryRouter initialEntries={[`/designs/${design.id}`]}>
      <ThemeProvider theme={theme}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
  await screen.findByText('The 3D scene')
}

const press = (name) => fireEvent.click(screen.getByRole('button', { name }))
const button = (name) => screen.queryByRole('button', { name })
const outline = () => document.querySelector('polygon')
const markedAt = (corners) => corners.map(([x, y]) => `${x},${y}`).join(' ')
// The requests fetch was given for one address: [url, options] each.
const sentTo = (address) => fetch.mock.calls.filter(([url]) => url === address)

beforeEach(() => {
  // jsdom has no pointer capture. In a browser it keeps a drag going outside the mark.
  Element.prototype.setPointerCapture = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  delete Element.prototype.setPointerCapture
})

describe('marking the back wall in the editor', () => {
  it('sends the marks to the server and keeps what it answers on the design', async () => {
    await openEditor(DESIGN, ({ corners }) => json(200, { ...PHOTO, corners }))
    press('Photo')
    press('Mark the back wall')
    fireEvent.keyDown(button('Top left corner'), { key: 'ArrowRight' })
    const moved = [[522, 384], START[1], START[2], START[3]]

    press('Save marks')

    // The design now has marks, so the button offers to change them.
    expect(await screen.findByRole('button', { name: 'Change the back wall marks' })).toBeInTheDocument()
    const [[, sent]] = sentTo('/api/designs/7/photo/corners/')
    expect(sent.method).toBe('PUT')
    expect(JSON.parse(sent.body)).toEqual({ corners: moved })

    // And marking again starts from them.
    press('Change the back wall marks')
    expect(outline()).toHaveAttribute('points', markedAt(moved))
  })

  it('starts from the marks the design came with, and can remove them', async () => {
    await openEditor({ ...DESIGN, photo: { ...PHOTO, corners: WALL } }, ({ corners }) => json(200, { ...PHOTO, corners }))
    press('Photo')
    press('Change the back wall marks')
    expect(outline()).toHaveAttribute('points', markedAt(WALL))

    press('Remove marks')

    expect(await screen.findByRole('button', { name: 'Mark the back wall' })).toBeInTheDocument()
    expect(JSON.parse(sentTo('/api/designs/7/photo/corners/')[0][1].body)).toEqual({ corners: null })
  })

  it('shows what the server said when it refuses, and leaves the design without marks', async () => {
    const refused = "Those corners don't make the shape of a wall. Put one on each corner of the back wall."
    await openEditor(DESIGN, () => json(400, { corners: refused }))
    press('Photo')
    press('Mark the back wall')

    press('Save marks')

    expect(await screen.findByRole('alert')).toHaveTextContent(refused)
    press('Cancel')
    expect(button('Mark the back wall')).toBeInTheDocument()
    expect(button('Change the back wall marks')).not.toBeInTheDocument()
  })

  // Autosave sends the design whenever it changes, and the photo is part of it. The server
  // ignores the photo in a design save, so this save changes nothing there.
  it('is followed by one design save, which the server takes', async () => {
    await openEditor(DESIGN, ({ corners }) => json(200, { ...PHOTO, corners }))
    press('Photo')
    press('Mark the back wall')
    press('Save marks')
    await screen.findByRole('button', { name: 'Change the back wall marks' })

    await waitFor(() => expect(sentTo('/api/designs/7/1/')).toHaveLength(1), { timeout: 3000 })

    const [[, saved]] = sentTo('/api/designs/7/1/')
    expect(JSON.parse(saved.body).photo.corners).toEqual(START)
    expect(await screen.findByText('Saved')).toBeInTheDocument()
  })
})