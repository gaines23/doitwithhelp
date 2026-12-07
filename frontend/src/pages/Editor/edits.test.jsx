// The edit functions on their own: parts in, parts out. All lengths are in 1/32 inch.
import { describe, expect, it } from 'vitest'

import {
  BOARD_T, addDrawer, addRod, addShelf, canSplit, duplicate, flip, movePanel, moveY, removePart, split,
} from './edits.jsx'
import { sections } from '../../engine'
import fixtures from '../../engine/fixtures/balanced.json'

// The Balanced layout at 72 x 96 x 24 in with drawers: a tower between two hanging sections.
const balanced = fixtures.cases[0].parts
const W = 72 * 32
const H = 96 * 32
const [left, tower, right] = sections(balanced, W, BOARD_T)

const inches = (n) => n * 32
const byId = (parts, id) => parts.find((p) => p.id === id)
// The parts in `after` that are not in `before`, by id.
const added = (before, after) => after.filter((p) => !before.some((q) => q.id === p.id))

describe('flip', () => {
  it('gives back the same parts when done twice', () => {
    expect(flip(flip(balanced, W), W)).toEqual(balanced)
  })

  it('mirrors a panel by its left face, taking off the board thickness', () => {
    const panel = byId(flip(balanced, W), 'panel-1')
    expect(panel.x).toBe(W - inches(30) - BOARD_T)
  })

  it('swaps the ends of a rod', () => {
    const rod = byId(flip(balanced, W), 'rod-1')
    expect([rod.x0, rod.x1]).toEqual([inches(42), inches(72)])
  })

  it('leaves the parts it was given unchanged', () => {
    const before = JSON.stringify(balanced)
    flip(balanced, W)
    expect(JSON.stringify(balanced)).toBe(before)
  })
})

describe('moveY', () => {
  it('moves a shelf to the height asked for', () => {
    expect(byId(moveY(balanced, 'shelf-3', inches(62), H), 'shelf-3').y).toBe(inches(62))
  })

  it('stops a shelf at 4 in and at the ceiling', () => {
    expect(byId(moveY(balanced, 'shelf-3', 0, H), 'shelf-3').y).toBe(inches(4))
    expect(byId(moveY(balanced, 'shelf-3', inches(200), H), 'shelf-3').y).toBe(H)
  })

  it('stops a rod at 30 in', () => {
    expect(byId(moveY(balanced, 'rod-3', 0, H), 'rod-3').y).toBe(inches(30))
  })

  it('returns the same array when nothing moves, so no undo step is added', () => {
    expect(moveY(balanced, 'rod-3', inches(68), H)).toBe(balanced)   // already there
    expect(moveY(balanced, 'drawer-1', inches(20), H)).toBe(balanced)   // drawers do not move
    expect(moveY(balanced, 'nothing', inches(20), H)).toBe(balanced)
  })

  it('moves both halves of a split shelf and the divider on the seam together', () => {
    const halves = split(balanced, 'shelf-2', 'side', H)
    for (const id of ['shelf-2', 'shelf-6']) {
      const moved = moveY(halves, id, inches(52), H)
      expect(byId(moved, 'shelf-2').y).toBe(inches(52))
      expect(byId(moved, 'shelf-6').y).toBe(inches(52))
      expect(byId(moved, 'divider-1').y0).toBe(inches(52))
    }
  })

  it('moves a shelf that is not split on its own', () => {
    const halves = split(balanced, 'shelf-2', 'side', H)
    const moved = moveY(halves, 'shelf-3', inches(62), H)
    expect(moved.filter((p, i) => p !== halves[i]).map((p) => p.id)).toEqual(['shelf-3'])
  })

  it("leaves a drawer's divider where it is when a shelf moves", () => {
    const withDivider = split(balanced, 'drawer-1', 'side', H)
    const moved = moveY(withDivider, 'shelf-1', inches(38), H)
    expect(byId(moved, 'divider-1')).toBe(byId(withDivider, 'divider-1'))
  })
})

