// The selected-part panel on its own, given a part the way EditorLayout passes it in.
import { useReducer } from 'react'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import SelectedPart from './SelectedPart.jsx'
import { designReducer, initialState } from '../designReducer.jsx'
import fixtures from '../../../engine/fixtures/balanced_before_end_panels.json'
import { theme } from '../../../ui/theme.jsx'

const shelf = { id: 'shelf-2', type: 'shelf', x0: 984, x1: 1544, y: 1536, z: 0, d: 448, contents: 'folded' }

function renderPanel(props) {
  const dispatch = vi.fn()
  render(
    <ThemeProvider theme={theme}>
      <SelectedPart
        part={shelf}
        selection={{ kind: 'part', id: shelf.id }}
        section={{ x0: 984, x1: 1544 }}
        dispatch={dispatch}
        canUndo={false}
        canRedo={false}
        {...props}
      />
    </ThemeProvider>,
  )
  return { dispatch }
}

afterEach(cleanup)

// The panel on the editor's own reducer, with shelf-2 of the Balanced layout selected.
function Live() {
  const size = (n) => ({ value: n * 32, source: 'entered' })
  const design = { id: 1, zone: { width: size(72), height: size(96), depth: size(24) }, parts: fixtures.cases[0].parts, doors: {}, finish: {} }
  const [state, dispatch] = useReducer(designReducer, { ...initialState, design, selection: { kind: 'part', id: 'shelf-2' } })
  const part = state.design.parts.find((p) => p.id === 'shelf-2')
  return (
    <ThemeProvider theme={theme}>
      <SelectedPart part={part} selection={state.selection} dispatch={dispatch} notice={state.notice} canUndo={false} canRedo={false} />
    </ThemeProvider>
  )
}

describe('SelectedPart', () => {
  it('has Undo and Redo, so an edit to a part can be undone without leaving the panel', () => {
    const { dispatch } = renderPanel({ canUndo: true, canRedo: true })

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'undo' })

    fireEvent.click(screen.getByRole('button', { name: 'Redo' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'redo' })
  })

  it('turns Undo and Redo off when there is nothing to undo or redo', () => {
    renderPanel({ canUndo: false, canRedo: false })
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled()
  })

  it("shows a notice about one of the part's fields as that field's description", () => {
    renderPanel({ notice: { id: 'shelf-2', key: 'd', message: 'Put back. With that value, a shelf overlaps.' } })
    expect(screen.getByLabelText(/Depth/)).toHaveAccessibleDescription('Put back. With that value, a shelf overlaps.')
    expect(screen.getByLabelText(/Height/)).toHaveAccessibleDescription('To the top surface')   // its own hint
  })

  it('puts a typed value that does not fit back when the field is left, and says why', () => {
    render(<Live />)
    const depth = screen.getByLabelText(/^Depth/)
    fireEvent.change(depth, { target: { value: '30' } })   // the space is 24 in deep
    expect(depth).toHaveValue('30')
    fireEvent.blur(depth)
    expect(depth).toHaveValue('14')
    expect(depth).toHaveAccessibleDescription('Put back. With that value, a shelf sticks out past the front of the space.')

    fireEvent.change(depth, { target: { value: '12' } })   // the next change clears it
    fireEvent.blur(depth)
    expect(depth).toHaveValue('12')
    expect(depth).not.toHaveAccessibleDescription()
  })

  it("ignores a notice about another part's field", () => {
    renderPanel({ notice: { id: 'shelf-9', key: 'd', message: 'Put back.' } })
    expect(screen.queryByText('Put back.')).toBeNull()
  })

  it('goes back to the design when Design settings is pressed', () => {
    const { dispatch } = renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Design settings' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'select', selection: null })
  })
})
