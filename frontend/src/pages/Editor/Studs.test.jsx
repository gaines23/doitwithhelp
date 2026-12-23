// The studs list on its own, holding zone.studs the way EditorLayout's updateIn stores it.
import { useState } from 'react'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import Studs from './Studs.jsx'
import { theme } from '../../ui/theme.jsx'

const found = (id, x) => ({ id, x, source: 'measured' })
const guessed = (id, x) => ({ id, x, source: 'estimated' })

// A 72 in wall with one found stud at 14 1/2 in and the three guesses 16 in apart.
const four = () => [found('stud-1', 464), guessed('stud-2', 976), guessed('stud-3', 1488), guessed('stud-4', 2000)]

function Held({ initial, width, updateIn, onCommit }) {
  const [studs, setStuds] = useState(initial)
  const store = (section, key, value, group) => {
    updateIn(section, key, value, group)
    setStuds(value)
  }
  return <Studs studs={studs} width={width} updateIn={store} onCommit={onCommit} />
}

// Renders the list over `back`, the back wall's studs, or over no zone.studs at all.
function renderStuds(back, width = 2304) {
  const updateIn = vi.fn()
  const onCommit = vi.fn()
  render(
    <ThemeProvider theme={theme}>
      <Held initial={back && { back }} width={width} updateIn={updateIn} onCommit={onCommit} />
    </ThemeProvider>,
  )
  // The back wall's list as last stored.
  const stored = () => updateIn.mock.lastCall[2].back
  return { updateIn, onCommit, stored }
}

const newStud = () => screen.getByLabelText('New stud, from the left wall')
const addButton = () => screen.getByRole('button', { name: 'Add stud' })
const guessButton = () => screen.getByRole('button', { name: 'Guess the other studs' })
const card = (n) => screen.getByRole('group', { name: `Stud ${n}` })
const place = (n) => within(card(n)).getByLabelText('From the left wall')
const tick = (n) => within(card(n)).getByRole('checkbox', { name: 'I found a stud here' })

afterEach(cleanup)

