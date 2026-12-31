// The 3D / Photo switch over the design view. First the component by itself, with a
// stand-in for the 3D scene. Then the real editor page, to show the design's photo reaches it.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { useState } from 'react'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import App from '../../App.jsx'
import { AuthProvider } from '../../auth/AuthProvider.jsx'
import { theme } from '../../ui/theme.jsx'
import PhotoView from './PhotoView'

// The 3D canvas needs WebGL, which jsdom doesn't have.
vi.mock('../../scene/Scene.jsx', () => ({ default: () => <p>The 3D scene</p> }))

const PHOTO = { url: '/api/designs/7/photo/?v=3', px_width: 2048, px_height: 1536, created_on: '2026-12-30T10:00:00Z' }

// Stands in for the 3D scene. It keeps a count, which is lost if the scene is ever rebuilt.
function FakeScene() {
  const [turns, setTurns] = useState(0)
  return <button onClick={() => setTurns(turns + 1)}>Turned {turns} times</button>
}

function renderView(photo) {
  return render(
    <ThemeProvider theme={theme}>
      <PhotoView photo={photo}>
        <FakeScene />
      </PhotoView>
    </ThemeProvider>,
  )
}

const photoImage = () => screen.queryByRole('img', { name: 'The photo this design was started from' })
const press = (name) => fireEvent.click(screen.getByRole('button', { name }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('PhotoView', () => {
  it('shows only the design view when the design has no photo', () => {
    renderView(null)

    expect(screen.getByRole('button', { name: 'Turned 0 times' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'View' })).not.toBeInTheDocument()
    expect(photoImage()).not.toBeInTheDocument()
  })

  it('starts on the 3D design, with a switch to the photo', () => {
    renderView(PHOTO)

    expect(screen.getByRole('group', { name: 'View' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '3D design' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Photo' })).toHaveAttribute('aria-pressed', 'false')
    expect(photoImage()).not.toBeInTheDocument()
  })

  it('shows the photo over the scene, and closes the scene to the keyboard while it is covered', () => {
    renderView(PHOTO)
    const scene = screen.getByRole('button', { name: 'Turned 0 times' })

    press('Photo')

    expect(photoImage()).toHaveAttribute('src', PHOTO.url)
    expect(scene.closest('[inert]')).not.toBeNull()

    press('3D design')

    expect(photoImage()).not.toBeInTheDocument()
    expect(scene.closest('[inert]')).toBeNull()
  })

  it('keeps the scene as it was while the photo is looked at', () => {
    renderView(PHOTO)
    press('Turned 0 times')
    press('Turned 1 times')

    press('Photo')
    press('3D design')

    expect(screen.getByRole('button', { name: 'Turned 2 times' })).toBeInTheDocument()
  })

  it('says so when the photo does not load', () => {
    renderView(PHOTO)
    press('Photo')

    fireEvent.error(photoImage())

    expect(screen.getByRole('alert')).toHaveTextContent("The photo couldn't be loaded.")
    expect(photoImage()).not.toBeInTheDocument()
  })
})

// The editor page, with fetch answering like Django for one stored design.
function fakeBackend(design) {
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false })
    if (url === '/api/designs/') return json(200, { designs: [design] })
    if (url === `/api/designs/${design.id}/`) return json(200, design)
    if (url === `/api/designs/${design.id}/snapshots/`) return json(200, { snapshots: [] })
    return json(404, { detail: 'Not found.' })
  }))
}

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
  photo: null,
  updated_on: '2026-12-30T10:00:00Z',
}

async function openEditor(design) {
  fakeBackend(design)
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

describe('the photo in the editor', () => {
  it("offers the design's photo beside its 3D view", async () => {
    await openEditor({ ...DESIGN, photo: PHOTO })

    press('Photo')

    expect(photoImage()).toHaveAttribute('src', PHOTO.url)
    expect(screen.getByText('The 3D scene')).toBeInTheDocument()
  })

  it('offers no switch for a design with no photo', async () => {
    await openEditor(DESIGN)

    expect(screen.queryByRole('group', { name: 'View' })).not.toBeInTheDocument()
  })
})