// How a saw cut and a leftover piece are worded. The sheets are the engine's own golden
// plans, so these tests break if the plan's cuts and their sentences drift apart.
import { describe, it, expect } from 'vitest'
import { cutTexts, offcutTexts } from './cutText'
import fixtures from '../../engine/fixtures/sheets.json'

const NBSP = ' '
const sheetsOf = (start) => fixtures.cases.find((c) => c.name.startsWith(start)).result.sheets
// The sentences with ordinary spaces, to read them easily.
const plain = (texts) => texts.map((text) => text.replaceAll(NBSP, ' '))

describe('cutTexts', () => {
  it('words the cuts of a closet\'s two sheets, in the order to make them', () => {
    const [first, second] = sheetsOf('ten boards on two sheets')
    expect(plain(cutTexts(first))).toEqual([
      'Rip the sheet at 14 in: strip A.',
      'Rip the rest of the sheet at 14 in: strip B.',
      'Rip the rest of the sheet at 14 in: strip C.',
      'Rip the rest of the sheet at 3 1/2 in: strip D.',
      'Crosscut strip A at 83 1/4 in: Panel 1.',
      'Crosscut strip B at 83 1/4 in: Panel 2.',
      'Crosscut strip C at 72 in: Shelf 5.',
      'Crosscut the rest of strip C at 21 3/4 in: Shelf 6.',
      'Crosscut strip D at 18 3/4 in: Toe kick 1.',
    ])
    expect(plain(cutTexts(second))).toEqual([
      'Rip the sheet at 14 in: strip E.',
      'Rip the rest of the sheet at 14 in: strip F.',
      'Crosscut strip E at 21 3/4 in: Shelf 7.',
      'Crosscut the rest of strip E at 18 3/4 in: Shelf 1.',
      'Crosscut the rest of strip E at 18 3/4 in: Shelf 2.',
      'Crosscut the rest of strip E at 18 3/4 in: Shelf 3.',
      'Crosscut strip F at 18 3/4 in: Shelf 4.',
    ])
  })

  it('keeps a size, a name and a strip\'s letter from breaking across lines', () => {
    const [first] = sheetsOf('ten boards on two sheets')
    const texts = cutTexts(first)
    expect(texts[0]).toBe(`Rip the sheet at 14${NBSP}in: strip${NBSP}A.`)
    expect(texts[4]).toBe(`Crosscut strip${NBSP}A at 83${NBSP}1/4${NBSP}in: Panel${NBSP}1.`)
    expect(texts[8]).toContain(`Toe${NBSP}kick${NBSP}1`)
  })

  it('names the piece a cut leaves when no other cut gives it', () => {
    const [sheet] = sheetsOf('two boards that fill a strip to the end')
    expect(plain(cutTexts(sheet))).toEqual([
      'Rip the sheet at 14 in: strip A.',
      'Crosscut strip A at 62 1/2 in: Shelf 1. What is left is Shelf 2.',
    ])
  })

  it('names the strip a rip leaves when that strip gets no rip of its own', () => {
    const [sheet] = sheetsOf('boards 15 29/32 in deep')
    expect(plain(cutTexts(sheet)).slice(0, 2)).toEqual([
      'Rip the sheet at 15 29/32 in: strip A.',
      'Rip the rest of the sheet at 15 29/32 in: strip B. What is left is strip C.',
    ])
  })

  it('says a rip gives a board when the board is as long as the sheet', () => {
    const [sheet] = sheetsOf('two boards as long as the sheet')
    expect(plain(cutTexts(sheet))).toEqual(['Rip the sheet at 25 in: Shelf 1. What is left is Shelf 2.'])
  })

  it('calls the pieces the sheet\'s when the sheet is never ripped', () => {
    const [sheet] = sheetsOf('two boards as wide as the sheet')
    expect(plain(cutTexts(sheet))).toEqual([
      'Crosscut the sheet at 31 1/4 in: Panel 1.',
      'Crosscut the rest of the sheet at 31 1/4 in: Panel 2.',
    ])
  })

  it('gives no sentence for a sheet that is one board', () => {
    const [sheet] = sheetsOf('a board as wide and as long as the sheet')
    expect(sheet.cuts).toEqual([])
    expect(cutTexts(sheet)).toEqual([])
  })

  it('gives one whole sentence for every cut of every golden plan', () => {
    let cuts = 0
    for (const c of fixtures.cases) {
      for (const sheet of c.result.sheets) {
        const texts = plain(cutTexts(sheet))
        expect(texts, c.name).toHaveLength(sheet.cuts.length)
        for (const text of texts) {
          expect(text, c.name).toMatch(/^(Rip|Crosscut) .+ at .+ in: .+\.$/)
          expect(text, c.name).not.toMatch(/undefined|null|NaN/)
        }
        cuts += texts.length
      }
    }
    expect(cuts).toBeGreaterThan(100)
  })
})

describe('offcutTexts', () => {
  it('gives each leftover piece as width x length, in the order the cuts leave them', () => {
    const [first, second] = sheetsOf('ten boards on two sheets')
    expect(plain(offcutTexts(first))).toEqual(['2 x 96 in', '14 x 12 5/8 in', '14 x 12 5/8 in', '14 x 2 in', '3 1/2 x 77 1/8 in'])
    expect(plain(offcutTexts(second))).toEqual(['19 3/4 x 96 in', '14 x 17 1/2 in', '14 x 77 1/8 in'])
  })

  it('keeps each size on one line', () => {
    const [first] = sheetsOf('ten boards on two sheets')
    expect(offcutTexts(first)[1]).toBe(`14${NBSP}x${NBSP}12${NBSP}5/8${NBSP}in`)
  })

  it('gives nothing for a sheet with nothing left', () => {
    const [sheet] = sheetsOf('a board as wide and as long as the sheet')
    expect(offcutTexts(sheet)).toEqual([])
  })
})
