// Reading the photo on the New design page: the tick box that offers it, the review of what
// was read, and what "Use these sizes" and "Skip" send. Runs the real App with fetch
// replaced; shrinking a picture and preview addresses are replaced too, as jsdom has neither.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ThemeProvider } from '@mui/material/styles'

import App from '../App.jsx'
import { AuthProvider } from '../auth/AuthProvider.jsx'
import { theme } from '../ui/theme.jsx'

vi.mock('./Editor/EditorLayout.jsx', async () => {
  const { useParams } = await import('react-router')
  return {
    default: function Editor() {
      const { id } = useParams()
      return <h1>Editor for design {id}</h1>
    },
  }
})

vi.mock('./photoFile', () => ({
  shrinkPhoto: vi.fn(async (file) => new Blob([`shrunk ${file.name}`], { type: 'image/jpeg' })),
}))

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const inches = (n) => n * 32

const SAVED = { id: 42, version: 1, name: 'Untitled Design', description: '', space: 'closet', step: 'design', card_image: '', photo: null, updated_on: '2026-12-30T10:00:00Z' }
const STORED = { url: '/api/designs/42/photo/?v=1', px_width: 2048, px_height: 1536, created_on: '2026-12-30T10:00:00Z' }
const READING = {
  sizes: { width: inches(72), height: inches(96), depth: inches(24) },
  obstacles: ['outlet', 'window'],
  description: 'A reach-in closet with one rod.',
}

