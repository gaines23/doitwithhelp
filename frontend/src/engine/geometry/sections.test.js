import { describe, expect, it } from 'vitest'
import { atSideWall, sections } from './sections.jsx'
import fixtures from '../fixtures/sections.json'

describe('sections: golden cases', () => {
  for (const c of fixtures.cases) {
    it(c.name, () => {
      expect(sections(c.parts, c.width, c.boardT)).toEqual(c.sections)
    })
  }
})

describe('sections', () => {
  it('leaves the parts it was given unchanged', () => {
    const parts = [
      { id: 'panel-2', type: 'panel', x: 1544 },
      { id: 'panel-1', type: 'panel', x: 960 },
    ]
    sections(parts, 2304, 24)
    expect(parts.map((p) => p.id)).toEqual(['panel-2', 'panel-1'])
  })

  it('returns no sections while the width is missing', () => {
    expect(sections([], null, 24)).toEqual([])
  })
})

describe('atSideWall', () => {
  const panel = (x) => ({ id: 'panel-1', type: 'panel', x, h: 2664, z: 0, d: 448 })

  it('is true for a panel with its left face on the left wall, or its right face on the right wall', () => {
    expect(atSideWall(panel(0), 2304, 24)).toBe(true)
    expect(atSideWall(panel(2280), 2304, 24)).toBe(true)
  })

  it('is false for a panel anywhere else, even 1/32 in off a wall', () => {
    for (const x of [1, 23, 24, 960, 2279, 2281, 2304]) expect(atSideWall(panel(x), 2304, 24), `at ${x}`).toBe(false)
  })

  it('reads the right wall from the width and the board thickness it is given', () => {
    expect(atSideWall(panel(2280), 2560, 24)).toBe(false)
    expect(atSideWall(panel(2536), 2560, 24)).toBe(true)
    expect(atSideWall(panel(2288), 2304, 16)).toBe(true)
    expect(atSideWall(panel(2280), 2304, 16)).toBe(false)
  })
})