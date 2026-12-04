// Components from ui.jsx, rendered with the app theme.
import { useState } from 'react'
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'
import { Dropdown, Input } from './ui.jsx'
import { theme } from './theme.jsx'

const themed = (ui) => <ThemeProvider theme={theme}>{ui}</ThemeProvider>
const SPACES = [
  { value: 'closet', label: 'Closet' },
  { value: 'garage', label: 'Garage' },
  { value: 'laundry', label: 'Laundry room' },
]

let warnings
beforeEach(() => {
  warnings = []
  vi.spyOn(console, 'error').mockImplementation((...a) => warnings.push(['error', ...a]))
  vi.spyOn(console, 'warn').mockImplementation((...a) => warnings.push(['warn', ...a]))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  expect(warnings).toEqual([])
})

// The way the JSDoc example uses it: a state setter passed straight in.
function WithSetter(props) {
  const [space, setSpace] = useState('closet')
  return (
    <>
      <Dropdown label="Space" options={SPACES} value={space} onChange={setSpace} {...props} />
      <p data-testid="state">{space}</p>
    </>
  )
}

describe('Dropdown', () => {
  it('gives onChange the chosen value, so a state setter works as is', () => {
    render(themed(<WithSetter />))
    const box = screen.getByRole('combobox', { name: 'Space' })
    expect(box).toHaveTextContent('Closet')
    fireEvent.mouseDown(box)
    fireEvent.click(screen.getByRole('option', { name: 'Laundry room' }))
    expect(screen.getByTestId('state')).toHaveTextContent('laundry')
    expect(box).toHaveTextContent('Laundry room')
  })

  it('keeps number values as numbers', () => {
    const spy = vi.fn()
    const options = [{ value: 1, label: 'One' }, { value: 2, label: 'Two' }]
    render(themed(<Dropdown label="Shelves" options={options} value={1} onChange={spy} />))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Shelves' }))
    fireEvent.click(screen.getByRole('option', { name: 'Two' }))
    expect(spy).toHaveBeenCalledWith(2)
  })

  it('opens from the keyboard, with the list named after the label and the chosen option marked', () => {
    render(themed(<WithSetter />))
    const box = screen.getByRole('combobox', { name: 'Space' })
    box.focus()
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    expect(screen.getByRole('listbox', { name: 'Space' })).toBeInTheDocument()
    expect(box).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('option', { name: 'Closet' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('option', { name: 'Garage' })).toHaveAttribute('aria-selected', 'false')
  })

  it('shows the placeholder until something is chosen, for "", null or undefined', () => {
    for (const value of ['', null, undefined]) {
      const { unmount } = render(
        themed(<Dropdown label="Space" placeholder="Choose a space" options={SPACES} value={value} onChange={() => {}} />),
      )
      const box = screen.getByRole('combobox', { name: 'Space' })
      expect(box).toHaveTextContent('Choose a space')
      expect(box.querySelector('span.text-muted')).toHaveTextContent('Choose a space')
      unmount()
    }
    render(themed(<WithSetter placeholder="Choose a space" />))
    expect(screen.getByRole('combobox', { name: 'Space' })).toHaveTextContent('Closet')
  })

  it('is described by its hint, or by its error instead, and is invalid only with an error', () => {
    const { rerender } = render(
      themed(<Dropdown label="Space" hint="What kind of space" options={SPACES} value="closet" onChange={() => {}} />),
    )
    const box = screen.getByRole('combobox', { name: 'Space' })
    expect(box).toHaveAccessibleDescription('What kind of space')
    expect(box).not.toBeInvalid()
    rerender(
      themed(<Dropdown label="Space" hint="What kind of space" error="Choose a space" options={SPACES} value="" onChange={() => {}} />),
    )
    expect(box).toHaveAccessibleDescription('Choose a space')
    expect(box).toBeInvalid()
  })

  it('is required, without the asterisk in its name, and not invalid until there is an error', () => {
    render(themed(<Dropdown label="Space" required options={SPACES} value="" onChange={() => {}} />))
    const box = screen.getByRole('combobox', { name: 'Space' })
    expect(box).toBeRequired()
    expect(box).not.toBeInvalid()
  })

  it('can be disabled: not focusable, does not open, and is named by its label and value', () => {
    render(themed(<Dropdown label="Space" disabled options={SPACES} value="closet" onChange={() => {}} />))
    const box = screen.getByRole('combobox')
    // Chrome leaves a disabled combobox's value out, so the name carries it: "Space Closet".
    // jsdom can't compute that name, so this checks the wiring.
    const labelId = `${box.id}-label`
    expect(document.getElementById(labelId)).toHaveTextContent('Space')
    expect(box).toHaveAttribute('aria-labelledby', `${labelId} ${box.id}`)
    expect(box).toHaveAttribute('aria-disabled', 'true')
    expect(box).not.toHaveAttribute('tabindex')
    fireEvent.mouseDown(box)
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('focuses the field when its label is clicked', () => {
    render(themed(<WithSetter />))
    fireEvent.click(screen.getByText('Space'))
    expect(screen.getByRole('combobox', { name: 'Space' })).toHaveFocus()
  })

  it('sends its value with a form, under its name', () => {
    const { container } = render(
      themed(<Dropdown label="Space" name="space" options={SPACES} value="garage" onChange={() => {}} />),
    )
    expect(container.querySelector('input[name="space"]')).toHaveValue('garage')
  })

  it('puts className on the field and keeps its own classes when given SelectDisplayProps', () => {
    render(
      themed(
        <Dropdown label="Space" className="mt-2" SelectDisplayProps={{ className: 'italic', 'data-testid': 'display' }}
                  options={SPACES} value="closet" onChange={() => {}} />,
      ),
    )
    const box = screen.getByRole('combobox', { name: 'Space' })
    expect(box.closest('.MuiInputBase-root')).toHaveClass('mt-2')
    expect(box).toHaveClass('italic', 'h-full', 'content-center')
    expect(box).toHaveAttribute('data-testid', 'display')
    // The label is a span: a <label for> can't point at MUI's div. It still names the field.
    const label = document.getElementById(box.getAttribute('aria-labelledby'))
    expect(label.tagName).toBe('SPAN')
    expect(label).not.toHaveAttribute('for')
    expect(label).toHaveTextContent('Space')
    expect(document.querySelectorAll('label')).toHaveLength(0)
  })

  it('shows the label of an option whose value is "", with or without a placeholder', () => {
    const doors = [{ value: '', label: 'No change' }, { value: 'sliding', label: 'Sliding' }]
    for (const placeholder of [undefined, 'Choose']) {
      const { unmount } = render(
        themed(<Dropdown label="Doors planned" placeholder={placeholder} options={doors} value="" onChange={() => {}} />),
      )
      const box = screen.getByRole('combobox', { name: 'Doors planned' })
      expect(box).toHaveTextContent('No change')
      expect(box.querySelector('span.text-muted')).toBeNull()
      unmount()
    }
  })

  it('shows the chosen option when the value and the option differ only in type', () => {
    const options = [{ value: '1', label: 'One' }, { value: '2', label: 'Two' }]
    render(themed(<Dropdown label="Shelves" placeholder="Choose" options={options} value={2} onChange={() => {}} />))
    expect(screen.getByRole('combobox', { name: 'Shelves' })).toHaveTextContent('Two')
  })

  it('shows the placeholder for a value that is not among the options', () => {
    render(themed(<Dropdown label="Space" placeholder="Choose a space" options={SPACES} value="attic" onChange={() => {}} />))
    expect(screen.getByRole('combobox', { name: 'Space' })).toHaveTextContent('Choose a space')
    // MUI warns about the out-of-range value itself; that one is expected here.
    expect(warnings.some((w) => String(w[1]).includes('out-of-range'))).toBe(true)
    warnings = warnings.filter((w) => !String(w[1]).includes('out-of-range'))
  })

  it('marks the chosen option in bold, not by its tint alone', () => {
    render(themed(<WithSetter />))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Space' }))
    const chosen = screen.getByRole('option', { name: 'Closet' })
    expect(chosen).toHaveClass('Mui-selected', '[&.Mui-selected]:font-semibold')
  })

  it("passes focus from MUI's hidden input to the field, and keeps a caller's inputProps", () => {
    render(
      themed(<Dropdown label="Wall type" required name="wall" placeholder="Choose a wall" options={SPACES} value=""
                       onChange={() => {}} inputProps={{ 'data-testid': 'native' }} />),
    )
    const native = screen.getByTestId('native')
    expect(native).toHaveAttribute('aria-hidden', 'true')
    native.focus()
    expect(screen.getByRole('combobox', { name: 'Wall type' })).toHaveFocus()
  })

  it('leaves Input as it was: its label still names it', () => {
    render(themed(<Input label="Name" hint="Shown on the card" value="Hall closet" onChange={() => {}} />))
    const name = screen.getByLabelText('Name')
    expect(name).toHaveValue('Hall closet')
    expect(name).toHaveAccessibleDescription('Shown on the card')
    expect(document.getElementById(`${name.id}-label`)).toHaveTextContent('Name')
  })
})