// Answers like Django for the calls this page makes.
//   reading       whether the server reads photos (photo_reading on /api/auth/me/)
//   readAnswer    what a reading request gets
//   saveAnswers   what each save of the sizes gets, in order (the last one repeats). null
//                 means: store it and answer with the saved design, like the server.
// Returns what was sent: the order of the calls, and the body of each save.
function fakeBackend({ reading = true, readAnswer = () => json(200, READING), saveAnswers = [null] } = {}) {
  const sent = { order: [], saves: [] }
  vi.stubGlobal('fetch', vi.fn(async (url, opts = {}) => {
    const method = opts.method ?? 'GET'
    if (url === '/api/auth/me/') return json(200, { user: { id: 1, email: 'me@example.com' }, signup_enabled: false, photo_reading: reading })
    if (url === '/api/designs/' && method === 'GET') return json(200, { designs: [] })
    if (url === '/api/designs/' && method === 'POST') {
      sent.order.push('create')
      // Like the server: the zone that was sent, or an empty one.
      return json(200, { ...SAVED, zone: JSON.parse(opts.body).zone ?? {} })
    }
    if (url === '/api/designs/42/photo/' && method === 'POST') {
      sent.order.push('upload')
      return json(200, STORED)
    }
    if (url === '/api/designs/42/photo/reading/' && method === 'POST') {
      sent.order.push('read')
      return readAnswer()
    }
    if (url === '/api/designs/42/1/' && method === 'PUT') {
      sent.order.push('save')
      const body = JSON.parse(opts.body)
      sent.saves.push(body)
      const answer = saveAnswers[Math.min(sent.saves.length, saveAnswers.length) - 1]
      return answer ? answer() : json(200, { ...SAVED, ...body, version: 2 })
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

const file = () => new File(['a big phone photo'], 'IMG_0001.jpg', { type: 'image/jpeg' })
async function choosePhoto() {
  fireEvent.change(screen.getByLabelText('Photo of the space'), { target: { files: [file()] } })
  await screen.findByRole('img', { name: 'The photo you chose' })
}
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const tickBox = () => screen.queryByRole('checkbox', { name: 'Estimate the sizes from this photo' })
const pressContinue = () => fireEvent.click(screen.getByRole('button', { name: /continue/i }))
const review = () => screen.findByRole('heading', { name: "Here's what we read from your photo" })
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

describe('the tick box that offers a reading', () => {
  it('shows once a photo is chosen, ticked, and says where the photo goes', async () => {
    fakeBackend()
    await renderPage()
    expect(tickBox()).not.toBeInTheDocument()

    await choosePhoto()

    expect(tickBox()).toBeChecked()
    expect(screen.getByText(/sends the photo to Claude, an AI model made by Anthropic/)).toBeInTheDocument()
  })

  it('is not offered on a server that does not read photos, and nothing is read', async () => {
    const sent = fakeBackend({ reading: false })
    await renderPage()
    await choosePhoto()

    expect(tickBox()).not.toBeInTheDocument()
    pressContinue()

    await editor()
    expect(sent.order).toEqual(['create', 'upload'])
  })

  it('is not offered when all three sizes were typed, and nothing is read', async () => {
    const sent = fakeBackend()
    await renderPage()
    await choosePhoto()
    type('Width', '60')
    type('Height', '84')
    type('Depth', '22')

    expect(tickBox()).not.toBeInTheDocument()
    pressContinue()

    await editor()
    expect(sent.order).toEqual(['create', 'upload'])
  })

  it('unticked, the photo is uploaded and not read', async () => {
    const sent = fakeBackend()
    await renderPage()
    await choosePhoto()

    fireEvent.click(tickBox())
    pressContinue()

    await editor()
    expect(sent.order).toEqual(['create', 'upload'])
  })
})

describe('the review of what was read', () => {
  it('shows the guesses, what was seen and the photo, and stores nothing yet', async () => {
    const sent = fakeBackend()
    await renderPage()
    await choosePhoto()

    pressContinue()

    await review()
    const read = within(screen.getByRole('region', { name: 'Read from your photo' }))
    expect(read.getByText('Width: about 72 in')).toBeInTheDocument()
    expect(read.getByText('Height: about 96 in')).toBeInTheDocument()
    expect(read.getByText('Depth: about 24 in')).toBeInTheDocument()
    expect(read.getByText('Description: A reach-in closet with one rod.')).toBeInTheDocument()
    expect(read.getByText(/Also seen: Outlet, Window\./)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'The photo you chose' })).toHaveAttribute('src', STORED.url)
    expect(sent.order).toEqual(['create', 'upload', 'read'])
    expect(screen.queryByRole('heading', { name: /editor for design/i })).not.toBeInTheDocument()
  })

  it('"Use these sizes" stores them as estimates with the description, then opens the editor', async () => {
    const sent = fakeBackend()
    await renderPage()
    await choosePhoto()
    pressContinue()
    await review()

    fireEvent.click(screen.getByRole('button', { name: 'Use these sizes' }))

    await editor()
    expect(sent.saves).toEqual([{
      zone: {
        width: { value: inches(72), source: 'estimated' },
        height: { value: inches(96), source: 'estimated' },
        depth: { value: inches(24), source: 'estimated' },
      },
      description: 'A reach-in closet with one rod.',
    }])
  })

  it('"Skip" stores nothing and opens the editor', async () => {
    const sent = fakeBackend()
    await renderPage()
    await choosePhoto()
    pressContinue()
    await review()

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))

    await editor()
    expect(sent.saves).toEqual([])
  })

  it('a size that was typed is kept, and only the others are guessed', async () => {
    const sent = fakeBackend()
    await renderPage()
    await choosePhoto()
    type('Width', '60')
    pressContinue()
    await review()

    expect(screen.queryByText(/Width: about/)).not.toBeInTheDocument()
    expect(screen.getByText('Height: about 96 in')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Use these sizes' }))

    await editor()
    expect(sent.saves[0].zone).toEqual({
      width: { value: inches(60), source: 'entered' },
      height: { value: inches(96), source: 'estimated' },
      depth: { value: inches(24), source: 'estimated' },
    })
  })

  it('a reading with no sizes in it goes straight to the editor', async () => {
    const sent = fakeBackend({ readAnswer: () => json(200, { sizes: {}, obstacles: ['outlet'], description: 'A wall.' }) })
    await renderPage()
    await choosePhoto()

    pressContinue()

    await editor()
    expect(sent.order).toEqual(['create', 'upload', 'read'])
  })

  it('says so when the sizes do not save, and a second try works', async () => {
    const sent = fakeBackend({ saveAnswers: [() => new Response('<h1>Server Error (500)</h1>', { status: 500 }), null] })
    await renderPage()
    await choosePhoto()
    pressContinue()
    await review()

    fireEvent.click(screen.getByRole('button', { name: 'Use these sizes' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save these sizes.")
    expect(screen.queryByRole('heading', { name: /editor for design/i })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Use these sizes' }))

    await editor()
    expect(sent.order).toEqual(['create', 'upload', 'read', 'save', 'save'])
  })
})

describe('a reading that does not come back', () => {
  it('at the daily limit, opens the editor and says why the photo was not read', async () => {
    const detail = "You've used all 10 photo readings for now. Type the sizes in instead, or try again tomorrow."
    fakeBackend({ readAnswer: () => json(429, { detail }) })
    await renderPage()
    await choosePhoto()

    pressContinue()

    await editor()
    expect(screen.getByRole('alert')).toHaveTextContent(detail)
  })

  it('when the read fails, opens the editor with a plain message', async () => {
    fakeBackend({ readAnswer: () => new Response('<h1>Server Error (500)</h1>', { status: 500 }) })
    await renderPage()
    await choosePhoto()

    pressContinue()

    await editor()
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't read your photo. Type the sizes in instead.")
  })

  it('when the server has reading switched off after all, opens the editor and says nothing', async () => {
    fakeBackend({ readAnswer: () => json(503, { detail: "Photo reading isn't available. Type the sizes in instead." }) })
    await renderPage()
    await choosePhoto()

    pressContinue()

    await editor()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('without a photo', () => {
  it('Continue reads nothing', async () => {
    const sent = fakeBackend()
    await renderPage()

    pressContinue()

    await editor()
    expect(sent.order).toEqual(['create'])
  })

  it('"Try a sample" reads nothing, even with a photo chosen', async () => {
    const sent = fakeBackend()
    await renderPage()
    await choosePhoto()

    fireEvent.click(screen.getByRole('button', { name: /try a sample/i }))

    await editor()
    expect(sent.order).toEqual(['create'])
  })
})