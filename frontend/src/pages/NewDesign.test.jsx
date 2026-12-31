// Starting a new design: every "+ New design" button opens /designs/new without creating
// anything, and only that page creates the design and opens it in the Editor. Runs the real
// App, guards and Layout, with fetch replaced by a fake backend that answers like Django.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import App from '../App.jsx'
import { AuthProvider } from '../auth/AuthProvider.jsx'
import { SPACES } from '../spaces.js'
import { theme } from '../ui/theme.jsx'

// A stub Editor that only shows which design it opened, so these tests don't depend on
// the Editor loading the design or autosaving it.
vi.mock('./Editor/EditorLayout.jsx', async () => {
  const { useParams } = await import('react-router')
  return {
    default: function Editor() {
      const { id } = useParams()
      return <h1>Editor for design {id}</h1>
    },
  }
})

const USER = { id: 1, email: 'me@example.com' }

// A saved design, with the DesignSer fields the home page and side menu read.
const SAVED = {
  id: 1,
  name: 'Hall closet',
  description: '',
  space: 'closet',
  step: 'design',
  card_image: '',
  updated_on: '2026-11-18T10:00:00Z',
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// Mirrors backend/accounts/views.py (me) and backend/designs/views.py (list and create).
// designs: what the list returns. createFails: the create answers with Django's HTML 500 page.
// listReady: a promise the list waits for, to keep it loading like on a slow connection.
// Returns the body of every create request, in order.
function fakeBackend({ loggedIn = true, designs = [], createFails = false, listReady } = {}) {
  const creates = []

  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    const method = opts.method ?? 'GET'

    if (url === '/api/auth/me/') {
      return jsonResponse(200, { user: loggedIn ? USER : null, signup_enabled: false })
    }
    if (url === '/api/designs/' && method === 'GET') {
      await listReady
      return jsonResponse(200, { designs })
    }
    if (url === '/api/designs/' && method === 'POST') {
      const body = JSON.parse(opts.body)
      creates.push(body)
      if (createFails) {
        return new Response('<h1>Server Error (500)</h1>', { status: 500 })
      }
      return jsonResponse(200, { ...SAVED, ...body, id: 42 })
    }
    return jsonResponse(404, { detail: 'Not found.' })
  }))

  return creates
}

// Renders the current path so tests can assert where the user was sent.
function PathProbe() {
  return <output data-testid="path">{useLocation().pathname}</output>
}

const currentPath = () => screen.getByTestId('path').textContent

// Stands in for the browser's Back button.
function BackButton() {
  const navigate = useNavigate()
  return <button type="button" onClick={() => navigate(-1)}>Browser back</button>
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider theme={theme}>
        <AuthProvider>
          <App />
          <PathProbe />
          <BackButton />
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

// These follow NewDesign.jsx's heading, create button and cards: update them when those change.
const newDesignPage = () => screen.findByRole('heading', { name: 'Start a new design' })
const createButton = () => screen.findByRole('button', { name: /continue/i })
const spaceCard = (space) => screen.getByRole('heading', { name: space.label }).closest('button')

const sideMenu = () => within(screen.getByRole('navigation'))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('"+ New design" buttons', () => {
  it('open /designs/new from the welcome page without creating a design', async () => {
    const creates = fakeBackend()
    renderAt('/')

    fireEvent.click(await screen.findByRole('button', { name: /start your first design/i }))

    expect(await newDesignPage()).toBeInTheDocument()
    expect(currentPath()).toBe('/designs/new')
    expect(creates).toEqual([])
  })

  it('open /designs/new from the home page without creating a design', async () => {
    const creates = fakeBackend({ designs: [SAVED] })
    renderAt('/')

    await screen.findByRole('heading', { name: /welcome back/i })
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: /new design/i }))

    expect(await newDesignPage()).toBeInTheDocument()
    expect(currentPath()).toBe('/designs/new')
    expect(creates).toEqual([])
  })

  it('open /designs/new from the side menu in the editor without creating a design', async () => {
    const creates = fakeBackend({ designs: [SAVED] })
    renderAt('/designs/1')

    await screen.findByRole('heading', { name: 'Editor for design 1' })
    fireEvent.click(sideMenu().getByRole('button', { name: /new design/i }))

    expect(await newDesignPage()).toBeInTheDocument()
    expect(currentPath()).toBe('/designs/new')
    expect(creates).toEqual([])
  })

  it('open /designs/new from the 404 page', async () => {
    fakeBackend()
    renderAt('/no-such-page')

    fireEvent.click(await screen.findByRole('button', { name: /start new design/i }))

    expect(await newDesignPage()).toBeInTheDocument()
    expect(currentPath()).toBe('/designs/new')
  })
})

