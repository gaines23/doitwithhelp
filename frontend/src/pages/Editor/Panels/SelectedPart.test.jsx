// The selected-part panel on its own, given a part the way EditorLayout passes it in.
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import SelectedPart from './SelectedPart.jsx'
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

  it('goes back to the design when Design settings is pressed', () => {
    const { dispatch } = renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Design settings' }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'select', selection: null })
  })
})
