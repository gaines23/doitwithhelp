// Opening another design from the side menu while the editor is open. Only :id changes, so
// App keys the Editor by it (KeyedEditor in App.jsx) and each design starts fresh. Also
// opening a design again before the save made on leaving it has reached the server. Runs
// the real App, Layout, side menu, Editor and autosave, with fetch replaced by a fake
// backend that answers like Django.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import App from '../../App.jsx'
import { AuthProvider } from '../../auth/AuthProvider.jsx'
import { theme } from '../../ui/theme.jsx'

// The 3D canvas needs WebGL, which jsdom doesn't have.
vi.mock('../../scene/Scene.jsx', () => ({ default: () => null }))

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
    card_image: '',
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

// Mirrors backend/accounts/views.py (me) and backend/designs/views.py: list, read, the
// snapshots list and save, and the PUT, which stores the design with version + 1 and answers
// with it, or answers 409 when the version sent isn't the stored one. saveReady: a promise each PUT waits for before the
// server stores it, like a save still on its way; reads answer at once with what's stored.
// failSaves: every PUT fails the way fetch does when the connection is down.
// Logout ends the session (204), and a PUT after that gets a 403, like Django's.
// Returns every save as { id, version, name }, in order.
function fakeBackend({ saveReady, failSaves } = {}) {
  const saves = []
  const stored = new Map([HALL, BEDROOM].map((design) => [design.id, design]))
  const snapshots = []   // newest first, as the server lists them
  let loggedIn = true

  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    const method = opts.method ?? 'GET'

    if (url === '/api/auth/me/') {
      return jsonResponse(200, { user: loggedIn ? USER : null, signup_enabled: false })
    }
    if (url === '/api/auth/logout/' && method === 'POST') {
      loggedIn = false
      return new Response(null, { status: 204 })
    }
    if (url === '/api/designs/' && method === 'GET') {
      return jsonResponse(200, { designs: [HALL, BEDROOM, DELETED] })
    }
    const read = url.match(/^\/api\/designs\/(\d+)\/$/)
    if (read && method === 'GET' && stored.has(Number(read[1]))) {
      return jsonResponse(200, stored.get(Number(read[1])))
    }
    const copies = url.match(/^\/api\/designs\/(\d+)\/snapshots\/$/)
    if (copies && stored.has(Number(copies[1]))) {
      const design = Number(copies[1])
      if (method === 'GET') {
        return jsonResponse(200, { snapshots: snapshots.filter((snapshot) => snapshot.design === design) })
      }
      if (method === 'POST') {
        const copy = { ...JSON.parse(opts.body), id: snapshots.length + 1, design, created_on: '2026-12-07T10:00:00Z' }
        snapshots.unshift(copy)
        return jsonResponse(201, copy)
      }
    }
    const put = url.match(/^\/api\/designs\/(\d+)\/(\d+)\/$/)
    if (put && method === 'PUT') {
      const [id, version] = [Number(put[1]), Number(put[2])]
      const body = JSON.parse(opts.body)
      saves.push({ id, version, name: body.name })
      if (failSaves) throw new TypeError('Failed to fetch')
      await saveReady
      if (!loggedIn) {
        return jsonResponse(403, { detail: 'Authentication credentials were not provided.' })
      }
      if (stored.get(id)?.version !== version) {
        return jsonResponse(409, { detail: 'Updated in other tab' })
      }
      const saved = { ...body, version: version + 1 }
      stored.set(id, saved)
      return jsonResponse(200, saved)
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
const saveStatus = () => within(screen.getByRole('region', { name: 'Editor panel' })).getByRole('status')

const sideMenu = () => within(screen.getByRole('navigation'))
const openFromSideMenu = async (name) => fireEvent.click(await sideMenu().findByRole('link', { name }))

// Every request the app sent, in order, as "METHOD /path/".
const requests = () => fetch.mock.calls.map(([url, opts = {}]) => `${opts.method ?? 'GET'} ${url}`)

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('saved copies', () => {
  // The width in the newest PUT of design 1, in inches.
  const savedWidth = () => {
    const puts = fetch.mock.calls.filter(([url, opts = {}]) => opts.method === 'PUT' && url.startsWith('/api/designs/1/'))
    return puts.length ? JSON.parse(puts.at(-1)[1].body).zone.width.value / 32 : null
  }

  it('restores a saved copy, autosaves the restored design, and undo brings the change back', async () => {
    fakeBackend()
    renderAt('/designs/1')
    const width = await screen.findByLabelText('Width')

    fireEvent.click(await screen.findByRole('button', { name: 'Save a copy' }))
    const restore = await screen.findByRole('button', { name: 'Restore' })
    // Saving a copy is not a save of the design.
    expect(requests().filter((request) => request.startsWith('PUT'))).toEqual([])

    fireEvent.change(width, { target: { value: '80' } })
    fireEvent.blur(width)
    await waitFor(() => expect(savedWidth()).toBe(80), { timeout: 3000 })

    fireEvent.click(restore)
    expect(width).toHaveValue('72')
    await waitFor(() => expect(savedWidth()).toBe(72), { timeout: 3000 })

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(width).toHaveValue('80')
  })

  it("shows each design's own copies", async () => {
    fakeBackend()
    renderAt('/designs/1')
    fireEvent.click(await screen.findByRole('button', { name: 'Save a copy' }))
    await screen.findByRole('button', { name: 'Restore' })

    await openFromSideMenu('Bedroom closet')
    await waitFor(() => expect(nameField()).toHaveValue('Bedroom closet'))
    expect(await screen.findByText('No saved copies yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull()
  })
})

describe('opening another design from the side menu', () => {
  it("shows that design's size, not the last one's", async () => {
    fakeBackend()
    renderAt('/designs/1')
    expect(await screen.findByLabelText('Width')).toHaveValue('72')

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
    expect(screen.queryByText(/may not have saved/i)).not.toBeInTheDocument()
  })

  it('opens a design after another one failed to load', async () => {
    fakeBackend()
    renderAt('/designs/3')
    // Deleted, so the server answers 404 and the page says it can't find it.
    expect(await screen.findByRole('heading', { name: /can't find that page/i })).toBeInTheDocument()

    await openFromSideMenu('Bedroom closet')

    expect(await screen.findByLabelText('Name')).toHaveValue('Bedroom closet')
    expect(screen.queryByRole('heading', { name: /can't find that page/i })).not.toBeInTheDocument()
  })

  it("says it couldn't load when the server fails, not that the design is missing", async () => {
    fakeBackend()
    const backend = fetch
    vi.stubGlobal('fetch', vi.fn((url, opts) => (url === '/api/designs/1/'
      ? Promise.resolve(jsonResponse(500, { detail: 'Server error' }))
      : backend(url, opts))))
    renderAt('/designs/1')

    expect(await screen.findByText(/couldn't load/i)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /can't find that page/i })).not.toBeInTheDocument()
  })
})

// On phones Layout hides its own copy of the side menu with CSS (jsdom applies none) and shows
// a Menu button that opens a second copy in a drawer. While the drawer is open, the rest of the
// page is hidden from screen readers, so role queries find only the drawer's copy.
describe('the side menu on phones', () => {
  const menus = () => screen.getAllByRole('navigation', { hidden: true })

  it('opens in a drawer and closes when a design is opened from it', async () => {
    fakeBackend()
    renderAt('/designs/1')
    expect(await screen.findByLabelText('Name')).toHaveValue('Hall closet')

    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(await screen.findByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
    expect(menus()).toHaveLength(2)
    await openFromSideMenu('Bedroom closet')

    await waitFor(() => expect(nameField()).toHaveValue('Bedroom closet'))
    await waitFor(() => expect(menus()).toHaveLength(1))
  })

  it('closes when the page that is already open is tapped in it', async () => {
    fakeBackend()
    renderAt('/designs/1')
    expect(await screen.findByLabelText('Name')).toHaveValue('Hall closet')

    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    await screen.findByRole('dialog', { name: 'Menu' })
    await openFromSideMenu('Hall closet')

    await waitFor(() => expect(menus()).toHaveLength(1))
    expect(nameField()).toHaveValue('Hall closet')
  })
})

// Renames the hall closet and opens the bedroom closet, which saves the rename at once. Then
// opens the hall closet again before the server has stored the rename, and lets it store it.
// Returns the saves list from fakeBackend.
async function reopenWhileSaving() {
  let finishSave
  const saves = fakeBackend({ saveReady: new Promise((resolve) => { finishSave = resolve }) })
  renderAt('/designs/1')

  try {
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Hall closet, renamed' } })
    await openFromSideMenu('Bedroom closet')
    await waitFor(() => expect(nameField()).toHaveValue('Bedroom closet'))
    await openFromSideMenu('Hall closet')
  } finally {
    // Also when a step above fails, so the held save can't keep design 1 waiting in the next test.
    finishSave()
  }

  return saves
}

describe('opening a design again before its last save has reached the server', () => {
  it('shows the saved edit, not the version from before it', async () => {
    await reopenWhileSaving()

    await waitFor(() => expect(nameField()).toHaveValue('Hall closet, renamed'))
  })

  it('keeps saving after it, instead of stopping with "changed in another tab"', async () => {
    const saves = await reopenWhileSaving()

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Hall closet, renamed again' } })

    // Autosave waits 1s after an edit.
    await waitFor(() => expect(saveStatus()).toHaveTextContent('Saved'), { timeout: 3000 })
    expect(saves).toEqual([
      { id: 1, version: 3, name: 'Hall closet, renamed' },
      { id: 1, version: 4, name: 'Hall closet, renamed again' },
    ])
  })
})

// The message Layout shows when a save fails after its editor closed. Follows EditorLayout.jsx.
const lostMessage = (name) => `Your last change to ${name} may not have saved. Open it to check.`

describe('leaving the editor with a change the server never gets', () => {
  it('says so on the next page, by the name in the side menu, until you close the message', async () => {
    const saves = fakeBackend({ failSaves: true })
    renderAt('/designs/1')

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Hall closet, renamed' } })
    await openFromSideMenu('Bedroom closet')

    const message = await screen.findByText(lostMessage('Hall closet'))
    // The last try was the rename. A slow run can add an earlier one, from the 1s autosave.
    expect(saves.at(-1)).toEqual({ id: 1, version: 3, name: 'Hall closet, renamed' })
    await waitFor(() => expect(nameField()).toHaveValue('Bedroom closet'))

    fireEvent.click(within(message.closest('[role="alert"]')).getByRole('button', { name: 'Close' }))

    expect(screen.queryByText(/may not have saved/i)).not.toBeInTheDocument()
  })

  it('keeps a message for each lost change, not just the last one', async () => {
    fakeBackend({ failSaves: true })
    renderAt('/designs/1')

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Hall closet, renamed' } })
    await openFromSideMenu('Bedroom closet')
    await screen.findByText(lostMessage('Hall closet'))
    await waitFor(() => expect(nameField()).toHaveValue('Bedroom closet'))

    fireEvent.change(nameField(), { target: { value: 'Bedroom closet, renamed' } })
    await openFromSideMenu('Hall closet')

    expect(await screen.findByText(lostMessage('Bedroom closet'))).toBeInTheDocument()
    expect(screen.getByText(lostMessage('Hall closet'))).toBeInTheDocument()
  })
})

describe('logging out right after an edit', () => {
  it('saves the edit before the session ends, and shows it is working meanwhile', async () => {
    let finishSave
    const saves = fakeBackend({ saveReady: new Promise((resolve) => { finishSave = resolve }) })
    renderAt('/designs/1')

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Hall closet, renamed' } })
    // Within autosave's 1s wait, so the edit is still waiting when Logout is clicked.
    fireEvent.click(sideMenu().getByRole('button', { name: 'Logout' }))

    expect(await sideMenu().findByRole('button', { name: 'Logging out…' })).toBeDisabled()
    finishSave()

    expect(await screen.findByRole('heading', { name: /log in/i })).toBeInTheDocument()
    expect(saves).toEqual([{ id: 1, version: 3, name: 'Hall closet, renamed' }])
    const sent = requests()
    expect(sent.indexOf('PUT /api/designs/1/3/')).toBeLessThan(sent.indexOf('POST /api/auth/logout/'))
  })

  it("asks first when that save fails: Cancel stays, OK logs out", async () => {
    fakeBackend({ failSaves: true })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderAt('/designs/1')

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Hall closet, renamed' } })
    fireEvent.click(sideMenu().getByRole('button', { name: 'Logout' }))

    await waitFor(() => expect(confirm).toHaveBeenCalledWith("Your last change didn't save. Log out anyway?"))
    expect(await sideMenu().findByRole('button', { name: 'Logout' })).toBeEnabled()
    expect(nameField()).toHaveValue('Hall closet, renamed')
    expect(requests()).not.toContain('POST /api/auth/logout/')

    confirm.mockReturnValue(true)
    fireEvent.click(sideMenu().getByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: /log in/i })).toBeInTheDocument()
  })

})