describe('new design page', () => {
  it('shows a card for every kind of space in SPACES and marks the one picked', async () => {
    fakeBackend()
    renderAt('/designs/new')
    await newDesignPage()

    for (const space of Object.values(SPACES)) {
      expect(within(spaceCard(space)).getByText(space.desc)).toBeInTheDocument()
    }

    expect(spaceCard(SPACES.closet)).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(spaceCard(SPACES.closet))
    expect(spaceCard(SPACES.closet)).toHaveAttribute('aria-pressed', 'true')
  })

  it('a space with no layouts yet says "Coming soon" and cannot be picked', async () => {
    fakeBackend()
    renderAt('/designs/new')
    await newDesignPage()

    for (const space of Object.values(SPACES)) {
      const card = spaceCard(space)
      if (space.layouts) {
        expect(card).toBeEnabled()
        expect(within(card).queryByText('Coming soon')).not.toBeInTheDocument()
      } else {
        expect(card).toBeDisabled()
        expect(within(card).getByText('Coming soon')).toBeInTheDocument()
      }
    }

    fireEvent.click(spaceCard(SPACES.garage))
    expect(spaceCard(SPACES.garage)).toHaveAttribute('aria-pressed', 'false')
  })

  // With no card picked, the next test checks that no space is sent, so the backend's
  // default (closet) applies.
  it('creates the design as the kind of space picked', async () => {
    const creates = fakeBackend()
    renderAt('/designs/new')
    await newDesignPage()

    fireEvent.click(spaceCard(SPACES.closet))
    fireEvent.click(await createButton())

    expect(await screen.findByRole('heading', { name: 'Editor for design 42' })).toBeInTheDocument()
    expect(creates).toEqual([{ name: 'Untitled Design', space: 'closet' }])
  })

  it('sends the sizes typed under "Enter measurements" as entered sizes in 1/32 inch', async () => {
    const creates = fakeBackend()
    renderAt('/designs/new')
    await newDesignPage()

    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '72 1/2' } })
    fireEvent.change(screen.getByLabelText('Height'), { target: { value: '96' } })
    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '24' } })
    fireEvent.click(await createButton())

    expect(await screen.findByRole('heading', { name: 'Editor for design 42' })).toBeInTheDocument()
    expect(creates).toEqual([{
      name: 'Untitled Design',
      zone: {
        width: { value: 2320, source: 'entered' },
        height: { value: 3072, source: 'entered' },
        depth: { value: 768, source: 'entered' },
      },
    }])
  })

  it('leaves out a size that was not typed or is not a length', async () => {
    const creates = fakeBackend()
    renderAt('/designs/new')
    await newDesignPage()

    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '60' } })
    fireEvent.change(screen.getByLabelText('Height'), { target: { value: '8 ft' } })
    fireEvent.click(await createButton())

    expect(await screen.findByRole('heading', { name: 'Editor for design 42' })).toBeInTheDocument()
    expect(creates).toEqual([{ name: 'Untitled Design', zone: { width: { value: 1920, source: 'entered' } } }])
  })

  it('"Try a sample" creates a closet with the sample sizes as estimates and opens it', async () => {
    const creates = fakeBackend()
    renderAt('/designs/new')
    await newDesignPage()

    // A size typed in the other box is not part of the sample.
    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '60' } })
    fireEvent.click(screen.getByRole('button', { name: /try a sample/i }))

    expect(await screen.findByRole('heading', { name: 'Editor for design 42' })).toBeInTheDocument()
    expect(creates).toEqual([{
      name: 'Sample closet',
      space: 'closet',
      zone: {
        width: { value: 2304, source: 'estimated' },
        height: { value: 3072, source: 'estimated' },
        depth: { value: 768, source: 'estimated' },
      },
    }])
  })

  it('creates an "Untitled Design", adds it to the top of the side menu, and opens it in the editor', async () => {
    const creates = fakeBackend({ designs: [SAVED] })
    renderAt('/designs/new')

    expect(await newDesignPage()).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /editor for design/i })).not.toBeInTheDocument()
    // Let the list load first; the next test covers a create that finishes before it.
    await screen.findByRole('link', { name: 'Hall closet' })

    fireEvent.click(await createButton())

    expect(await screen.findByRole('heading', { name: 'Editor for design 42' })).toBeInTheDocument()
    expect(currentPath()).toBe('/designs/42')
    expect(creates).toEqual([{ name: 'Untitled Design' }])
    expect(sideMenu().getAllByRole('link').map((link) => link.textContent))
      .toEqual(['Untitled Design', 'Hall closet'])
  })

  it('keeps a design created while the side menu is still loading', async () => {
    // The server answered the list before the create, so the list doesn't include it.
    let sendList
    fakeBackend({ designs: [SAVED], listReady: new Promise((resolve) => { sendList = resolve }) })
    renderAt('/designs/new')

    fireEvent.click(await createButton())
    expect(await screen.findByRole('heading', { name: 'Editor for design 42' })).toBeInTheDocument()

    sendList()

    await sideMenu().findByRole('link', { name: 'Hall closet' })
    expect(sideMenu().getAllByRole('link').map((link) => link.textContent))
      .toEqual(['Untitled Design', 'Hall closet'])
  })

  it('leaves /designs/new out of the history, so Back from the editor skips it', async () => {
    fakeBackend()
    renderAt('/')

    fireEvent.click(await screen.findByRole('button', { name: /start your first design/i }))
    fireEvent.click(await createButton())
    await screen.findByRole('heading', { name: 'Editor for design 42' })

    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }))

    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })

  it('shows an error and stays on /designs/new when the create fails', async () => {
    const creates = fakeBackend({ createFails: true })
    renderAt('/designs/new')

    fireEvent.click(await createButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't create a design/i)
    expect(currentPath()).toBe('/designs/new')
    expect(creates).toHaveLength(1)
  })

  it('sends a logged-out user to /login', async () => {
    fakeBackend({ loggedIn: false })
    renderAt('/designs/new')

    expect(await screen.findByRole('heading', { name: /log in/i })).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })
})
