// Routing and auth guards, end to end in the browser layer: the real App, AuthProvider,
// guards and Login, with fetch replaced by a fake backend that answers like Django.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import App from './App.jsx'
import { AuthProvider } from './auth/AuthProvider.jsx'
import { theme } from './ui/theme.jsx'

const USER = { id: 1, email: 'me@example.com' }
const PASSWORD = 'right-password'

function jsonResponse(status, body) {
  // DRF sends no body and no Content-Type on a 204.
  if (body === undefined) return new Response(null, { status })
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// Mirrors backend/accounts/views.py: me, login and logout under /api/auth/.
// logoutStatus forces a logout failure: 403 (session already expired) or 500 (server error).
function fakeBackend({ loggedIn, logoutStatus }) {
  let session = loggedIn
  const calls = []

  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    calls.push(`${opts.method ?? 'GET'} ${url}`)

    if (url === '/api/auth/me/') {
      return jsonResponse(200, { user: session ? USER : null, signup_enabled: false })
    }
    if (url === '/api/auth/login/') {
      const { password } = JSON.parse(opts.body)
      if (password !== PASSWORD) {
        return jsonResponse(400, { detail: 'Email or password is incorrect.' })
      }
      session = true
      return jsonResponse(200, { user: USER })
    }
    if (url === '/api/auth/logout/') {
      if (logoutStatus === 403) {
        session = false
        return jsonResponse(403, { detail: 'Authentication credentials were not provided.' })
      }
      if (logoutStatus === 500) {
        // Django's 500 page is HTML, not JSON; the session is still valid.
        return new Response('<h1>Server Error (500)</h1>', {
          status: 500,
          headers: { 'Content-Type': 'text/html' },
        })
      }
      session = false
      return jsonResponse(204)
    }
    // Mirrors backend/designs/views.py DesignListView.get. Layout loads this on every logged-in page.
    if (url === '/api/designs/') {
      if (!session) return jsonResponse(403, { detail: 'Authentication credentials were not provided.' })
      return jsonResponse(200, { designs: [] })
    }
    return jsonResponse(404, { detail: 'Not found.' })
  }))

  return calls
}

// Renders the current path so tests can assert where the guards sent the user.
function PathProbe() {
  return <output data-testid="path">{useLocation().pathname}</output>
}

const currentPath = () => screen.getByTestId('path').textContent

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider theme={theme}>
        <AuthProvider>
          <App />
          <PathProbe />
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

async function submitLogin(password) {
  fireEvent.change(await screen.findByLabelText(/email/i), { target: { value: USER.email } })
  fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: /^log in/i }))
}

const loginHeading = () => screen.findByRole('heading', { name: /log in/i })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('routing and auth guards', () => {
  it('sends a logged-out user from / to /login', async () => {
    fakeBackend({ loggedIn: false })
    renderAt('/')

    expect(await loginHeading()).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })

  it('shows the server message for a wrong password and stays on /login', async () => {
    fakeBackend({ loggedIn: false })
    renderAt('/login')

    await submitLogin('wrong-password')

    expect(await screen.findByText('Email or password is incorrect.')).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })

  it('lands on / with the user shown after a correct login', async () => {
    const calls = fakeBackend({ loggedIn: false })
    renderAt('/')

    await submitLogin(PASSWORD)

    expect(await screen.findByText(USER.email)).toBeInTheDocument()
    expect(currentPath()).toBe('/')
    expect(calls).toContain('POST /api/auth/login/')
  })

  it('keeps a logged-in user on / after a reload instead of bouncing to /login', async () => {
    fakeBackend({ loggedIn: true })
    renderAt('/')

    expect(await screen.findByText(USER.email)).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })

  it('returns to /login after logout', async () => {
    const calls = fakeBackend({ loggedIn: true })
    renderAt('/')

    fireEvent.click(await screen.findByRole('button', { name: /log ?out/i }))

    expect(await loginHeading()).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
    expect(calls).toContain('POST /api/auth/logout/')
  })

  it('sends a logged-in user from /login to /', async () => {
    fakeBackend({ loggedIn: true })
    renderAt('/login')

    expect(await screen.findByText(USER.email)).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })

  it('sends an unknown URL to /login when logged out, without looping', async () => {
    fakeBackend({ loggedIn: false })
    renderAt('/no-such-page')

    expect(await loginHeading()).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })

  it('treats a 403 on logout as already logged out and returns to /login', async () => {
    fakeBackend({ loggedIn: true, logoutStatus: 403 })
    renderAt('/')

    fireEvent.click(await screen.findByRole('button', { name: /log ?out/i }))

    expect(await loginHeading()).toBeInTheDocument()
    expect(currentPath()).toBe('/login')
  })

  it('stays logged in and shows an error when logout fails with a server error', async () => {
    fakeBackend({ loggedIn: true, logoutStatus: 500 })
    renderAt('/')

    fireEvent.click(await screen.findByRole('button', { name: /log ?out/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't log out/i)
    expect(screen.getByText(USER.email)).toBeInTheDocument()
    expect(currentPath()).toBe('/')
  })
})
