// The editor panel on its own, given a design the way EditorLayout passes it in.
import { useState } from 'react'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import Editor from './Editor.jsx'
import { SPACES } from '../../spaces.js'
import { theme } from '../../ui/theme.jsx'

// A design with the fields the panel reads. Sizes are given in inches and stored in 1/32 inch.
function designOfSize([width, height, depth]) {
  const inches = (n) => ({ value: n * 32, source: 'entered' })
  return {
    id: 1,
    name: 'Hall closet',
    description: '',
    space: 'closet',
    zone: { width: inches(width), height: inches(height), depth: inches(depth) },
    parts: [],
  }
}

// Renders the panel with a fixed design; rerenderWith passes in a new one, as an undo would.
function renderEditor(design, saveStatus = 'idle') {
  const panel = (d) => (
    <ThemeProvider theme={theme}>
      <Editor design={d} saveStatus={saveStatus} onChange={() => {}} updateIn={() => {}} dispatch={() => {}} />
    </ThemeProvider>
  )
  const view = render(panel(design))
  return { rerenderWith: (d) => view.rerender(panel(d)) }
}

// Renders the panel with spies for its callbacks, to check what an edit sends up.
function renderWithSpies(design) {
  const onChange = vi.fn()
  const updateIn = vi.fn()
  render(
    <ThemeProvider theme={theme}>
      <Editor design={design} saveStatus="idle" onChange={onChange} updateIn={updateIn} dispatch={() => {}} />
    </ThemeProvider>,
  )
  return { onChange, updateIn }
}

// Holds the design in state and updates it the way EditorLayout's onChange and updateIn do.
// onUpdate hears each update: (section, key, value) for a size, (name, value) for a field.
function EditorWithState({ initial, onUpdate = () => {} }) {
  const [design, setDesign] = useState(initial)
  const onChange = (e) => {
    const { name, value } = e.target
    onUpdate(name, value)
    setDesign((prev) => ({ ...prev, [name]: value }))
  }
  const updateIn = (section, key, value) => {
    onUpdate(section, key, value)
    setDesign((prev) => ({ ...prev, [section]: { ...prev[section], [key]: value } }))
  }
  return <Editor design={design} saveStatus="idle" onChange={onChange} updateIn={updateIn} dispatch={() => {}} />
}

function renderWithState(design) {
  const onUpdate = vi.fn()
  render(
    <ThemeProvider theme={theme}>
      <EditorWithState initial={design} onUpdate={onUpdate} />
    </ThemeProvider>,
  )
  return { onUpdate }
}

// These follow the field labels in Editor.jsx: update them when those change.
const sizeValues = () => ['Width', 'Height', 'Depth'].map((label) => screen.getByLabelText(label).value)

afterEach(cleanup)

