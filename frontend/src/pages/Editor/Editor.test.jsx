// The editor panel on its own, given a design the way EditorLayout passes it in.
import { useState } from 'react'
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import Editor from './Editor.jsx'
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
  }
}

// Renders the panel with a fixed design; rerenderWith passes in a new one, as an undo would.
function renderEditor(design, saveStatus = 'idle') {
  const panel = (d) => (
    <ThemeProvider theme={theme}>
      <Editor design={d} saveStatus={saveStatus} onChange={() => {}} updateIn={() => {}} />
    </ThemeProvider>
  )
  const view = render(panel(design))
  return { rerenderWith: (d) => view.rerender(panel(d)) }
}

// Holds the design in state and updates it the way EditorLayout's updateIn does.
function EditorWithState({ initial }) {
  const [design, setDesign] = useState(initial)
  const updateIn = (section, key, value) =>
    setDesign((prev) => ({ ...prev, [section]: { ...prev[section], [key]: value } }))
  return <Editor design={design} saveStatus="idle" onChange={() => {}} updateIn={updateIn} />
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
    expect(screen.getByText('Enter a length greater than 0')).toBeInTheDocument()

    rerenderWith(designOfSize([50, 84, 20]))

    expect(screen.queryByText('Enter a length greater than 0')).not.toBeInTheDocument()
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

  it('stops the name at 200 characters, the most the server saves', () => {
    renderEditor(designOfSize([72, 96, 24]))
    expect(screen.getByLabelText('Name')).toHaveAttribute('maxlength', '200')
  })

  it('says so when the server rejects a change', () => {
    renderEditor(designOfSize([72, 96, 24]), 'invalid')
    expect(screen.getByRole('status')).toHaveTextContent("Couldn't save this change")
  })
})
