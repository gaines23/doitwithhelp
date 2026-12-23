// The edit functions on their own: parts in, parts out. All lengths are in 1/32 inch.
import { describe, expect, it } from 'vitest'
import {
  BOARD_T, addDrawer, addRod, addShelf, canSplit, dropUnbuildable, duplicate, flip, movePanel, moveY,
  newErrors, refitDepth, refitHeight, refitWidth, removePart, split,
} from './edits.jsx'
import { buildProblems, hanging, sections } from '../../engine'
import fixtures from '../../engine/fixtures/balanced_before_end_panels.json'

// The Balanced layout at 72 x 96 x 24 in with drawers: a tower between two hanging sections.
const balanced = fixtures.cases[0].parts
const W = 72 * 32
const H = 96 * 32
const [left, tower, right] = sections(balanced, W, BOARD_T)

const inches = (n) => n * 32
const byId = (parts, id) => parts.find((p) => p.id === id)
// The parts in `after` that are not in `before`, by id.
const added = (before, after) => after.filter((p) => !before.some((q) => q.id === p.id))
// What the buildability check says can't be built, leaving out its warnings.
const dim = (value) => ({ value, source: 'entered' })
const zone = { width: dim(W), height: dim(H), depth: dim(24 * 32) }
const errors = (parts, height = H) => (
  buildProblems({ zone: { ...zone, height: dim(height) }, parts }).filter((p) => p.severity === 'error')
)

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

  it('stops a shelf on the shelf under it and under the shelf over it', () => {
    // shelf-3 is at 60 in, between shelf-2 at 48 in and shelf-4 at 72 in.
    const down = moveY(balanced, 'shelf-3', 0, H)
    expect(byId(down, 'shelf-3').y).toBe(inches(48) + BOARD_T)
    expect(errors(down)).toEqual([])
    const up = moveY(balanced, 'shelf-3', inches(200), H)
    expect(byId(up, 'shelf-3').y).toBe(inches(72) - BOARD_T)
    expect(errors(up)).toEqual([])
  })

  it('stops a shelf at 4 in, and at the tops of the panels that hold it', () => {
    const shelf = { id: 'shelf-9', type: 'shelf', x0: right.x0, x1: right.x1, y: inches(20), z: 0, d: inches(14), contents: 'folded' }
    const parts = [...balanced.filter((p) => p.id !== 'rod-3'), shelf]
    expect(byId(moveY(parts, 'shelf-9', 0, H), 'shelf-9').y).toBe(inches(4))
    const up = moveY(parts, 'shelf-9', inches(200), H)
    expect(byId(up, 'shelf-9').y).toBe(byId(balanced, 'panel-2').h)
    expect(errors(up)).toEqual([])
  })

  it('stops the top shelf at the ceiling', () => {
    expect(byId(moveY(balanced, 'shelf-5', inches(200), H), 'shelf-5').y).toBe(H)
  })

  it('stops a rod under the top shelf, and on the clothes rail under it', () => {
    const up = moveY(balanced, 'rod-3', inches(200), H)
    expect(byId(up, 'rod-3').y).toBe(byId(balanced, 'panel-2').h - 21)   // the rod's top against the shelf
    expect(errors(up)).toEqual([])
    const down = moveY(balanced, 'rod-1', 0, H)                          // rod-2 hangs under it at 40.5 in
    expect(byId(down, 'rod-1').y).toBe(inches(40.5) + 42)
    expect(errors(down)).toEqual([])
  })

  it('cuts down the divider of a split shelf when the shelf over it moves down', () => {
    const halves = split(balanced, 'shelf-2', 'side', H)   // at 48 in, its divider up to shelf-3
    const moved = moveY(halves, 'shelf-3', inches(55), H)
    expect(byId(moved, 'divider-1').h).toBe(inches(55 - 48) - BOARD_T)
    expect(errors(moved)).toEqual([])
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

  it('makes the divider on the seam as tall as the room above the shelf allows, up to 14 in', () => {
    const halves = split(balanced, 'shelf-2', 'side', H)   // at 48 in, under shelf-3 at 60 in
    expect(byId(halves, 'divider-1').h).toBe(inches(11.25))

    const up = moveY(halves, 'shelf-2', inches(52), H)
    expect(byId(up, 'divider-1').h).toBe(inches(7.25))   // up to the underside of shelf-3
    expect(errors(up)).toEqual([])

    const down = moveY(up, 'shelf-6', inches(40), H)
    expect(byId(down, 'divider-1').h).toBe(inches(14))
    expect(errors(down)).toEqual([])
  })

  it('keeps a shelf that passes over panels on top of them', () => {
    expect(moveY(balanced, 'shelf-5', inches(40), H)).toBe(balanced)   // the top shelf rests on both panels
    const up = moveY(balanced, 'shelf-5', inches(90), H)
    expect(byId(up, 'shelf-5').y).toBe(inches(90))
    expect(byId(moveY(up, 'shelf-5', 0, H), 'shelf-5').y).toBe(inches(84))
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

  it('removes both halves of a split shelf and the divider on the seam', () => {
    const halves = split(balanced, 'shelf-2', 'side', H)
    for (const id of ['shelf-2', 'shelf-6']) {
      const after = removePart(halves, id)
      expect(after.map((p) => p.id)).toEqual(balanced.filter((p) => p.id !== 'shelf-2').map((p) => p.id))
      expect(errors(after)).toEqual([])
    }
  })

  it('drops the drawers above a removed drawer onto what is left', () => {
    const after = removePart(balanced, 'drawer-1')
    const second = byId(balanced, 'drawer-2')
    expect(byId(after, 'drawer-2').y0).toBe(inches(3.5))                // onto the toe kick
    expect(byId(after, 'drawer-3').y0).toBe(inches(3.5) + second.h)     // and the next onto it
    expect(byId(after, 'shelf-1')).toBe(byId(balanced, 'shelf-1'))      // the shelf over the stack stays
    expect(errors(after)).toEqual([])
  })

  it('removes the toe kick with the last drawer over it', () => {
    let parts = balanced
    for (const id of ['drawer-2', 'drawer-1']) parts = removePart(parts, id)
    expect(byId(parts, 'kick-1')).toBeDefined()
    parts = removePart(parts, 'drawer-3')
    expect(parts.filter((p) => p.type === 'drawer' || p.type === 'kick')).toEqual([])
    expect(errors(parts)).toEqual([])
  })

  it('keeps the divider of a split drawer until both halves are gone, and drops the drawers above then', () => {
    const halves = split(balanced, 'drawer-1', 'side', H)   // drawer-1 and drawer-4, with divider-1 between
    const one = removePart(halves, 'drawer-1')
    expect(byId(one, 'divider-1')).toBeDefined()
    expect(byId(one, 'drawer-2')).toBe(byId(halves, 'drawer-2'))   // still sits on the other half

    const both = removePart(one, 'drawer-4')
    expect(byId(both, 'divider-1')).toBeUndefined()
    expect(byId(both, 'drawer-2').y0).toBe(inches(3.5))
    expect(errors(both)).toEqual([])
  })

  it('moves the divider of a split drawer down with it', () => {
    const halves = split(balanced, 'drawer-2', 'side', H)
    const after = removePart(halves, 'drawer-1')
    expect(byId(after, 'divider-1').y0).toBe(inches(3.5))
    expect(errors(after)).toEqual([])
  })

  it("leaves the shelf when the divider on its seam is removed", () => {
    const halves = split(balanced, 'shelf-2', 'side', H)
    const after = removePart(halves, 'divider-1')
    expect(after).toHaveLength(halves.length - 1)
    expect(errors(after)).toEqual([])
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

  it('cuts a divider standing under the new shelf down to its underside', () => {
    // shelf-1 split at 36 in: its divider reaches shelf-2 at 48 in, and the new shelf lands at 42 in.
    const halves = split(balanced, 'shelf-1', 'side', H)
    const { parts, id } = addShelf(halves, tower, H)
    expect(byId(parts, id).y).toBe(inches(42))
    expect(byId(parts, 'divider-1').h).toBe(inches(42 - 36) - BOARD_T)
    expect(errors(parts)).toEqual([])
  })

  it('stays under the tops of the panels beside it when there is no top shelf', () => {
    const open = balanced.filter((p) => p.id !== 'shelf-5' && p.id !== 'rod-3')
    const { parts, id } = addShelf(open, right, H)
    expect(byId(parts, id).y).toBe(inches(83))   // the panels are 83 1/4 in high
    expect(errors(parts)).toEqual([])
  })

  it('is never rounded up past the top shelf or the panel tops', async () => {
    const low = 2710   // just under 84 3/4 in: the panels stop a little short of 72 in
    const layout = await hanging({ ...zone, height: dim(low) })
    const open = layout.parts.filter((p) => p.type !== 'rod')
    const [bay] = sections(open, W, BOARD_T)
    const { parts, id } = addShelf(open, bay, low)
    expect(byId(parts, id).y).toBe(inches(71))
    expect(errors(parts, low)).toEqual([])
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

  it('skips a height where the rod would land in another part', () => {
    const shelf = { id: 'shelf-9', type: 'shelf', x0: left.x0, x1: left.x1, y: inches(81), z: 0, d: inches(14), contents: 'folded' }
    const parts = [...balanced.filter((p) => p.id !== 'rod-1' && p.id !== 'rod-2'), shelf]
    const out = addRod(parts, left, H)
    expect(byId(out.parts, out.id).y).toBe(inches(40.5))   // 80.5 in is inside the shelf
    expect(errors(out.parts)).toEqual([])
  })

  it('takes no height above just under the top, so a low space gets no rod over its panels', async () => {
    const low = inches(66)   // the top shelf is at 54 in, with one rod under it in each section
    const layout = await hanging({ ...zone, height: dim(low) })
    const [bay] = sections(layout.parts, W, BOARD_T)
    const one = addRod(layout.parts, bay, low)
    expect(byId(one.parts, one.id).y).toBe(inches(40.5))
    expect(errors(one.parts, low)).toEqual([])
    expect(addRod(one.parts, bay, low)).toEqual({ parts: one.parts, id: null })   // 66, 54 and 60 in are too high
  })

  it('still puts a rod at the height asked for', () => {
    const { parts, id } = addRod(balanced, left, H, [], inches(50))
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

  it('keeps one shelf on the stack as drawers are added, removing the others in its way', () => {
    const one = addDrawer(balanced, tower, H)
    const two = addDrawer(one.parts, tower, H)
    const drawer = byId(two.parts, two.id)
    expect(byId(two.parts, 'shelf-1').y).toBe(drawer.y0 + drawer.h + BOARD_T)
    expect(byId(two.parts, 'shelf-2')).toBeUndefined()                       // it was in the way too
    expect(byId(two.parts, 'shelf-3')).toBe(byId(balanced, 'shelf-3'))       // clear of it: untouched
    expect(errors(two.parts)).toEqual([])
  })

  it('moves a split shelf in its way as one, with its divider', () => {
    const halves = split(balanced, 'shelf-1', 'side', H)
    const { parts, id } = addDrawer(halves, tower, H)
    const sitsOn = byId(parts, id).y0 + byId(parts, id).h + BOARD_T
    expect(byId(parts, 'shelf-1').y).toBe(sitsOn)
    expect(byId(parts, 'shelf-6').y).toBe(sitsOn)
    expect(byId(parts, 'divider-1').y0).toBe(sitsOn)
    expect(errors(parts)).toEqual([])
  })

  it('moves a shelf out of the way of a new toe kick too', () => {
    const shelf = { id: 'shelf-9', type: 'shelf', x0: right.x0, x1: right.x1, y: inches(2), z: 0, d: inches(14), contents: 'folded' }
    const { parts, id } = addDrawer([...balanced, shelf], right, H)
    const drawer = byId(parts, id)
    expect(byId(parts, 'shelf-9').y).toBe(drawer.y0 + drawer.h + BOARD_T)
    expect(errors(parts)).toEqual([])
  })

  it('returns the same parts and no id when the shelf in its way would have no room to sit on it', () => {
    // A tall drawer already there: one more fits under the top shelf, but a shelf on top of it does not.
    const parts = [
      ...balanced.filter((p) => !['shelf', 'drawer'].includes(p.type) || p.id === 'shelf-5'),
      { id: 'drawer-1', type: 'drawer', x0: tower.x0, x1: tower.x1, y0: inches(3.5), h: 1270, z: 0, d: inches(14), contents: 'folded' },
      { id: 'shelf-9', type: 'shelf', x0: tower.x0, x1: tower.x1, y: inches(60), z: 0, d: inches(14), contents: 'folded' },
    ]
    expect(addDrawer(parts, tower, H)).toEqual({ parts, id: null })
    const open = parts.filter((p) => p.id !== 'shelf-9')
    expect(addDrawer(open, tower, H).id).toBe('drawer-2')   // with the shelf gone, the drawer fits
  })

  // How many drawers go into the right section before one is refused.
  const fill = (start) => {
    let parts = start
    let count = 0
    for (;;) {
      const out = addDrawer(parts, right, H)
      if (out.id === null) {
        expect(out.parts).toBe(parts)
        return { parts, count }
      }
      parts = out.parts
      count++
    }
  }

  it('returns the same parts and no id when the drawer would not fit under the top', () => {
    expect(fill(balanced.filter((p) => p.id !== 'rod-3')).count).toBe(7)
  })

  it('returns the same parts and no id when the drawer would reach a rod', () => {
    const { parts, count } = fill(balanced)   // rod-3 hangs at 68 in
    expect(count).toBe(6)
    expect(errors(parts)).toEqual([])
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

  it('copies half of a split shelf as the whole board, so both ends are held', () => {
    const halves = split(balanced, 'shelf-2', 'side', H)
    const out = duplicate(halves, 'shelf-6', H)
    expect(byId(out.parts, out.id)).toMatchObject({ x0: tower.x0, x1: tower.x1 })
    expect(errors(out.parts)).toEqual([])
  })

  it('returns the same parts and no id for a shelf that passes over panels', () => {
    expect(duplicate(balanced, 'shelf-5', H)).toEqual({ parts: balanced, id: null })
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

  it('leaves a shelf lying on top of the panel where it is, even with a seam over the panel', async () => {
    const layout = await hanging(zone)   // one panel in the middle, under the top shelf
    const halves = split(layout.parts, 'shelf-1', 'side', H)
    const moved = movePanel(halves, 'panel-1', inches(30), W)
    expect(byId(moved, 'panel-1').x).toBe(inches(30))
    for (const id of ['shelf-1', 'shelf-2', 'divider-1']) expect(byId(moved, id)).toBe(byId(halves, id))
    expect(errors(moved)).toEqual([])
  })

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

  it('keeps the divider of a shelf split just under a rod out of the rod', () => {
    const shelf = { id: 'shelf-9', type: 'shelf', x0: left.x0, x1: left.x1, y: inches(38), z: 0, d: inches(14), contents: 'folded' }
    const after = split([...balanced, shelf], 'shelf-9', 'side', H)   // rod-2 hangs at 40.5 in
    const divider = after.find((p) => p.type === 'divider')
    expect(divider.y0 + divider.h).toBe(inches(40.5) - 21)            // the rod's underside
    expect(errors(after)).toEqual([])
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

describe('refitHeight', () => {
  const lower = inches(80)

  it('moves the top shelf, the panels and the rod under the top shelf with the ceiling', () => {
    const parts = refitHeight(balanced, H, lower)   // the top shelf goes from 84 in to 68 in
    expect(byId(parts, 'shelf-5').y).toBe(inches(68))
    expect(byId(parts, 'panel-1').h).toBe(inches(68) - BOARD_T)
    expect(byId(parts, 'rod-1').y).toBe(inches(64.5))
    expect(byId(parts, 'rod-2')).toBe(byId(balanced, 'rod-2'))       // from the floor: stays
    expect(byId(parts, 'shelf-1')).toBe(byId(balanced, 'shelf-1'))
  })

  it('hangs a rod that no longer fits just under the top shelf', () => {
    expect(byId(refitHeight(balanced, H, lower), 'rod-3').y).toBe(inches(64.5))   // it was at 68 in
  })

  it('leaves a part that no longer fits for dropUnbuildable, which removes it', () => {
    const design = { zone: { ...zone, height: dim(lower) }, parts: refitHeight(balanced, H, lower) }
    const parts = dropUnbuildable({ zone, parts: balanced }, design)
    expect(byId(parts, 'shelf-4')).toBeUndefined()   // at 72 in, above the new top shelf
    expect(parts).toHaveLength(balanced.length - 1)
    expect(errors(parts, lower)).toEqual([])
  })

  it('leaves a panel with no height for dropUnbuildable, which removes it and what stood on it', () => {
    const tiny = inches(9)
    const refit = refitHeight(balanced, H, tiny)
    // The refit alone leaves the tall panels with less than no height.
    expect(refit.filter((p) => p.type === 'panel' && p.h <= 0).map((p) => p.id)).toEqual(['panel-1', 'panel-2'])

    const parts = dropUnbuildable({ zone, parts: balanced }, { zone: { ...zone, height: dim(tiny) }, parts: refit })
    expect(parts.filter((p) => p.type === 'panel')).toEqual([])
    expect(errors(parts, tiny).filter((error) => error.check === 'size')).toEqual([])
  })

  it('removes a drawer that stood between panels that are gone, with its toe kick', () => {
    // The bottom drawer split top and bottom: its lower half ends under 9 in, so it would
    // fit in a room 12 in high. No check reports a drawer with nothing at its sides.
    const start = split(balanced, 'drawer-1', 'top', H)
    const low = inches(12)
    const refit = refitHeight(start, H, low)
    expect(byId(refit, 'drawer-1')).toBe(byId(start, 'drawer-1'))

    const parts = dropUnbuildable({ zone, parts: start }, { zone: { ...zone, height: dim(low) }, parts: refit })
    expect(parts.filter((p) => ['panel', 'drawer', 'kick'].includes(p.type))).toEqual([])
    expect(errors(parts, low)).toEqual([])
  })

  it('removes drawers that stood side by side between those panels, with their divider', () => {
    // Split side by side, then each half top and bottom: two short drawers with a divider
    // between them. Each has lost the panel at its outer side.
    const halves = split(balanced, 'drawer-1', 'side', H)
    const other = added(balanced, halves).find((p) => p.type === 'drawer').id
    const start = split(split(halves, 'drawer-1', 'top', H), other, 'top', H)
    const low = inches(12)

    const parts = dropUnbuildable({ zone, parts: start }, { zone: { ...zone, height: dim(low) }, parts: refitHeight(start, H, low) })
    expect(parts.filter((p) => ['panel', 'drawer', 'kick', 'divider'].includes(p.type))).toEqual([])
    expect(errors(parts, low)).toEqual([])
  })

  it('removes what stood against one panel that is gone, and keeps the panel that still has a size', () => {
    // Not a size any refit gives: one panel alone with no height. The drawers and the toe
    // kick ran from it to the other panel, so they have lost an end.
    const halves = split(balanced, 'drawer-1', 'side', H)
    for (const [gone, kept, rod] of [['panel-1', 'panel-2', 'rod-3'], ['panel-2', 'panel-1', 'rod-1']]) {
      const broken = halves.map((p) => (p.id === gone ? { ...p, h: 0 } : p))
      const parts = dropUnbuildable({ zone, parts: halves }, { zone, parts: broken })
      expect(parts.filter((p) => p.type === 'panel').map((p) => p.id)).toEqual([kept])
      expect(parts.filter((p) => ['drawer', 'kick', 'divider'].includes(p.type))).toEqual([])
      // The rod on the far side of the panel that is left was never held by the one that went.
      expect(byId(parts, rod)).toBe(byId(balanced, rod))
      expect(errors(parts)).toEqual([])
    }
  })

  it('keeps a toe kick and its drawers that stand between a side wall and a panel that is left', () => {
    // The drawers moved to the left section, from the wall to panel-1, and panel-2 alone
    // has no height.
    const leftStack = balanced.map((p) => (
      p.type === 'kick' || p.type === 'drawer' ? { ...p, x0: 0, x1: byId(balanced, 'panel-1').x } : p
    )).filter((p) => !p.id.startsWith('rod-'))
    const broken = leftStack.map((p) => (p.id === 'panel-2' ? { ...p, h: 0 } : p))

    const parts = dropUnbuildable({ zone, parts: leftStack }, { zone, parts: broken })
    expect(parts.filter((p) => p.type === 'kick' || p.type === 'drawer')).toEqual(leftStack.filter((p) => p.type === 'kick' || p.type === 'drawer'))
    expect(byId(parts, 'panel-2')).toBeUndefined()
  })

  it('does not remove a panel that already had no size before the change', () => {
    // A stored panel with no height is an old error, not something this refit did.
    const broken = balanced.map((p) => (p.id === 'panel-1' ? { ...p, h: 0 } : p))
    const design = { zone, parts: broken }
    expect(dropUnbuildable(design, design)).toBe(broken)
  })

  it('returns the same array while the top shelf is within reach under both ceilings', () => {
    expect(refitHeight(balanced, H, inches(120))).toBe(balanced)
  })

  it('goes back up with the ceiling', () => {
    const low = refitHeight(balanced, H, lower)
    const back = refitHeight(low, lower, H)
    expect(byId(back, 'shelf-5').y).toBe(inches(84))
    expect(byId(back, 'panel-1').h).toBe(inches(84) - BOARD_T)
    expect(byId(back, 'rod-1').y).toBe(inches(80.5))
  })
})

describe('refitDepth', () => {
  it('returns the same array while every part still fits', () => {
    expect(refitDepth(balanced, inches(30))).toBe(balanced)
    expect(refitDepth(balanced, inches(14))).toBe(balanced)
  })

  it('cuts boards back to the new depth and moves rods and toe kicks back with them', () => {
    const parts = refitDepth(balanced, inches(10))
    for (const id of ['panel-1', 'shelf-1', 'shelf-5', 'drawer-1']) expect(byId(parts, id).d).toBe(inches(10))
    expect(byId(parts, 'rod-1').z).toBe(inches(10) - 21)
    expect(byId(parts, 'kick-1').z).toBe(inches(10) - BOARD_T - inches(1.625))
    expect(buildProblems({ zone: { ...zone, depth: dim(inches(10)) }, parts }).filter((p) => p.severity === 'error')).toEqual([])
  })
})

// The space an obstacle keeps clear, as the reducer hands it to the add functions: a box
// in zone coordinates. These stand 1/2 in off the back wall.
describe('adding a part beside an obstacle', () => {
  const onBackWall = (section, y0, y1) => ({ x0: section.x0 + 64, x1: section.x0 + 160, y0, y1, z0: 0, z1: 16 })

  it('duplicate tries the copy at the depth of the part it copies', () => {
    const deepAs = (d) => balanced.map((p) => (p.id === 'shelf-2' ? { ...p, d } : p))
    // A pipe 11 to 13 in from the back wall: a 10 in deep shelf stops short of it.
    const pipe = { x0: tower.x0 + 64, x1: tower.x0 + 128, y0: 0, y1: inches(80), z0: 352, z1: 416 }
    const short = duplicate(deepAs(inches(10)), 'shelf-2', H, [pipe])
    expect(byId(short.parts, short.id)).toMatchObject({ y: inches(42), d: inches(10) })
    // Something 14 to 16 in from the back wall at 41 to 43 in up: a 17 in deep copy would be in it.
    const box = { x0: tower.x0 + 64, x1: tower.x0 + 128, y0: inches(41), y1: inches(43), z0: 448, z1: 512 }
    const long = duplicate(deepAs(inches(17)), 'shelf-2', H, [box])
    expect(byId(long.parts, long.id)).toMatchObject({ y: inches(54), d: inches(17) })
  })

  it('addShelf passes over a gap whose middle is in an obstacle, for the next largest', () => {
    const outlet = onBackWall(tower, inches(41), inches(43))   // a new shelf would go at 42 in
    const { parts, id } = addShelf(balanced, tower, H, [outlet])
    expect(byId(parts, id).y).toBe(inches(54))
    expect(parts).toHaveLength(balanced.length + 1)
  })

  it('addShelf goes where it would with no obstacles when none is in its way', () => {
    const outlet = onBackWall(tower, inches(50), inches(51))
    expect(addShelf(balanced, tower, H, [outlet])).toEqual(addShelf(balanced, tower, H))
    expect(addShelf(balanced, tower, H, [onBackWall(right, inches(41), inches(43))])).toEqual(addShelf(balanced, tower, H))
    expect(addShelf(balanced, tower, H, [])).toEqual(addShelf(balanced, tower, H))
  })

  it('addShelf lets a shelf touch an obstacle', () => {
    const outlet = onBackWall(tower, inches(42), inches(45))   // its underside is the top of the new shelf
    expect(byId(addShelf(balanced, tower, H, [outlet]).parts, 'shelf-6').y).toBe(inches(42))
  })

  it('addShelf returns the same parts and no id when every gap is taken by an obstacle', () => {
    const pipe = onBackWall(tower, 0, H)
    expect(addShelf(balanced, tower, H, [pipe])).toEqual({ parts: balanced, id: null })
    expect(addShelf(balanced, tower, H, [pipe]).parts).toBe(balanced)
  })

  it('addShelf returns the same parts and no id when the one place for a first shelf is in an obstacle', () => {
    const outlet = onBackWall(right, inches(35), inches(37))   // a first shelf would go at 36 in
    expect(addShelf(balanced, right, H, [outlet])).toEqual({ parts: balanced, id: null })
  })

  it('addRod skips a height where the rod would be in an obstacle', () => {
    const pipe = { x0: right.x0, x1: right.x0 + 96, y0: inches(78), y1: inches(82), z0: 0, z1: inches(12) }
    expect(byId(addRod(balanced, right, H).parts, 'rod-4').y).toBe(inches(80.5))
    expect(byId(addRod(balanced, right, H, [pipe]).parts, 'rod-4').y).toBe(inches(40.5))
  })

  it('addRod returns the same parts and no id when every height left is in an obstacle', () => {
    const pipe = { x0: right.x0, x1: right.x0 + 96, y0: 0, y1: H, z0: 0, z1: inches(12) }
    expect(addRod(balanced, right, H, [pipe])).toEqual({ parts: balanced, id: null })
    expect(addRod(balanced, right, H, [pipe]).parts).toBe(balanced)
  })

  it('addDrawer returns the same parts and no id when the drawer would be in an obstacle', () => {
    const outlet = onBackWall(right, inches(12), inches(16))
    expect(addDrawer(balanced, right, H, [outlet])).toEqual({ parts: balanced, id: null })
    expect(addDrawer(balanced, right, H, [outlet]).parts).toBe(balanced)
    expect(addDrawer(balanced, right, H, [onBackWall(right, inches(20), inches(24))]).id).toBe('drawer-4')   // above it
  })

  it('duplicate puts the copy clear of an obstacle too', () => {
    const outlet = onBackWall(tower, inches(41), inches(43))
    const shelf = duplicate(balanced, 'shelf-2', H, [outlet])
    expect(byId(shelf.parts, shelf.id).y).toBe(inches(54))
    const pipe = { x0: left.x0, x1: left.x0 + 96, y0: inches(64), y1: inches(68), z0: 0, z1: inches(12) }
    const rod = duplicate(balanced, 'rod-2', H, [pipe])   // 66 in is in the pipe
    expect(byId(rod.parts, rod.id).y).toBe(inches(54))
    expect(duplicate(balanced, 'drawer-1', H, [onBackWall(tower, 0, H)])).toEqual({ parts: balanced, id: null })
  })
})

describe('newErrors and dropUnbuildable, with doors and obstacles', () => {
  const measured = (value) => ({ value, source: 'measured' })
  // Sliding doors on a measured opening. The tower's drawers are behind the middle of them,
  // and open into them when the space is 24 in deep.
  const doors = { planned: 'sliding' }
  const opening = { left: measured(120), right: measured(120) }
  // An outlet on the back wall of the tower, 4 in high. At 46 in up it is behind shelf-2.
  const outlet = (id, x0, y0) => ({ id, kind: 'outlet', source: 'measured', x0, x1: x0 + 96, y0, y1: y0 + inches(4), z0: 0, z1: 16 })
  const inShelf = outlet('outlet-1', tower.x0 + 64, inches(46))
  const hit = (id) => ({
    check: 'obstacle', severity: 'error', parts: ['shelf-2'], message: 'A shelf runs into the outlet.', obstacles: [id],
  })

  it('newErrors reports an error the design did not have, and not one it had already', () => {
    const deep = balanced.map((p) => (p.id === 'shelf-2' ? { ...p, d: inches(30) } : p))   // out past the front
    expect(newErrors({ zone, parts: balanced }, { zone, parts: deep }).map((p) => p.check)).toEqual(['outside'])
    expect(newErrors({ zone, parts: deep }, { zone, parts: deep })).toEqual([])
  })

  it('newErrors leaves out warnings', () => {
    const low = balanced.map((p) => (p.id === 'rod-3' ? { ...p, y: inches(28) } : p))
    expect(buildProblems({ zone, parts: low }).map((p) => `${p.check} ${p.severity}`)).toEqual(['clearance warning', 'wall warning', 'wall warning'])
    expect(newErrors({ zone, parts: balanced }, { zone, parts: low })).toEqual([])
  })

  it('newErrors leaves out a drawer behind a door, which the check still reports as an error', () => {
    const after = { zone: { ...zone, opening }, doors, parts: balanced }
    const found = buildProblems(after)
    expect(found.map((p) => `${p.check} ${p.severity}`)).toEqual(['door error', 'door error', 'door error', 'wall warning', 'wall warning'])
    expect(newErrors({ zone, parts: balanced }, after)).toEqual([])
  })

  it('newErrors reports a part that is now in an obstacle', () => {
    const after = { zone: { ...zone, obstacles: [inShelf] }, parts: balanced }
    expect(newErrors({ zone, parts: balanced }, after)).toEqual([hit('outlet-1')])
    expect(newErrors(after, after)).toEqual([])
  })

  it('newErrors tells a part in a second obstacle of the same kind from the first', () => {
    const second = outlet('outlet-2', tower.x0 + 320, inches(46))
    const one = { zone: { ...zone, obstacles: [inShelf] }, parts: balanced }
    const two = { zone: { ...zone, obstacles: [inShelf, second] }, parts: balanced }
    expect(newErrors(one, two)).toEqual([hit('outlet-2')])
  })

  it('dropUnbuildable keeps drawers that a smaller depth leaves behind a door', () => {
    const deep = { zone: { ...zone, depth: dim(inches(30)), opening }, doors, parts: balanced }
    expect(buildProblems(deep).map((p) => p.check)).toEqual(['wall', 'wall'])   // no errors: only the two wall warnings
    expect(dropUnbuildable(deep, { ...deep, zone: { ...zone, opening } })).toBe(balanced)
  })

  it('dropUnbuildable removes a part that ends up in an obstacle', () => {
    const parts = dropUnbuildable({ zone, parts: balanced }, { zone: { ...zone, obstacles: [inShelf] }, parts: balanced })
    expect(byId(parts, 'shelf-2')).toBeUndefined()
    expect(parts).toHaveLength(balanced.length - 1)
  })
})

// What the layouts will make once a panel stands at each side wall. Every test here passes
// before any of that is built: the edits already treat a panel at a wall like any other board.
describe('with a panel standing at each side wall', () => {
  // Balanced with two more panels like its own, at the left wall and at the right. The rods
  // stop at their faces. The top shelf still runs wall to wall and lies on top of all four.
  const tall = byId(balanced, 'panel-1').h
  const walled = [
    ...balanced.map((p) => (p.type === 'rod' ? { ...p, x0: Math.max(p.x0, BOARD_T), x1: Math.min(p.x1, W - BOARD_T) } : p)),
    { ...byId(balanced, 'panel-1'), id: 'panel-3', x: 0 },
    { ...byId(balanced, 'panel-1'), id: 'panel-4', x: W - BOARD_T },
  ]
  const [first, , last] = sections(walled, W, BOARD_T)
  const PANELS = ['panel-1', 'panel-2', 'panel-3', 'panel-4']
  // The same design with no rods, and the panel at one wall stopping at 60 in.
  const shortAt = (id) => walled.filter((p) => p.type !== 'rod').map((p) => (p.id === id ? { ...p, h: inches(60) } : p))
  // Everything the check says, warnings too, in a space of this width.
  const problems = (parts, width = W) => buildProblems({ zone: { ...zone, width: dim(width) }, parts })
  const ends = (part) => [part.x0, part.x1]

  it('has nothing for the check to report, and its outer sections run from the faces of the two panels', () => {
    expect(problems(walled)).toEqual([])
    expect([first, last]).toEqual([{ x0: BOARD_T, x1: inches(30) }, { x0: inches(49), x1: W - BOARD_T }])
  })

  it('flip swaps the two panels and keeps each rod on a face', () => {
    const flipped = flip(walled, W)
    expect([byId(flipped, 'panel-3').x, byId(flipped, 'panel-4').x]).toEqual([W - BOARD_T, 0])
    expect(ends(byId(flipped, 'rod-1'))).toEqual([inches(42), W - BOARD_T])
    expect(ends(byId(flipped, 'rod-3'))).toEqual([BOARD_T, inches(23)])
    expect(problems(flipped)).toEqual([])
  })

  it('refitWidth keeps both panels at their walls and the rods on their faces, wider or narrower', () => {
    for (const to of [inches(80), inches(100.5), inches(60), inches(40), W - 1]) {
      const parts = refitWidth(walled, W, to)
      const at = `at ${to}`
      expect([byId(parts, 'panel-3').x, byId(parts, 'panel-4').x], at).toEqual([0, to - BOARD_T])
      expect([byId(parts, 'rod-1').x0, byId(parts, 'rod-3').x1], at).toEqual([BOARD_T, to - BOARD_T])
      expect(ends(byId(parts, 'shelf-5')), at).toEqual([0, to])
      expect(parts, at).toHaveLength(walled.length)
      expect(problems(parts, to), at).toEqual([])
    }
  })

  it('refitWidth to 20 in empties every section, the two beside the walls too, and keeps the panels', () => {
    const to = inches(20)
    const parts = refitWidth(walled, W, to)
    expect(parts.map((p) => p.id).sort()).toEqual([...PANELS, 'shelf-5'])
    expect([byId(parts, 'panel-3').x, byId(parts, 'panel-4').x]).toEqual([0, to - BOARD_T])
    expect(problems(parts, to)).toEqual([])
  })

  it('refitHeight moves both panels with the ceiling, down and back up, like the panels between them', () => {
    const lower = inches(80)   // the top shelf goes from 84 in to 68 in
    const parts = refitHeight(walled, H, lower)
    for (const id of PANELS) expect(byId(parts, id).h, id).toBe(inches(68) - BOARD_T)
    expect(byId(parts, 'shelf-5').y).toBe(inches(68))
    // Only the shelf left above the new top goes, as it does with no panels at the walls.
    const kept = dropUnbuildable({ zone, parts: walled }, { zone: { ...zone, height: dim(lower) }, parts })
    expect(walled.filter((p) => !byId(kept, p.id)).map((p) => p.id)).toEqual(['shelf-4'])
    expect(errors(kept, lower)).toEqual([])
    const back = refitHeight(parts, lower, H)
    for (const id of PANELS) expect(byId(back, id).h, id).toBe(tall)
  })

  it('adds a rod, a shelf or a drawer in a section beside a wall, from the face of the panel there', () => {
    for (const [name, add] of Object.entries({ addRod, addShelf, addDrawer })) {
      for (const s of [first, last]) {
        const label = `${name}, from ${s.x0}`
        const { parts, id } = add(walled, s, H)
        expect(id, label).not.toBeNull()
        expect(ends(byId(parts, id)), label).toEqual([s.x0, s.x1])
        expect(errors(parts), label).toEqual([])
      }
    }
  })

  it('keeps a new rod or shelf under the top of a panel at a wall that stops at 60 in', () => {
    for (const [panel, s] of [['panel-3', first], ['panel-4', last]]) {
      const short = shortAt(panel)
      expect(errors(short), panel).toEqual([])
      for (const [name, add] of Object.entries({ addRod, addShelf })) {
        const label = `${name} beside ${panel}`
        const { parts, id } = add(short, s, H)
        expect(id, label).not.toBeNull()
        expect(byId(parts, id).y, label).toBeLessThanOrEqual(inches(60))
        expect(errors(parts), label).toEqual([])
      }
    }
  })

  it('moveY stops a shelf at the top of a panel at a wall that stops at 60 in', () => {
    for (const [panel, s] of [['panel-3', first], ['panel-4', last]]) {
      const { parts, id } = addShelf(shortAt(panel), s, H)
      const up = moveY(parts, id, H, H)
      expect(byId(up, id).y, panel).toBe(inches(60))
      expect(errors(up), panel).toEqual([])
    }
  })

  it('movePanel stops a panel between them 8 in from the face of the one at the wall', () => {
    const moved = movePanel(walled, 'panel-1', 0, W)
    expect(byId(moved, 'panel-1').x).toBe(BOARD_T + inches(8))
    expect(byId(movePanel(walled, 'panel-2', W, W), 'panel-2').x).toBe(W - BOARD_T - inches(8) - BOARD_T)
    // The rods beside the moved panel follow it, and are still held at both ends.
    expect(ends(byId(moved, 'rod-1'))).toEqual([BOARD_T, BOARD_T + inches(8)])
    expect(errors(moved)).toEqual([])
    // With no rods to follow it, only the panel at the wall stops it.
    const bare = walled.filter((p) => p.type !== 'rod')
    expect(byId(movePanel(bare, 'panel-1', 0, W), 'panel-1').x).toBe(BOARD_T + inches(8))
    expect(byId(movePanel(bare, 'panel-2', W, W), 'panel-2').x).toBe(W - BOARD_T - inches(8) - BOARD_T)
  })

  it('movePanel leaves the panel at each wall where it is, wherever it is sent', () => {
    for (const id of ['panel-3', 'panel-4']) {
      for (const x of [0, inches(1), inches(8), inches(36), W - BOARD_T, W]) {
        expect(movePanel(walled, id, x, W), `${id} to ${x}`).toBe(walled)
      }
    }
    // With a selected section as one more item in the list, as the reducer sends it.
    const list = [...walled, { kind: 'section', ...first }]
    expect(movePanel(list, 'panel-3', inches(8), W)).toBe(list)
  })

  it('movePanel still moves a panel that stands 1/32 in off a wall: only one at the wall stays', () => {
    const panel = byId(walled, 'panel-3')
    expect(movePanel([{ ...panel, x: 1 }], 'panel-3', 0, W)[0].x).toBe(inches(8))
    expect(movePanel([{ ...panel, x: W - BOARD_T - 1 }], 'panel-3', W, W)[0].x).toBe(W - inches(8) - BOARD_T)
  })

  it('movePanel leaves it when it stops at 60 in, with nothing ending at its face', () => {
    for (const id of ['panel-3', 'panel-4']) {
      const short = shortAt(id)
      expect(movePanel(short, id, inches(36), W), id).toBe(short)
    }
  })

  it('movePanel leaves it in a space of another width', () => {
    const to = inches(80)
    const wide = refitWidth(walled, W, to)
    for (const id of ['panel-3', 'panel-4']) expect(movePanel(wide, id, inches(36), to), id).toBe(wide)
  })

  it('movePanel leaves it when it is the only part', () => {
    for (const id of ['panel-3', 'panel-4']) {
      const alone = [byId(walled, id)]
      expect(movePanel(alone, id, inches(36), W), id).toBe(alone)
    }
  })
})