describe('removePart', () => {
  it('removes a shelf, rod or drawer', () => {
    for (const id of ['shelf-2', 'rod-1', 'drawer-3']) {
      const after = removePart(balanced, id)
      expect(after).toHaveLength(balanced.length - 1)
      expect(byId(after, id)).toBeUndefined()
    }
  })

  it('returns the same array for a panel, a toe kick or an id that is not there', () => {
    expect(removePart(balanced, 'panel-1')).toBe(balanced)
    expect(removePart(balanced, 'kick-1')).toBe(balanced)
    expect(removePart(balanced, 'nothing')).toBe(balanced)
  })
})

describe('addShelf', () => {
  it('goes just under the clothes in a hanging section', () => {
    expect(byId(addShelf(balanced, right, H).parts, 'shelf-6').y).toBe(inches(36))
    expect(byId(addShelf(balanced, left, H).parts, 'shelf-6').y).toBe(inches(8))
  })

  it('goes in the middle of the largest gap between the shelves already there', () => {
    const { parts, id } = addShelf(balanced, tower, H)
    expect(id).toBe('shelf-6')
    expect(byId(parts, id)).toEqual({
      id: 'shelf-6', type: 'shelf', x0: tower.x0, x1: tower.x1, y: inches(42), z: 0, d: inches(14), contents: 'folded',
    })
  })

  it('halves the largest gap left each time', () => {
    let parts = balanced
    const heights = []
    for (let i = 0; i < 3; i++) {
      const out = addShelf(parts, tower, H)
      heights.push(byId(out.parts, out.id).y / 32)
      parts = out.parts
    }
    expect(heights).toEqual([42, 54, 66])
  })

  it('goes where a top shelf would in a design with no parts', () => {
    const { parts, id } = addShelf([], { x0: 0, x1: W }, H)
    expect(parts).toEqual([
      { id: 'shelf-1', type: 'shelf', x0: 0, x1: W, y: inches(84), z: 0, d: inches(14), contents: 'folded' },
    ])
    expect(id).toBe('shelf-1')
  })

  it('gives the new shelf an id one past the highest in use', () => {
    const without = removePart(balanced, 'shelf-2')
    expect(addShelf(without, tower, H).id).toBe('shelf-6')
  })

  it('puts a second shelf under a rod below the first, not on top of it', () => {
    // The first goes to the whole inch just under the clothes, a little above the limit.
    const first = addShelf(balanced, right, H)
    const second = addShelf(first.parts, right, H)
    expect(byId(first.parts, first.id).y).toBe(inches(36))
    expect(byId(second.parts, second.id).y).toBe(inches(18))
  })

  it('never puts two shelves at one height, and returns the same parts and no id when no gap is left to halve', () => {
    let parts = balanced
    let refused = false
    // 40 tries is more than a shelf every inch under 36 in. A fixed count, so this can't hang.
    for (let i = 0; i < 40 && !refused; i++) {
      const out = addShelf(parts, right, H)
      refused = out.id === null
      if (refused) expect(out.parts).toBe(parts)
      parts = out.parts
    }
    expect(refused).toBe(true)
    const heights = added(balanced, parts).map((p) => p.y)
    expect(new Set(heights).size).toBe(heights.length)
    expect(heights.length).toBeGreaterThan(5)
  })
})

