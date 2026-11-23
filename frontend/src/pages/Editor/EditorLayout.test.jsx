// Opening another design from the side menu while the editor is open. Only :id changes, so
// App keys the Editor by it (KeyedEditor in App.jsx) and each design starts fresh. Runs the
// real App, Layout, side menu, Editor and autosave, with fetch replaced by a fake backend
// that answers like Django.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import App from '../../App.jsx'
import { AuthProvider } from '../../auth/AuthProvider.jsx'
import { theme } from '../../ui/theme.jsx'

const USER = { id: 1, email: 'me@example.com' }

// A saved design with the DesignSer fields the side menu and the Editor read.
// Sizes are given in inches and stored in 1/32 inch, like the real zone.
function savedDesign(id, version, name, [width, height, depth]) {
  const inches = (n) => ({ value: n * 32, source: 'entered' })
  return {
    id,
    version,
    name,
    description: '',
    space: 'closet',
    step: 'design',
    snapshot: '',
    zone: { width: inches(width), height: inches(height), depth: inches(depth) },
    parts: [],
    updated_on: '2026-11-18T10:00:00Z',
  }
}

const HALL = savedDesign(1, 3, 'Hall closet', [72, 96, 24])
const BEDROOM = savedDesign(2, 9, 'Bedroom closet', [50, 84, 20])
// Still in the side menu, but deleted in another tab, so opening it fails.
const DELETED = savedDesign(3, 1, 'Old closet', [40, 80, 20])

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// Mirrors backend/accounts/views.py (me) and backend/designs/views.py (list, read, and the
// PUT, which answers with the saved design and version + 1).
// Returns every save as { id, version, name }, in order.
function fakeBackend() {
  const saves = []

  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    const method = opts.method ?? 'GET'

    if (url === '/api/auth/me/') {
      return jsonResponse(200, { user: USER, signup_enabled: false })
    }
    if (url === '/api/designs/' && method === 'GET') {
      return jsonResponse(200, { designs: [HALL, BEDROOM, DELETED] })
    }
    const read = [HALL, BEDROOM].find((design) => url === `/api/designs/${design.id}/`)
    if (read && method === 'GET') {
      return jsonResponse(200, read)
    }
    const put = url.match(/^\/api\/designs\/(\d+)\/(\d+)\/$/)
    if (put && method === 'PUT') {
      const body = JSON.parse(opts.body)
      saves.push({ id: Number(put[1]), version: Number(put[2]), name: body.name })
      return jsonResponse(200, { ...body, version: Number(put[2]) + 1 })
    }
    return jsonResponse(404, { detail: 'Not found.' })
  }))

  return saves
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider theme={theme}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

// These follow the field labels in Editor.jsx: update them when those change.
const nameField = () => screen.getByLabelText('Name')
const sizeFields = () => ['Width', 'Height', 'Depth'].map((label) => screen.getByLabelText(label))

const sideMenu = () => within(screen.getByRole('navigation'))
const openFromSideMenu = async (name) => fireEvent.click(await sideMenu().findByRole('link', { name }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('opening another design from the side menu', () => {
  it("shows that design's size, not the last one's", async () => {
    fakeBackend()
    renderAt('/designs/1')
    expect(await screen.findByLabelText('Width')).toHaveValue(72)

    await openFromSideMenu('Bedroom closet')

    await waitFor(() => expect(nameField()).toHaveValue('Bedroom closet'))
    expect(sizeFields().map((field) => field.value)).toEqual(['50', '84', '20'])
  })

  it('saves an edit made less than a second before switching', async () => {
    const saves = fakeBackend()
    renderAt('/designs/1')

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Hall closet, renamed' } })
    // Autosave waits 1s after an edit; switching before then must not drop it.
    await openFromSideMenu('Bedroom closet')

    await waitFor(() => expect(saves).toEqual([{ id: 1, version: 3, name: 'Hall closet, renamed' }]))
    expect(await sideMenu().findByRole('link', { name: 'Hall closet, renamed' })).toBeInTheDocument()
  })

  it('opens a design after another one failed to load', async () => {
    fakeBackend()
    renderAt('/designs/3')
    expect(await screen.findByText(/couldn't load/i)).toBeInTheDocument()

    await openFromSideMenu('Bedroom closet')

    expect(await screen.findByLabelText('Name')).toHaveValue('Bedroom closet')
    expect(screen.queryByText(/couldn't load/i)).not.toBeInTheDocument()
  })
})
