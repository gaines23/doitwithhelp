import { describe, expect, it } from 'vitest'
import { STUD_SPACINGS, withGuessedStuds } from './studs.jsx'
import { validateZone } from '../schema.js'
import fixtures from '../fixtures/studs.json'

// A copy frozen all the way down, so a function that writes to what it is given throws.
function frozen(x) {
  const copy = structuredClone(x)
  const freeze = (o) => {
    if (o === null || typeof o !== 'object') return
    Object.values(o).forEach(freeze)
    Object.freeze(o)
  }
  freeze(copy)
  return copy
}

const cases = fixtures.withGuessedStuds
const guess = (c, studs = c.studs) => withGuessedStuds(studs, c.length, c.spacing)

describe('withGuessedStuds: golden cases', () => {
  for (const c of cases) {
    it(c.name, () => {
      expect(guess(c)).toStrictEqual(c.result)
    })
  }
})

describe('withGuessedStuds', () => {
  it('never changes the list it is given', () => {
    for (const c of cases) {
      expect(guess(c, frozen(c.studs)), c.name).toStrictEqual(c.result)
    }
  })

  it('returns its own result when the guess is made again from it', () => {
    for (const c of cases) {
      const once = guess(c)
      expect(guess(c, once), c.name).toBe(once)
    }
  })

  it('gives a list that passes the zone shape check when the list it was given passes it', () => {
    for (const c of cases) {
      if (validateZone({ studs: { back: c.studs } }).length > 0) continue
      expect(validateZone({ studs: { back: guess(c) } }), c.name).toEqual([])
    }
  })

  it('returns the found studs themselves, not copies', () => {
    const found = { id: 'stud-1', x: 464, source: 'measured' }
    const result = withGuessedStuds([found], 2304, 512)
    expect(result).toHaveLength(4)
    expect(result[0]).toBe(found)
  })

  it('returns the same list when there is nothing to guess from', () => {
    const none = [{ id: 'stud-1', x: 464, source: 'estimated' }]
    const one = [{ id: 'stud-1', x: 464, source: 'measured' }]
    expect(withGuessedStuds(none, 2304, 512)).toBe(none)
    expect(withGuessedStuds(one, null, 512)).toBe(one)
    expect(withGuessedStuds(one, undefined, 512)).toBe(one)
    expect(withGuessedStuds(one, 2304, 0)).toBe(one)
    expect(withGuessedStuds(one, 2304, undefined)).toBe(one)
    expect(withGuessedStuds(one, 2304)).toBe(one)
  })

  it('reads a missing list as no studs', () => {
    expect(withGuessedStuds(undefined, 2304, 512)).toEqual([])
    expect(withGuessedStuds(null, 2304, 512)).toEqual([])
    expect(withGuessedStuds()).toEqual([])
  })

  it('returns the same list when the new guesses are the ones it already holds', () => {
    const one = [{ id: 'stud-1', x: 464, source: 'measured' }]
    expect(withGuessedStuds(one, 512, 512)).toBe(one)
    const guessed = withGuessedStuds(one, 2304, 512)
    expect(guessed).not.toBe(one)
    expect(withGuessedStuds(guessed, 2304, 512)).toBe(guessed)
    expect(withGuessedStuds(guessed, 2304, 768)).not.toBe(guessed)
  })
})

describe('STUD_SPACINGS', () => {
  it('offers 16 and 24 inches', () => {
    expect(STUD_SPACINGS).toEqual([16, 24])
  })
})