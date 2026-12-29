// One flat drawing of a face of a board. Which face, which way round and where the marks
// are is tested in pieceViews.test.jsx: here it is how a drawing it gives is drawn.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { ThemeProvider } from '@mui/material/styles'

import PieceDrawing from './PieceDrawing.jsx'
import { pieceViews } from './pieceViews'
import { buildSteps } from './buildSteps'
import { joinery } from '../engine'
import { theme } from '../ui/theme.jsx'
import fixtures from '../engine/fixtures/assembly.json'

const inches = (n) => n * 32   // stored units are 1/32 in
const PLAN = joinery(fixtures.cases.find((c) => c.name.startsWith('Balanced at 72 x 96 x 24 in with drawers')).result)
const READY = fixtures.cases.filter((c) => c.result.ready)
// The drawings of the step of the board with this label, in the golden Balanced closet.
const viewsOf = (label) => pieceViews(PLAN)[buildSteps(PLAN).steps.findIndex((step) => step.label === label)]

// A drawing made by hand: a board 80 in long and 10 in wide, with nothing in it but what is given.
const view = (fields = {}) => ({
  id: 'board:under:back',
  title: 'Board 1, seen at its underside',
  length: inches(80),
  width: inches(10),
  ends: { left: 'left', right: 'right' },
  edges: { near: 'back edge', far: 'front edge' },
  marks: [],
  notes: ['Each distance is measured from its back edge.'],
  label: 'Board 1, seen at its underside: nothing.',
  ...fields,
})
const pocket = (id, along, across, line) => ({ id, kind: 'pocket', along: inches(along), across: inches(across), lines: [line] })
const socket = (along, across) => ({ id: 'socket', kind: 'socket', along: inches(along), across: inches(across), lines: ['40 in from the floor', '5 in from the back wall'] })

function draw(given) {
  const { container } = render(
    <ThemeProvider theme={theme}>
      <PieceDrawing view={given} />
    </ThemeProvider>,
  )
  const svg = container.querySelector('svg')
  const [, , wide, high] = svg.getAttribute('viewBox').split(' ').map(Number)
  const number = (element, name) => Number(element.getAttribute(name))
  return {
    container,
    svg,
    wide,
    high,
    words: () => [...svg.querySelectorAll('text')].map((text) => text.textContent),
    text: (words) => [...svg.querySelectorAll('text')].find((text) => text.textContent === words),
    // The pieces of the board, as [x, width], left to right.
    pieces: () => [...svg.querySelectorAll('g > rect.fill-canvas')].map((rect) => [number(rect, 'x'), number(rect, 'width')]),
    slots: () => [...svg.querySelectorAll('rect.fill-ink')].map((rect) => ({ x: number(rect, 'x'), middle: number(rect, 'y') + number(rect, 'height') / 2, wide: number(rect, 'width') })),
    rings: () => [...svg.querySelectorAll('circle.stroke-ink')].map((circle) => [number(circle, 'cx'), number(circle, 'cy')]),
    breaks: () => svg.querySelectorAll('polyline').length,
    number,
  }
}

afterEach(cleanup)