describe('Editor', () => {
  it('shows a size that changes from outside the field, such as an undo', () => {
    const { rerenderWith } = renderEditor(designOfSize([72, 96, 24]))
    expect(sizeValues()).toEqual(['72', '96', '24'])

    rerenderWith(designOfSize([50, 84, 20]))

    expect(sizeValues()).toEqual(['50', '84', '20'])
  })

  it('clears a size error when the size changes from outside the field', () => {
    const { rerenderWith } = renderEditor(designOfSize([72, 96, 24]))
    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '0' } })
    fireEvent.blur(screen.getByLabelText('Width'))
    expect(screen.getByText('Enter a length')).toBeInTheDocument()

    rerenderWith(designOfSize([50, 84, 20]))

    expect(screen.queryByText('Enter a length')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Width').value).toBe('50')
  })

  it('keeps what you typed when it means the size that was stored', () => {
    render(
      <ThemeProvider theme={theme}>
        <EditorWithState initial={designOfSize([50, 84, 20])} />
      </ThemeProvider>,
    )

    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '72.0' } })

    expect(screen.getByLabelText('Width').value).toBe('72.0')
  })

  it('reads sizes the way a tape measure does, to the nearest 1/32 inch', () => {
    const { updateIn } = renderWithSpies(designOfSize([72, 96, 24]))

    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '72 1/2' } })
    fireEvent.change(screen.getByLabelText('Height'), { target: { value: '95-3/4' } })
    fireEvent.change(screen.getByLabelText('Depth'), { target: { value: '23.99' } })

    expect(updateIn.mock.calls).toEqual([
      // The last value names the undo step, so the keys typed into one field are one undo.
      ['zone', 'width', { value: 2320, source: 'entered' }, 'zone.width'],
      ['zone', 'height', { value: 3064, source: 'entered' }, 'zone.height'],
      ['zone', 'depth', { value: 768, source: 'entered' }, 'zone.depth'],
    ])
  })

  it('keeps a fraction as typed once it is stored', () => {
    const { onUpdate } = renderWithState(designOfSize([50, 84, 20]))

    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '72 1/2' } })

    expect(onUpdate).toHaveBeenLastCalledWith('zone', 'width', { value: 2320, source: 'entered' })
    expect(screen.getByLabelText('Width').value).toBe('72 1/2')
    expect(screen.queryByText('Enter a length')).not.toBeInTheDocument()
  })

  // Typing stores each keystroke, so by the time "7e" turns invalid, "7" is already stored.
  it('goes back to the size from before the edit when a typo follows a number', () => {
    const { onUpdate } = renderWithState(designOfSize([72, 96, 24]))

    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('Width'), { target: { value: '7e' } })

    expect(onUpdate).toHaveBeenLastCalledWith('zone', 'width', { value: 2304, source: 'entered' })
    expect(screen.getByLabelText('Width').value).toBe('7e')
    fireEvent.blur(screen.getByLabelText('Width'))
    expect(screen.getByText('Enter a length')).toBeInTheDocument()
  })

  // Typed a key at a time, a fraction isn't a length until it's done ("72 1" on the way to "72 1/2").
  it('waits until typing stops to say a size is wrong', () => {
    vi.useFakeTimers()
    try {
      renderWithState(designOfSize([72, 96, 24]))
      const width = screen.getByLabelText('Width')

      for (const text of ['7', '72', '72 ', '72 1', '72 1/', '72 1/2']) {
        fireEvent.change(width, { target: { value: text } })
        act(() => vi.advanceTimersByTime(500))
        expect(screen.queryByText('Enter a length')).not.toBeInTheDocument()
      }

      fireEvent.change(width, { target: { value: '72 1/2e' } })
      act(() => vi.advanceTimersByTime(999))
      expect(screen.queryByText('Enter a length')).not.toBeInTheDocument()
      act(() => vi.advanceTimersByTime(1))
      expect(screen.getByText('Enter a length')).toBeInTheDocument()

      fireEvent.change(width, { target: { value: '72 1/2' } })
      expect(screen.queryByText('Enter a length')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('says a size is wrong as soon as you leave the field, until it is a length again', () => {
    renderWithState(designOfSize([72, 96, 24]))
    const width = screen.getByLabelText('Width')

    fireEvent.change(width, { target: { value: '72 1' } })
    expect(screen.queryByText('Enter a length')).not.toBeInTheDocument()
    fireEvent.blur(width)
    expect(screen.getByText('Enter a length')).toBeInTheDocument()

    // Still not a length: the error stays, rather than going and coming back.
    fireEvent.change(width, { target: { value: '72 1/' } })
    expect(screen.getByText('Enter a length')).toBeInTheDocument()

    fireEvent.change(width, { target: { value: '72 1/2' } })
    expect(screen.queryByText('Enter a length')).not.toBeInTheDocument()
  })

  it('never stores "72 15/1", typed on the way to "72 15/16", as 87 inches', () => {
    const { onUpdate } = renderWithState(designOfSize([72, 96, 24]))
    const typed = '72 15/16'

    for (let i = 1; i <= typed.length; i++) {
      fireEvent.change(screen.getByLabelText('Width'), { target: { value: typed.slice(0, i) } })
    }

    expect(onUpdate.mock.calls.map(([, , dimension]) => dimension.value)).not.toContain(87 * 32)
    expect(onUpdate).toHaveBeenLastCalledWith('zone', 'width', { value: 2334, source: 'entered' })
  })

  it('goes back to the name from before the edit when the field is emptied a letter at a time', () => {
    const { onUpdate } = renderWithState(designOfSize([72, 96, 24]))

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'H' } })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '' } })

    expect(onUpdate).toHaveBeenLastCalledWith('name', 'Hall closet')
    expect(screen.getByLabelText('Name').value).toBe('')
    expect(screen.getByText('Enter a name')).toBeInTheDocument()
  })

  it("keeps the last good size when the text isn't a length", () => {
    const { updateIn } = renderWithSpies(designOfSize([72, 96, 24]))

    for (const text of ['7e', '72 1/', 'abc', '-3', '1/0', '72 15/1']) {
      fireEvent.change(screen.getByLabelText('Width'), { target: { value: text } })
      fireEvent.blur(screen.getByLabelText('Width'))
      expect(screen.getByText('Enter a length')).toBeInTheDocument()
      expect(screen.getByLabelText('Width').value).toBe(text)
    }
    expect(updateIn).not.toHaveBeenCalled()
  })

  it('keeps the last name while the Name field is blank, and asks for one', () => {
    const { onChange } = renderWithSpies(designOfSize([72, 96, 24]))

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  ' } })

    expect(screen.getByText('Enter a name')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Coat closet' } })

    expect(screen.queryByText('Enter a name')).not.toBeInTheDocument()
    expect(onChange).toHaveBeenCalledTimes(1)
    const { name, value } = onChange.mock.calls[0][0].target
    expect({ name, value }).toEqual({ name: 'name', value: 'Coat closet' })
  })

  it('stops the name at 200 characters, the most the server saves', () => {
    renderEditor(designOfSize([72, 96, 24]))
    expect(screen.getByLabelText('Name')).toHaveAttribute('maxlength', '200')
  })

  it('says so when the server rejects a change', () => {
    renderEditor(designOfSize([72, 96, 24]), 'invalid')
    expect(screen.getByRole('status')).toHaveTextContent("Couldn't save this change")
  })

  it("shows the description example for the design's kind of space, and none for a space without one", () => {
    const { rerenderWith } = renderEditor(designOfSize([72, 96, 24]))
    expect(screen.getByLabelText('Description'))
      .toHaveAttribute('placeholder', SPACES.closet.descriptionPlaceholder)

    rerenderWith({ ...designOfSize([72, 96, 24]), space: 'garage' })

    expect(screen.getByLabelText('Description')).not.toHaveAttribute('placeholder')
  })

  it('puts the Balanced layout in the design when its button is pressed', async () => {
    const onUpdate = vi.fn()
    render(
      <ThemeProvider theme={theme}>
        <EditorWithState initial={designOfSize([72, 96, 24])} onUpdate={onUpdate} />
      </ThemeProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Use Balanced Layout' }))
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalled())
    const [name, parts] = onUpdate.mock.calls[0]
    expect(name).toBe('parts')
    expect(parts).toHaveLength(14)
  })

  it('says why when the space is too small for the Balanced layout, and changes nothing', async () => {
    const { onChange } = renderWithSpies(designOfSize([30, 96, 24]))
    fireEvent.click(screen.getByRole('button', { name: 'Use Balanced Layout' }))
    expect(await screen.findByText(/too narrow for the Balanced layout/)).toBeTruthy()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('says the space is too small for the Balanced layout as soon as the size is, before the button is pressed', async () => {
    const { rerenderWith } = renderEditor(designOfSize([30, 96, 24]))
    expect(await screen.findByText(/too narrow for the Balanced layout/)).toBeTruthy()

    // The message goes once the size is big enough again.
    rerenderWith(designOfSize([72, 96, 24]))
    await vi.waitFor(() => expect(screen.queryByText(/too narrow for the Balanced layout/)).toBeNull())
  })

  it('stores the finish that is picked', () => {
    const { updateIn } = renderWithSpies(designOfSize([72, 96, 24]))
    fireEvent.click(screen.getByRole('button', { name: 'White' }))
    expect(updateIn).toHaveBeenCalledWith('finish', 'color', 'white')
  })

  it('shows the stored finish, and birch when none is stored', () => {
    const { rerenderWith } = renderEditor(designOfSize([72, 96, 24]))
    expect(screen.getByRole('button', { name: 'Birch' })).toHaveAttribute('aria-pressed', 'true')

    rerenderWith({ ...designOfSize([72, 96, 24]), finish: { color: 'white' } })
    expect(screen.getByRole('button', { name: 'White' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Birch' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('stores the rod material that is picked', () => {
    const { updateIn } = renderWithSpies(designOfSize([72, 96, 24]))
    fireEvent.click(screen.getByRole('button', { name: 'Wood rods' }))
    expect(updateIn).toHaveBeenCalledWith('finish', 'rod', 'wood')
  })

  it('shows the stored rod material, and metal when none is stored', () => {
    const { rerenderWith } = renderEditor(designOfSize([72, 96, 24]))
    expect(screen.getByRole('button', { name: 'Metal rods' })).toHaveAttribute('aria-pressed', 'true')

    rerenderWith({ ...designOfSize([72, 96, 24]), finish: { rod: '' } })
    expect(screen.getByRole('button', { name: 'Metal rods' })).toHaveAttribute('aria-pressed', 'true')

    rerenderWith({ ...designOfSize([72, 96, 24]), finish: { color: 'white', rod: 'wood' } })
    expect(screen.getByRole('button', { name: 'Wood rods' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Metal rods' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'White' })).toHaveAttribute('aria-pressed', 'true')
  })
})