describe('addRod', () => {
  it('takes the first usual height that is clear of the rods already there', () => {
    let parts = balanced
    const heights = []
    for (let i = 0; i < 3; i++) {
      const out = addRod(parts, left, H)
      heights.push(byId(out.parts, out.id).y / 32)
      parts = out.parts
    }
    expect(heights).toEqual([66, 54, 60])
  })

  it('returns the same parts and no id once every usual height has a rod, so none land on another', () => {
    let parts = balanced
    for (let i = 0; i < 3; i++) parts = addRod(parts, left, H).parts
    expect(addRod(parts, left, H)).toEqual({ parts, id: null })
    expect(addRod(parts, left, H).parts).toBe(parts)
    expect(duplicate(parts, 'rod-1', H)).toEqual({ parts, id: null })
  })

  it('still puts a rod at the height asked for', () => {
    const { parts, id } = addRod(balanced, left, H, inches(50))
    expect(byId(parts, id).y).toBe(inches(50))
  })

  it('goes just under the top shelf when that height is free', () => {
    const { parts, id } = addRod(balanced, right, H)
    expect(byId(parts, id)).toEqual({
      id: 'rod-4', type: 'rod', x0: right.x0, x1: right.x1, y: inches(80.5), z: inches(11), contents: 'mixed',
    })
  })
})

describe('addDrawer', () => {
  it('starts a stack on a new toe kick', () => {
    const { parts, id } = addDrawer(balanced, right, H)
    expect(added(balanced, parts)).toEqual([
      { id: 'kick-2', type: 'kick', x0: right.x0, x1: right.x1, h: inches(3.5), z: inches(11.625) },
      { id: 'drawer-4', type: 'drawer', x0: right.x0, x1: right.x1, y0: inches(3.5), h: 338, z: 0, d: inches(14), contents: 'folded' },
    ])
    expect(id).toBe('drawer-4')
  })

  it('goes on top of the drawers already there, at the height of the top one', () => {
    const { parts, id } = addDrawer(balanced, tower, H)
    const top = byId(balanced, 'drawer-3')
    expect(byId(parts, id)).toMatchObject({ y0: top.y0 + top.h, h: top.h })
    expect(added(balanced, parts)).toHaveLength(1)   // no second kick
  })

  it('moves a shelf in its way up to sit on it', () => {
    const { parts, id } = addDrawer(balanced, tower, H)
    const drawer = byId(parts, id)
    expect(byId(parts, 'shelf-1').y).toBe(drawer.y0 + drawer.h + BOARD_T)
    expect(byId(parts, 'shelf-2')).toBe(byId(balanced, 'shelf-2'))   // clear of it: untouched
  })

  it('returns the same parts and no id when the drawer would not fit under the top', () => {
    let parts = balanced
    let count = 0
    for (;;) {
      const out = addDrawer(parts, right, H)
      if (out.id === null) {
        expect(out.parts).toBe(parts)
        break
      }
      parts = out.parts
      count++
    }
    expect(count).toBe(7)
  })
})

describe('duplicate', () => {
  it("copies a shelf's depth and contents to where a new shelf would go", () => {
    const parts = balanced.map((p) => (p.id === 'shelf-2' ? { ...p, contents: 'shoes', d: 400 } : p))
    const out = duplicate(parts, 'shelf-2', H)
    expect(byId(out.parts, out.id)).toEqual({
      id: 'shelf-6', type: 'shelf', x0: tower.x0, x1: tower.x1, y: inches(42), z: 0, d: 400, contents: 'shoes',
    })
  })

  it("copies a rod's contents", () => {
    const parts = balanced.map((p) => (p.id === 'rod-2' ? { ...p, contents: 'short' } : p))
    const out = duplicate(parts, 'rod-2', H)
    expect(byId(out.parts, out.id)).toMatchObject({ id: 'rod-4', y: inches(66), contents: 'short' })
  })

  it('puts a copy of a drawer on top of its stack', () => {
    const out = duplicate(balanced, 'drawer-1', H)
    const top = byId(balanced, 'drawer-3')
    expect(byId(out.parts, out.id)).toMatchObject({ id: 'drawer-4', y0: top.y0 + top.h })
  })

  it('returns the same parts and no id for a panel or an id that is not there', () => {
    expect(duplicate(balanced, 'panel-1', H)).toEqual({ parts: balanced, id: null })
    expect(duplicate(balanced, 'nothing', H)).toEqual({ parts: balanced, id: null })
  })
})

