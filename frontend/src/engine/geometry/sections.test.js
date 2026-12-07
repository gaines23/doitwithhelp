import { describe, expect, it } from 'vitest'
import { sections } from './sections.jsx'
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