describe('PieceDrawing', () => {
  it('is a picture named by the label of the drawing, with its title over it and its notes under it', () => {
    const { container } = draw(view({ notes: ['First note.', 'Second note.'] }))
    expect(screen.getByRole('img', { name: 'Board 1, seen at its underside: nothing.' })).toBeInTheDocument()
    const figure = container.querySelector('figure')
    expect([...figure.children].map((each) => each.tagName.toLowerCase())).toEqual(['figcaption', 'svg', 'div', 'div'])
    expect([...figure.children].map((each) => (each.tagName === 'svg' ? 'svg' : each.textContent))).toEqual(['Board 1, seen at its underside', 'svg', 'First note.', 'Second note.'])
  })

  it('names the two ends over the corners of the board, and the two long edges over and under it', () => {
    const drawn = draw(view({ ends: { left: 'bottom', right: 'top' } }))
    expect(drawn.words()).toEqual(['bottom end', 'top end', 'front edge', 'back edge'])
    const [first] = drawn.pieces()
    const [lastX, lastWide] = drawn.pieces().at(-1)
    expect(drawn.number(drawn.text('bottom end'), 'x')).toBe(first[0])
    expect(drawn.text('bottom end')).toHaveAttribute('text-anchor', 'start')
    expect(drawn.number(drawn.text('top end'), 'x')).toBe(lastX + lastWide)
    expect(drawn.text('top end')).toHaveAttribute('text-anchor', 'end')
    // The edge that is measured from is under the board, and the other one over it.
    const top = drawn.number(drawn.svg.querySelector('rect.fill-canvas'), 'y')
    expect(drawn.number(drawn.text('front edge'), 'y')).toBeLessThan(top)
    expect(drawn.number(drawn.text('back edge'), 'y')).toBeGreaterThan(top + 160)
  })

  it('draws the board 160 high whatever its width, so the scale follows the width', () => {
    for (const width of [3.5, 10, 14, 24]) {
      // A board as long as it is wide and a quarter more, which is drawn whole.
      const drawn = draw(view({ width: inches(width), length: inches(width * 1.25) }))
      expect(drawn.pieces()).toHaveLength(1)
      const rect = drawn.svg.querySelector('rect.fill-canvas')
      expect(drawn.number(rect, 'height')).toBe(160)
      // At 160 / width for an inch, its length is 200.
      expect(drawn.number(rect, 'width')).toBeCloseTo(200, 6)
      cleanup()
    }
  })

  it('draws a short board whole, with no break', () => {
    const drawn = draw(view({ length: inches(12) }))
    expect(drawn.pieces()).toHaveLength(1)
    expect(drawn.breaks()).toBe(0)
    // 12 in at 16 for an inch, in the middle of a drawing that is at least 320 wide.
    expect(drawn.pieces()[0]).toEqual([(320 - 192) / 2, 192])
    expect(drawn.wide).toBe(320)
  })

  it('draws a long board as its two ends, with a break on the inner side of each', () => {
    const drawn = draw(view())
    // Each end is 7 1/2 in of the board: 120 wide. A gap is between them.
    expect(drawn.pieces().map((each) => each[1])).toEqual([120, 120])
    expect(drawn.pieces()[1][0] - (drawn.pieces()[0][0] + 120)).toBeGreaterThan(0)
    expect(drawn.breaks()).toBe(2)
    // The outer side of each end is a straight line: the end of the board.
    const upright = [...drawn.svg.querySelectorAll('line')].filter((line) => line.getAttribute('x1') === line.getAttribute('x2')).map((line) => drawn.number(line, 'x1'))
    expect(upright).toEqual([drawn.pieces()[0][0], drawn.pieces()[1][0] + 120])
  })

  it('draws a pocket hole as a slot just inside the end it is at, at its height from the bottom edge, with its distance beside it', () => {
    const drawn = draw(view({ marks: [pocket('a', 0, 1, '1 in'), pocket('b', 0, 7.5, '7 1/2 in'), pocket('c', 80, 2, '2 in')] }))
    const [left, right] = drawn.pieces()
    const bottom = drawn.number(drawn.svg.querySelector('rect.fill-canvas'), 'y') + 160
    const [a, b, c] = drawn.slots()
    // 16 for an inch: 1 in and 7 1/2 in up from the bottom edge.
    expect(a.middle).toBe(bottom - 16)
    expect(b.middle).toBe(bottom - 120)
    expect(c.middle).toBe(bottom - 32)
    // The two at the left end are inside the left edge, and the one at the right end inside the right edge.
    expect(a.x).toBeGreaterThan(left[0])
    expect(a.x + a.wide).toBeLessThan(left[0] + 40)
    expect(b.x).toBe(a.x)
    expect(c.x + c.wide).toBeLessThan(right[0] + right[1])
    expect(c.x).toBeGreaterThan(right[0] + right[1] - 40)
    // Its distance is on the side of the slot where the board is, at the same height.
    expect(drawn.number(drawn.text('1 in'), 'x')).toBeGreaterThan(a.x + a.wide)
    expect(drawn.text('1 in')).toHaveAttribute('text-anchor', 'start')
    expect(drawn.number(drawn.text('7 1/2 in'), 'y')).toBe(b.middle)
    expect(drawn.number(drawn.text('2 in'), 'x')).toBeLessThan(c.x)
    expect(drawn.text('2 in')).toHaveAttribute('text-anchor', 'end')
  })

  it('draws a socket as a ring where it goes, in the one stretch around it, with its words inside that stretch', () => {
    const drawn = draw(view({ marks: [socket(40, 8)] }))
    // Neither end of the board is drawn: the stretch is cut off at both sides.
    expect(drawn.pieces()).toHaveLength(1)
    expect(drawn.breaks()).toBe(2)
    const [x, width] = drawn.pieces()[0]
    const bottom = drawn.number(drawn.svg.querySelector('rect.fill-canvas'), 'y') + 160
    // 40 in is the middle of the stretch from 30 in to 50 in, and 8 in up is 128 up.
    expect(drawn.rings()).toEqual([[x + width / 2, bottom - 128]])
    for (const words of ['40 in from the floor', '5 in from the back wall']) {
      const text = drawn.text(words)
      expect(text).toHaveAttribute('text-anchor', 'middle')
      const half = (words.length * 13 * 0.5) / 2
      expect(drawn.number(text, 'x') - half).toBeGreaterThanOrEqual(x)
      expect(drawn.number(text, 'x') + half).toBeLessThanOrEqual(x + width)
    }
  })

  it('puts the words of a socket under it when it is in the upper half of the board, and over it in the lower half', () => {
    const upper = draw(view({ marks: [socket(40, 8)] }))
    const [, ringY] = upper.rings()[0]
    expect(upper.number(upper.text('40 in from the floor'), 'y')).toBeGreaterThan(ringY)
    expect(upper.number(upper.text('5 in from the back wall'), 'y')).toBeGreaterThan(upper.number(upper.text('40 in from the floor'), 'y'))
    cleanup()
    const lower = draw(view({ marks: [socket(40, 2)] }))
    const [, lowY] = lower.rings()[0]
    expect(lower.number(lower.text('5 in from the back wall'), 'y')).toBeLessThan(lowY)
    expect(lower.number(lower.text('40 in from the floor'), 'y')).toBeLessThan(lower.number(lower.text('5 in from the back wall'), 'y'))
  })

  it('keeps the words of a socket near an end of the board inside the board', () => {
    const drawn = draw(view({ marks: [socket(79, 8)] }))
    const [x, width] = drawn.pieces().at(-1)
    const text = drawn.text('5 in from the back wall')
    const half = ('5 in from the back wall'.length * 13 * 0.5) / 2
    expect(drawn.number(text, 'x') + half).toBeLessThanOrEqual(x + width)
    // The ring is still where the socket goes: 1 in from the right end.
    expect(drawn.rings()[0][0]).toBe(x + width - 16)
  })

  it('puts the names of the ends side by side over the middle of a board too narrow for them at its corners', () => {
    const drawn = draw(view({ length: inches(8), ends: { left: 'top', right: 'bottom' } }))
    // 8 in at 16 for an inch is 128 wide.
    expect(drawn.pieces()[0][1]).toBe(128)
    expect(drawn.text('top end')).toHaveAttribute('text-anchor', 'end')
    expect(drawn.text('bottom end')).toHaveAttribute('text-anchor', 'start')
    expect(drawn.number(drawn.text('top end'), 'x')).toBeLessThan(drawn.wide / 2)
    expect(drawn.number(drawn.text('bottom end'), 'x')).toBeGreaterThan(drawn.wide / 2)
  })

  it('keeps everything it draws inside the picture, for every drawing of every golden plan', () => {
    for (const c of READY) {
      for (const views of pieceViews(joinery(c.result))) {
        for (const each of views) {
          const drawn = draw(each)
          for (const [x, width] of drawn.pieces()) {
            expect(x, each.title).toBeGreaterThanOrEqual(0)
            expect(x + width).toBeLessThanOrEqual(drawn.wide)
          }
          for (const slot of drawn.slots()) {
            expect(slot.x).toBeGreaterThanOrEqual(0)
            expect(slot.x + slot.wide).toBeLessThanOrEqual(drawn.wide)
          }
          for (const text of drawn.svg.querySelectorAll('text')) {
            const half = (text.textContent.length * 13 * 0.5) / 2
            const x = drawn.number(text, 'x')
            const anchor = text.getAttribute('text-anchor')
            const [from, to] = anchor === 'middle' ? [x - half, x + half] : anchor === 'end' ? [x - half * 2, x] : [x, x + half * 2]
            expect(from, `${each.title}: ${text.textContent}`).toBeGreaterThanOrEqual(0)
            expect(to, `${each.title}: ${text.textContent}`).toBeLessThanOrEqual(drawn.wide)
            expect(drawn.number(text, 'y')).toBeGreaterThan(0)
            expect(drawn.number(text, 'y')).toBeLessThan(drawn.high)
          }
          expect(drawn.slots().length + drawn.rings().length).toBe(each.marks.length)
          cleanup()
        }
      }
    }
  })

  it('draws the golden shelf whole with its six holes, and a golden panel with its socket', () => {
    const shelf = draw(viewsOf('Shelf 1')[0])
    expect(shelf.pieces()).toHaveLength(1)
    expect(shelf.slots()).toHaveLength(6)
    expect(shelf.words()).toEqual(['left end', 'right end', 'front edge', 'back edge', '1 in', '7 in', '13 in', '1 in', '7 in', '13 in'])
    cleanup()
    const panel = draw(viewsOf('Rod 1')[0])
    expect(panel.rings()).toHaveLength(1)
    // Its top end is drawn, and its bottom end is named with an arrow toward it.
    expect(panel.words()).toEqual(['\u2190 bottom end', 'top end', 'front edge', 'back edge', '80 1/2 in from the floor', '11 in from the back wall'])
    expect(panel.pieces()).toHaveLength(1)
    expect(panel.breaks()).toBe(1)
  })

  it('names an end that is not drawn with an arrow toward it, and an end that is drawn without one', () => {
    const middle = draw(view({ marks: [socket(40, 8)], ends: { left: 'top', right: 'bottom' } }))
    expect(middle.words().slice(0, 2)).toEqual(['\u2190 top end', 'bottom end \u2192'])
    cleanup()
    const atLeft = draw(view({ marks: [socket(3, 8)], ends: { left: 'top', right: 'bottom' } }))
    expect(atLeft.words().slice(0, 2)).toEqual(['top end', 'bottom end \u2192'])
    cleanup()
    expect(draw(view()).words().slice(0, 2)).toEqual(['left end', 'right end'])
  })

  it('is drawn one unit to a pixel where there is room, and smaller only where the page is narrower', () => {
    for (const given of [view(), view({ marks: [socket(40, 8)] }), view({ length: inches(12) }), viewsOf('Rod 1')[0]]) {
      const drawn = draw(given)
      expect(drawn.svg.style.width).toBe(`${drawn.wide}px`)
      expect(drawn.svg.getAttribute('class')).toMatch(/\bmax-w-full\b/)
      expect(drawn.svg.getAttribute('class').split(' ')).not.toContain('w-full')
      cleanup()
    }
  })

  it('is never much wider than a phone: 360 at most, for every drawing of every golden plan', () => {
    for (const c of READY) {
      for (const views of pieceViews(joinery(c.result))) {
        for (const each of views) {
          expect(draw(each).wide, each.title).toBeLessThanOrEqual(360)
          cleanup()
        }
      }
    }
  })

  it('puts the distances beyond the ends of a short board that is drilled at both ends, where they cannot run into each other', () => {
    // A divider 11 1/4 in long and 13 1/2 in wide, as the editor makes one under a shelf.
    const marks = [
      pocket('a', 0, 1, '1 in'), pocket('b', 0, 6.75, '6 3/4 in'), pocket('c', 0, 12.5, '12 1/2 in'),
      pocket('d', 11.25, 1, '1 in'), pocket('e', 11.25, 6.75, '6 3/4 in'), pocket('f', 11.25, 12.5, '12 1/2 in'),
    ]
    const drawn = draw(view({ length: inches(11.25), width: inches(13.5), marks }))
    const [[x, width]] = drawn.pieces()
    const texts = [...drawn.svg.querySelectorAll('text')].filter((text) => / in$/.test(text.textContent))
    expect(texts).toHaveLength(6)
    for (const text of texts.slice(0, 3)) {
      expect(text).toHaveAttribute('text-anchor', 'end')
      expect(drawn.number(text, 'x')).toBeLessThan(x)
    }
    for (const text of texts.slice(3)) {
      expect(text).toHaveAttribute('text-anchor', 'start')
      expect(drawn.number(text, 'x')).toBeGreaterThan(x + width)
    }
    // The picture is wide enough for them, and the slots are still inside the board.
    expect(drawn.number(texts[2], 'x') - '12 1/2 in'.length * 6.5).toBeGreaterThanOrEqual(0)
    expect(drawn.number(texts[5], 'x') + '12 1/2 in'.length * 6.5).toBeLessThanOrEqual(drawn.wide)
    for (const slot of drawn.slots()) {
      expect(slot.x).toBeGreaterThanOrEqual(x)
      expect(slot.x + slot.wide).toBeLessThanOrEqual(x + width)
    }
  })

  it('keeps the distances inside a board that has room for both, or that is drilled at one end only', () => {
    // The golden shelf: 17 1/2 in long, drilled at both ends.
    const shelf = draw(viewsOf('Shelf 1')[0])
    const [[x, width]] = shelf.pieces()
    for (const text of [...shelf.svg.querySelectorAll('text')].filter((each) => / in$/.test(each.textContent))) {
      expect(shelf.number(text, 'x')).toBeGreaterThan(x)
      expect(shelf.number(text, 'x')).toBeLessThan(x + width)
    }
    cleanup()
    // A short board drilled at one end has nothing for its distances to run into.
    const one = draw(view({ length: inches(8), marks: [pocket('a', 0, 5, '5 in')] }))
    expect(one.number(one.text('5 in'), 'x')).toBeGreaterThan(one.pieces()[0][0])
  })

  it('draws no two lots of words over each other, in any drawing of any golden plan or of a short divider', () => {
    // Where a line of words is, by the width the drawing itself reckons with.
    const boxOf = (drawn, text) => {
      const wide = text.textContent.length * 6.5
      const x = drawn.number(text, 'x')
      const anchor = text.getAttribute('text-anchor')
      const from = anchor === 'middle' ? x - wide / 2 : anchor === 'end' ? x - wide : x
      const baseline = text.getAttribute('dominant-baseline') === 'central'
      const y = drawn.number(text, 'y')
      return { from, to: from + wide, top: baseline ? y - 6.5 : y - 11, bottom: baseline ? y + 6.5 : y + 3 }
    }
    const short = view({
      length: inches(9),
      width: inches(13.5),
      marks: [pocket('a', 0, 1, '1 in'), pocket('b', 0, 6.75, '6 3/4 in'), pocket('c', 0, 12.5, '12 1/2 in'), pocket('d', 9, 1, '1 in'), pocket('e', 9, 6.75, '6 3/4 in'), pocket('f', 9, 12.5, '12 1/2 in')],
    })
    // One drawing is left out: the panel of the golden plan with two boards on its top.
    // The engine has it drilled at its top for each of the two, at places that are the
    // same or nearly so, and the drawing shows every one of those holes. That is what the
    // 'seam' note on its step says is not solved yet.
    const seam = (c, each) => c.name.startsWith('Balanced with the top shelf cut in two over a panel') && each.id === 'panel-1:left:back'
    const golden = READY.flatMap((c) => pieceViews(joinery(c.result)).flat().map((each) => ({ c, each })))
    expect(golden.filter(({ c, each }) => seam(c, each)).map(({ each }) => each.marks.map((mark) => mark.lines[0]))).toEqual([['1 in', '7 in', '13 in', '1 in', '6 in', '11 in']])
    const all = [short, ...golden.filter(({ c, each }) => !seam(c, each)).map(({ each }) => each)]
    for (const each of all) {
      const drawn = draw(each)
      const boxes = [...drawn.svg.querySelectorAll('text')].map((text) => ({ words: text.textContent, ...boxOf(drawn, text) }))
      boxes.forEach((a, i) => {
        for (const b of boxes.slice(i + 1)) {
          const apart = a.to <= b.from || b.to <= a.from || a.bottom <= b.top || b.bottom <= a.top
          expect(apart, `${each.title}: "${a.words}" and "${b.words}"`).toBe(true)
        }
      })
      cleanup()
    }
  })

  it('puts the words of a socket in the middle of a stretch that is narrower than they are', () => {
    // 1 in from the right end of a board 4 in wide: the stretch is 5 in of it, 200 wide.
    const long = { id: 'socket', kind: 'socket', along: inches(79), across: inches(3), lines: ['11 11/32 in from the back wall, more or less', '80 in from the floor'] }
    const drawn = draw(view({ width: inches(4), marks: [long] }))
    const [x, width] = drawn.pieces()[0]
    expect(width).toBe(200)
    expect(drawn.number(drawn.text(long.lines[0]), 'x')).toBe(x + 100)
    expect(drawn.number(drawn.text(long.lines[1]), 'x')).toBe(x + 100)
  })

  it('prints no warning while it draws', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    draw(view({ marks: [pocket('a', 0, 1, '1 in'), socket(40, 8)] }))
    expect(error).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    error.mockRestore()
    warn.mockRestore()
  })
})