// The photo on the New design page: choosing one, and sending it once Continue has made
// the design. Runs the real App with fetch replaced; the browser-only parts (shrinking on
// a canvas, preview addresses) are replaced too, since jsdom has neither.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import App from '../App.jsx'
import { AuthProvider } from '../auth/AuthProvider.jsx'
import { theme } from '../ui/theme.jsx'
import { shrinkPhoto } from './photoFile'

vi.mock('./Editor/EditorLayout.jsx', async () => {
  const { useParams } = await import('react-router')
  return {
    default: function Editor() {
      const { id } = useParams()
      return <h1>Editor for design {id}</h1>
    },
  }
})

// Stands in for the canvas: the "shrunk" picture is a small file that says what it came from.
vi.mock('./photoFile', () => ({
  shrinkPhoto: vi.fn(async (file) => new Blob([`shrunk ${file.name}`], { type: 'image/jpeg' })),
}))

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const SAVED = { id: 42, name: 'Untitled Design', description: '', space: 'closet', step: 'design', card_image: '', updated_on: '2026-12-29T10:00:00Z' }
const STORED = { url: '/api/designs/42/photo/?v=1', px_width: 2048, px_height: 1536, created_on: '2026-12-29T10:00:00Z' }

// Answers like Django for the calls this page makes. photoAnswers: what each upload gets,
// in order (the last one repeats). Returns what was sent: the creates, and the text of
// each uploaded file, with the order the calls came in.
function fakeBackend({ photoAnswers = [() => json(200, STORED)] } = {}) {
  const sent = { creates: [], uploads: [], order: [] }
  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    const method = opts.method ?? 'GET'
    if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false })
    if (url === '/api/designs/' && method === 'GET') return json(200, { designs: [] })
    if (url === '/api/designs/' && method === 'POST') {
      sent.order.push('create')
      sent.creates.push(JSON.parse(opts.body))
      return json(200, SAVED)
    }
    if (url === '/api/designs/42/photo/' && method === 'POST') {
      sent.order.push('upload')
      sent.uploads.push(await opts.body.get('photo').text())
      const answer = photoAnswers[Math.min(sent.uploads.length, photoAnswers.length) - 1]
      return answer()
    }
    return json(404, { detail: 'Not found.' })
  }))
  return sent
}

async function renderPage() {
  render(
    <MemoryRouter initialEntries={['/designs/new']}>
      <ThemeProvider theme={theme}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { name: 'Start a new design' })
}

const file = (name = 'IMG_0001.jpg') => new File(['a big phone photo'], name, { type: 'image/jpeg' })
const choose = (picked = file()) => fireEvent.change(screen.getByLabelText('Photo of the space'), { target: { files: [picked] } })
const preview = () => screen.findByRole('img', { name: 'The photo you chose' })
const pressContinue = () => fireEvent.click(screen.getByRole('button', { name: /continue/i }))
const editor = () => screen.findByRole('heading', { name: 'Editor for design 42' })

beforeEach(() => {
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:preview-${++n}`)
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('choosing a photo', () => {
  it('shrinks the chosen file and shows it, with ways to change or remove it', async () => {
    fakeBackend()
    await renderPage()
    const picked = file()

    choose(picked)

    expect(await preview()).toHaveAttribute('src', 'blob:preview-1')
    expect(shrinkPhoto).toHaveBeenCalledWith(picked)
    expect(screen.getByRole('button', { name: 'Choose another photo' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose a photo' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }))

    expect(await screen.findByRole('button', { name: 'Choose a photo' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'The photo you chose' })).not.toBeInTheDocument()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1')
  })

  it('takes a photo dropped on the box', async () => {
    fakeBackend()
    await renderPage()
    const box = screen.getByRole('heading', { name: 'Upload a photo' }).closest('section')

    fireEvent.drop(box, { dataTransfer: { files: [file('dropped.png')] } })

    expect(await preview()).toBeInTheDocument()
    expect(shrinkPhoto.mock.calls[0][0].name).toBe('dropped.png')
  })

  it('says so when the browser cannot open the file, and keeps no photo', async () => {
    const sent = fakeBackend()
    await renderPage()
    shrinkPhoto.mockRejectedValueOnce(new Error('not a picture'))

    choose(file('notes.txt'))

    expect(await screen.findByText(/isn't a photo this browser can open/)).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'The photo you chose' })).not.toBeInTheDocument()

    pressContinue()
    await editor()
    expect(sent.uploads).toEqual([])
  })
})

describe('Continue with a photo', () => {
  it('makes the design first, then sends it the shrunk photo, then opens the editor', async () => {
    const sent = fakeBackend()
    await renderPage()
    choose(file('IMG_0001.jpg'))
    await preview()

    pressContinue()

    expect(await editor()).toBeInTheDocument()
    expect(sent.order).toEqual(['create', 'upload'])
    expect(sent.uploads).toEqual(['shrunk IMG_0001.jpg'])
  })

  it('sends no photo when none was chosen', async () => {
    const sent = fakeBackend()
    await renderPage()

    pressContinue()

    await editor()
    expect(sent.order).toEqual(['create'])
  })

  it('stays on the page with the reason when the upload fails, and a second Continue sends only the photo', async () => {
    const sent = fakeBackend({ photoAnswers: [() => json(400, { photo: 'That photo is too big. Try a smaller one.' }), () => json(200, STORED)] })
    await renderPage()
    choose()
    await preview()

    pressContinue()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('That photo is too big. Try a smaller one. Your design is saved.')
    expect(screen.queryByRole('heading', { name: /editor for design/i })).not.toBeInTheDocument()

    pressContinue()

    expect(await editor()).toBeInTheDocument()
    expect(sent.order).toEqual(['create', 'upload', 'upload'])
  })

  it('after a failed upload, removing the photo lets Continue go on without making a second design', async () => {
    const sent = fakeBackend({ photoAnswers: [() => new Response('<h1>Server Error (500)</h1>', { status: 500 })] })
    await renderPage()
    choose()
    await preview()

    pressContinue()
    expect(await screen.findByRole('alert')).toHaveTextContent("The photo couldn't be uploaded. Your design is saved.")

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
    pressContinue()

    expect(await editor()).toBeInTheDocument()
    expect(sent.order).toEqual(['create', 'upload'])
  })

  it('"Try a sample" does not send the chosen photo', async () => {
    const sent = fakeBackend()
    await renderPage()
    choose()
    await preview()

    fireEvent.click(screen.getByRole('button', { name: /try a sample/i }))

    await editor()
    await waitFor(() => expect(sent.creates).toHaveLength(1))
    expect(sent.creates[0].name).toBe('Sample closet')
    expect(sent.uploads).toEqual([])
  })
})