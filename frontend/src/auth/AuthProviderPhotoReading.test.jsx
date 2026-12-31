// AuthProvider passes on whether the server reads photos (photo_reading from /api/auth/me/).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

import { AuthProvider } from './AuthProvider.jsx'
import { useAuth } from './useAuth.js'

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function Shows() {
  const { loading, photoReading } = useAuth()
  if (loading) return <p>Loading</p>
  return <p>Photo reading is {photoReading ? 'on' : 'off'}</p>
}

function renderWith(me) {
  vi.stubGlobal('fetch', vi.fn(async () => json(200, me)))
  render(
    <AuthProvider>
      <Shows />
    </AuthProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('photoReading', () => {
  it('is on when the server says so', async () => {
    renderWith({ user: null, signup_enabled: false, photo_reading: true })

    expect(await screen.findByText('Photo reading is on')).toBeInTheDocument()
  })

  it('is off when the server says so', async () => {
    renderWith({ user: null, signup_enabled: false, photo_reading: false })

    expect(await screen.findByText('Photo reading is off')).toBeInTheDocument()
  })

  // A server from before this change says nothing about it.
  it('is off when the server does not say', async () => {
    renderWith({ user: null, signup_enabled: false })

    expect(await screen.findByText('Photo reading is off')).toBeInTheDocument()
  })
})