describe('movePanel', () => {
  it('takes along the parts that end at its faces, and no others', () => {
    const moved = movePanel(balanced, 'panel-1', inches(26), W)
    expect(byId(moved, 'panel-1').x).toBe(inches(26))
    // Left of the panel: the rods end at its left face.
    expect(byId(moved, 'rod-1').x1).toBe(inches(26))
    expect(byId(moved, 'rod-2').x1).toBe(inches(26))
    // Right of it: the tower's parts start at its right face.
    for (const id of ['shelf-1', 'shelf-4', 'kick-1', 'drawer-1', 'drawer-3']) {
      expect(byId(moved, id).x0).toBe(inches(26) + BOARD_T)
      expect(byId(moved, id).x1).toBe(tower.x1)
    }
    // The top shelf, the other panel and the far rod are the same objects as before.
    for (const id of ['shelf-5', 'panel-2', 'rod-3']) {
      expect(byId(moved, id)).toBe(byId(balanced, id))
    }
  })

  it('stops 8 in from a wall and from the next panel', () => {
    expect(byId(movePanel(balanced, 'panel-1', 0, W), 'panel-1').x).toBe(inches(8))
    expect(byId(movePanel(balanced, 'panel-1', W, W), 'panel-1').x).toBe(inches(39.5))
    expect(byId(movePanel(balanced, 'panel-2', 0, W), 'panel-2').x).toBe(inches(38.75))
    expect(byId(movePanel(balanced, 'panel-2', W, W), 'panel-2').x).toBe(inches(63.25))
  })

  it('returns the same array when the panel does not move, or the part is not a panel', () => {
    expect(movePanel(balanced, 'panel-1', inches(30), W)).toBe(balanced)
    expect(movePanel(balanced, 'shelf-1', inches(5), W)).toBe(balanced)
  })

  it('moves the edges of a selected section given as one more item in the list', () => {
    const selection = { kind: 'section', ...left }
    const moved = movePanel([...balanced, selection], 'panel-1', inches(26), W)
    expect(moved.at(-1)).toEqual({ kind: 'section', x0: 0, x1: inches(26) })
  })

  // Every part with two ends still has its left end left of its right end.
  const rightWayRound = (parts) => parts.filter((p) => 'x0' in p).every((p) => p.x0 < p.x1)

  it('stops 8 in short of the seam of a split shelf, from either side', () => {
    const parts = split(balanced, 'shelf-2', 'side', H)
    const [near, far] = parts.filter((p) => p.type === 'shelf' && p.y === byId(balanced, 'shelf-2').y)
    const seam = near.x1

    const fromLeft = movePanel(parts, 'panel-1', W, W)
    expect(byId(fromLeft, 'panel-1').x).toBe(seam - inches(8) - BOARD_T)
    expect(byId(fromLeft, near.id)).toMatchObject({ x0: seam - inches(8), x1: seam })
    expect(rightWayRound(fromLeft)).toBe(true)

    const fromRight = movePanel(parts, 'panel-2', 0, W)
    expect(byId(fromRight, 'panel-2').x).toBe(seam + inches(8))
    expect(byId(fromRight, far.id)).toMatchObject({ x0: seam, x1: seam + inches(8) })
    expect(rightWayRound(fromRight)).toBe(true)
  })

  it('stops 8 in short of the divider of a split drawer', () => {
    const parts = split(balanced, 'drawer-1', 'side', H)
    const moved = movePanel(parts, 'panel-1', W, W)
    const half = byId(moved, 'drawer-1')
    expect(half.x1 - half.x0).toBe(inches(8))
    expect(rightWayRound(moved)).toBe(true)
  })

  it('still moves away from a part that is already narrower than 8 in, but not toward it', () => {
    // The tower squeezed to 16 in: half of a split drawer, beside the divider, is under 8 in.
    const narrow = split(movePanel(balanced, 'panel-1', inches(31.5), W), 'drawer-1', 'side', H)
    const half = byId(narrow, 'drawer-1')
    expect(half.x1 - half.x0).toBeLessThan(inches(8))

    expect(movePanel(narrow, 'panel-1', W, W)).toBe(narrow)
    expect(byId(movePanel(narrow, 'panel-1', inches(28), W), 'panel-1').x).toBe(inches(28))
  })
})