describe('Studs', () => {
  it('says so when no studs are marked, with or without a list', () => {
    renderStuds(undefined)
    expect(screen.getByText('No studs marked yet.')).toBeInTheDocument()
    cleanup()
    renderStuds([])
    expect(screen.getByText('No studs marked yet.')).toBeInTheDocument()
  })

  it('adds a typed stud as a found one and empties the field', () => {
    const { updateIn } = renderStuds(undefined)
    fireEvent.change(newStud(), { target: { value: '14 1/2' } })
    fireEvent.click(addButton())

    expect(updateIn).toHaveBeenCalledTimes(1)
    expect(updateIn).toHaveBeenLastCalledWith('zone', 'studs', { back: [found('stud-1', 464)] }, undefined)
    expect(newStud()).toHaveValue('')
    expect(place(1)).toHaveValue('14.5')
    expect(tick(1)).toBeChecked()
    expect(screen.queryByText('No studs marked yet.')).not.toBeInTheDocument()
  })

  it('adds the stud when Enter is pressed in the field', () => {
    const { stored } = renderStuds([])
    fireEvent.change(newStud(), { target: { value: '0' } })
    fireEvent.keyDown(newStud(), { key: 'Enter' })
    expect(stored()).toStrictEqual([found('stud-1', 0)])
  })

  it('adds the stud when the field is left, so the field never keeps a place for later', () => {
    const { updateIn, stored } = renderStuds([])
    fireEvent.focus(newStud())
    fireEvent.change(newStud(), { target: { value: '14' } })
    fireEvent.blur(newStud())
    expect(stored()).toStrictEqual([found('stud-1', 448)])
    expect(newStud()).toHaveValue('')

    // Back in the field, text that is not a length adds nothing: no old place is left in it.
    fireEvent.focus(newStud())
    fireEvent.change(newStud(), { target: { value: '14 x' } })
    expect(addButton()).toBeDisabled()
    fireEvent.keyDown(newStud(), { key: 'Enter' })
    fireEvent.blur(newStud())
    expect(updateIn).toHaveBeenCalledTimes(1)
  })

  it('adds one stud, not two, when Enter is pressed and then the field is left', () => {
    const { updateIn } = renderStuds([])
    fireEvent.focus(newStud())
    fireEvent.change(newStud(), { target: { value: '14' } })
    fireEvent.keyDown(newStud(), { key: 'Enter' })
    fireEvent.blur(newStud())
    expect(updateIn).toHaveBeenCalledTimes(1)
  })

  it('adds nothing while the field is empty or is not a length', () => {
    const { updateIn } = renderStuds([])
    expect(addButton()).toBeDisabled()
    fireEvent.keyDown(newStud(), { key: 'Enter' })

    fireEvent.change(newStud(), { target: { value: '14' } })
    expect(addButton()).toBeEnabled()
    fireEvent.change(newStud(), { target: { value: '14 x' } })
    expect(addButton()).toBeDisabled()
    fireEvent.keyDown(newStud(), { key: 'Enter' })

    expect(updateIn).not.toHaveBeenCalled()
  })

  it('gives a new stud an id no guess has, and puts the list in order from the left wall', () => {
    const { stored } = renderStuds(four())
    fireEvent.change(newStud(), { target: { value: '30' } })
    fireEvent.click(addButton())
    expect(stored()).toStrictEqual([
      found('stud-1', 464), found('stud-5', 960), guessed('stud-2', 976), guessed('stud-3', 1488), guessed('stud-4', 2000),
    ])
  })

  it('guesses the other studs 16 in from the found one', () => {
    const { updateIn, stored } = renderStuds([found('stud-1', 464)])
    fireEvent.click(guessButton())
    expect(updateIn).toHaveBeenLastCalledWith('zone', 'studs', { back: four() }, undefined)
    expect(stored().map((s) => s.x)).toEqual([464, 976, 1488, 2000])
    expect(screen.getByText('Stud 2, a guess')).toBeInTheDocument()
    expect(tick(2)).not.toBeChecked()
  })

  it('guesses 24 in apart when that spacing is picked, replacing the old guesses', () => {
    const { stored } = renderStuds(four())
    fireEvent.click(screen.getByRole('button', { name: '24 in' }))
    fireEvent.click(guessButton())
    expect(stored()).toStrictEqual([found('stud-1', 464), guessed('stud-2', 1232), guessed('stud-3', 2000)])
  })

  it('stores nothing when the guesses are already the ones in the list', () => {
    const { updateIn } = renderStuds(four())
    fireEvent.click(guessButton())
    expect(updateIn).not.toHaveBeenCalled()
  })

  it('cannot guess without a found stud or without a width', () => {
    renderStuds([guessed('stud-1', 464)])
    expect(guessButton()).toBeDisabled()
    cleanup()
    renderStuds([found('stud-1', 464)], null)
    expect(guessButton()).toBeDisabled()
    expect(screen.getByText('The others can be guessed once the space has a width.')).toBeInTheDocument()
    cleanup()
    renderStuds([found('stud-1', 464)])
    expect(guessButton()).toBeEnabled()
    expect(screen.queryByText('The others can be guessed once the space has a width.')).not.toBeInTheDocument()
  })

  it('makes a guess a found stud when it is ticked, and a guess again when the tick is taken off', () => {
    const { stored } = renderStuds(four())
    fireEvent.click(tick(2))
    expect(stored()[1]).toStrictEqual(found('stud-2', 976))
    expect(screen.queryByText('Stud 2, a guess')).not.toBeInTheDocument()

    fireEvent.click(tick(2))
    expect(stored()).toStrictEqual(four())
  })

  it('stores a typed place under one undo group, keeps the stud a guess, and closes the step on leaving', () => {
    const { updateIn, onCommit } = renderStuds(four())
    fireEvent.focus(place(2))
    fireEvent.change(place(2), { target: { value: '31' } })

    const back = [found('stud-1', 464), guessed('stud-2', 992), guessed('stud-3', 1488), guessed('stud-4', 2000)]
    expect(updateIn).toHaveBeenLastCalledWith('zone', 'studs', { back }, 'zone.studs.stud-2.x')
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.blur(place(2))
    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it('goes back to the place from before when the text is not a length', () => {
    const { stored } = renderStuds(four())
    fireEvent.focus(place(1))
    fireEvent.change(place(1), { target: { value: '15' } })
    expect(stored()[0].x).toBe(480)
    fireEvent.change(place(1), { target: { value: '15 x' } })
    expect(stored()).toStrictEqual(four())
  })

  it('removes a stud', () => {
    const { stored } = renderStuds(four())
    fireEvent.click(screen.getByRole('button', { name: 'Remove stud 3' }))
    expect(stored()).toStrictEqual([found('stud-1', 464), guessed('stud-2', 976), guessed('stud-4', 2000)])
  })

  it('says when a stud is past the end of the wall, but only when the width is known', () => {
    renderStuds([found('stud-1', 2304), found('stud-2', 2305)])
    expect(within(card(1)).queryByText('This is past the end of the wall.')).not.toBeInTheDocument()
    expect(within(card(2)).getByText('This is past the end of the wall.')).toBeInTheDocument()
    cleanup()
    renderStuds([found('stud-2', 2305)], null)
    expect(screen.queryByText('This is past the end of the wall.')).not.toBeInTheDocument()
  })

  it('gives a new stud an id one past the highest in the list, whether a found stud or a guess has it', () => {
    const { stored } = renderStuds([found('stud-3', 464), guessed('stud-1', 976)])
    fireEvent.change(newStud(), { target: { value: '30' } })
    fireEvent.click(addButton())
    expect(stored()).toStrictEqual([found('stud-3', 464), found('stud-4', 960), guessed('stud-1', 976)])
  })

  it('starts from stud-1 when the only id in the list is not a stud number', () => {
    const { stored } = renderStuds([found('a', 464)])
    fireEvent.change(newStud(), { target: { value: '30' } })
    fireEvent.click(addButton())
    expect(stored()).toStrictEqual([found('a', 464), found('stud-1', 960)])
  })

  it('stores nothing the shape check refuses', () => {
    const { updateIn } = renderStuds([guessed('stud-1', -32)])
    fireEvent.click(tick(1))
    expect(updateIn).not.toHaveBeenCalled()
  })

  it('puts a new stud after one already at the same place', () => {
    const { stored } = renderStuds(four())
    fireEvent.change(newStud(), { target: { value: '14 1/2' } })
    fireEvent.click(addButton())
    expect(stored().slice(0, 2)).toStrictEqual([found('stud-1', 464), found('stud-5', 464)])
  })

  it('guesses as far as the end of the wall', () => {
    const { stored } = renderStuds([found('stud-1', 256)])
    fireEvent.click(guessButton())
    expect(stored().map((s) => s.x)).toEqual([256, 768, 1280, 1792, 2304])
  })

  it('shows which spacing is picked', () => {
    renderStuds([])
    const spacing = (name) => screen.getByRole('button', { name })
    expect(spacing('16 in')).toHaveAttribute('aria-pressed', 'true')
    expect(spacing('24 in')).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(spacing('24 in'))
    expect(spacing('16 in')).toHaveAttribute('aria-pressed', 'false')
    expect(spacing('24 in')).toHaveAttribute('aria-pressed', 'true')
  })

  it('goes back to the place from before when the field is emptied, and says it is not a length on leaving', () => {
    const { stored } = renderStuds(four())
    fireEvent.focus(place(2))
    fireEvent.change(place(2), { target: { value: '31' } })
    fireEvent.change(place(2), { target: { value: '' } })
    expect(stored()).toStrictEqual(four())
    fireEvent.blur(place(2))
    expect(within(card(2)).getByText('Enter a length')).toBeInTheDocument()
  })

  it('takes 0 as a place', () => {
    const { stored } = renderStuds(four())
    fireEvent.change(place(1), { target: { value: '0' } })
    expect(stored()[0]).toStrictEqual(found('stud-1', 0))
  })

  it('removes only that stud when two are at one place', () => {
    const { stored } = renderStuds([found('stud-1', 464), found('stud-2', 464)])
    fireEvent.click(screen.getByRole('button', { name: 'Remove stud 1' }))
    expect(stored()).toStrictEqual([found('stud-2', 464)])
  })

  it('stores a tick and a remove under no undo group, so each is a step of its own', () => {
    const { updateIn } = renderStuds(four())
    fireEvent.click(tick(2))
    expect(updateIn.mock.lastCall[3]).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: 'Remove stud 3' }))
    expect(updateIn.mock.lastCall[3]).toBeUndefined()
  })

  it('keeps a stud in its row while its place is typed, even past the next stud', () => {
    const { stored } = renderStuds(four())
    fireEvent.change(place(1), { target: { value: '50' } })
    expect(stored().map((s) => s.id)).toStrictEqual(['stud-1', 'stud-2', 'stud-3', 'stud-4'])
    expect(place(1)).toHaveValue('50')
  })

  it('keeps a half-typed place with its stud when a stud before it is removed', () => {
    renderStuds(four())
    fireEvent.change(place(3), { target: { value: '46 x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Remove stud 1' }))
    expect(place(2)).toHaveValue('46 x')
    expect(place(3)).toHaveValue('62.5')
  })

  it('adds on Enter only, not on another key', () => {
    const { updateIn } = renderStuds([])
    fireEvent.change(newStud(), { target: { value: '14' } })
    fireEvent.keyDown(newStud(), { key: 'Tab' })
    expect(updateIn).not.toHaveBeenCalled()
    expect(newStud()).toHaveValue('14')
  })

  it('adds a stud at 0 with the button', () => {
    const { stored } = renderStuds([])
    fireEvent.change(newStud(), { target: { value: '0' } })
    expect(addButton()).toBeEnabled()
    fireEvent.click(addButton())
    expect(stored()).toStrictEqual([found('stud-1', 0)])
  })

  it('does not call an empty new-stud field a mistake', () => {
    renderStuds([])
    fireEvent.focus(newStud())
    fireEvent.blur(newStud())
    expect(screen.queryByText('Enter a length')).not.toBeInTheDocument()
  })
})