describe('split', () => {
  it('says which parts can be split, and which way', () => {
    expect(canSplit(byId(balanced, 'shelf-2'), 'side')).toBe(true)
    expect(canSplit(byId(balanced, 'shelf-2'), 'stack')).toBe(false)
    expect(canSplit(byId(balanced, 'drawer-1'), 'side')).toBe(true)
    expect(canSplit(byId(balanced, 'drawer-1'), 'stack')).toBe(true)
    expect(canSplit(byId(balanced, 'rod-1'), 'side')).toBe(false)
    expect(canSplit(byId(balanced, 'panel-1'), 'side')).toBe(false)
  })

  it('splits a shelf into two halves that meet, with a divider standing on the seam', () => {
    const after = split(balanced, 'shelf-2', 'side', H)
    const middle = inches(39.5)
    expect(byId(after, 'shelf-2')).toMatchObject({ x0: tower.x0, x1: middle, y: inches(48) })
    expect(byId(after, 'shelf-6')).toMatchObject({ x0: middle, x1: tower.x1, y: inches(48), contents: 'folded' })
    expect(byId(after, 'divider-1')).toEqual({
      id: 'divider-1', type: 'divider', x: middle - BOARD_T / 2, y0: inches(48), h: inches(11.25), z: 0, d: inches(13.5),
    })
  })

  it('splits a drawer side by side with a divider between the two', () => {
    const after = split(balanced, 'drawer-1', 'side', H)
    const x = inches(39.5) - BOARD_T / 2
    expect(byId(after, 'drawer-1')).toMatchObject({ x0: tower.x0, x1: x })
    expect(byId(after, 'drawer-4')).toMatchObject({ x0: x + BOARD_T, x1: tower.x1 })
    expect(byId(after, 'divider-1')).toEqual({
      id: 'divider-1', type: 'divider', x, y0: inches(3.5), h: 339, z: 0, d: inches(14) - BOARD_T,
    })
  })

  it('splits a drawer top and bottom, giving an odd unit to the lower one', () => {
    const after = split(balanced, 'drawer-1', 'stack', H)
    expect(byId(after, 'drawer-1')).toMatchObject({ y0: inches(3.5), h: 170 })
    expect(byId(after, 'drawer-4')).toMatchObject({ y0: inches(3.5) + 170, h: 169 })
    expect(added(balanced, after)).toHaveLength(1)   // no divider
  })

  it('keeps the first half where the part was in the list, with unique ids', () => {
    const after = split(balanced, 'shelf-2', 'side', H)
    expect(after.indexOf(byId(after, 'shelf-2'))).toBe(balanced.indexOf(byId(balanced, 'shelf-2')))
    expect(new Set(after.map((p) => p.id)).size).toBe(after.length)
  })

  it('returns the same array when the part cannot be split that way', () => {
    expect(split(balanced, 'shelf-2', 'stack', H)).toBe(balanced)
    expect(split(balanced, 'rod-1', 'side', H)).toBe(balanced)
    expect(split(balanced, 'nothing', 'side', H)).toBe(balanced)

    const halves = split(balanced, 'shelf-2', 'side', H)
    expect(split(halves, 'shelf-2', 'side', H)).toBe(halves)   // 8.75 in wide: too narrow

    const stacked = split(balanced, 'drawer-1', 'stack', H)
    expect(split(stacked, 'drawer-1', 'stack', H)).toBe(stacked)   // 5.3 in high: too short
  })
})
