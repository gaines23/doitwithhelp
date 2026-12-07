import { describe, expect, it } from 'vitest'
import { buildProblems, canBuild, CHECK_DEFAULTS } from './index.js'
import { balanced } from '../solve/balanced.js'
import { hanging } from '../solve/hanging.jsx'
import { shelving } from '../solve/shelving.jsx'
import fixtures from '../fixtures/buildability.json'

const zone = (w, h, d) => ({
  width: { value: w * 32, source: 'entered' },
  height: { value: h * 32, source: 'entered' },
  depth: { value: d * 32, source: 'entered' },
})

describe('buildProblems: golden cases', () => {
  for (const c of fixtures.cases) {
    it(c.name, () => {
      expect(buildProblems(c.design)).toEqual(c.problems)
    })
  }
})

describe('buildProblems: layouts', () => {
  const layouts = { balanced, hanging, shelving }
  const sizes = [[34, 60, 19.75], [48, 84, 22], [60, 90, 24], [72, 96, 24], [95.5, 108, 26], [144, 120, 30]]

  for (const [name, layout] of Object.entries(layouts)) {
    for (const drawers of [true, false]) {
      it.each(sizes)(`${name}, drawers ${drawers ? 'on' : 'off'}, has no problems at %s x %s x %s in`, async (w, h, d) => {
        const { parts, reason } = await layout(zone(w, h, d), { drawers })
        expect(reason).toBeNull()
        expect(buildProblems({ zone: zone(w, h, d), parts })).toEqual([])
      })
    }
  }
})

describe('buildProblems', () => {
  const lowRod = {
    zone: zone(72, 96, 24),
    parts: [{ id: 'rod-1', type: 'rod', x0: 0, x1: 2304, y: 1120, z: 352, contents: 'mixed' }],   // 35 in up
  }

  it('reads its limits from the settings', () => {
    expect(buildProblems(lowRod)).toEqual([])
    expect(buildProblems(lowRod, { ...CHECK_DEFAULTS, hangMin: 36 })).toEqual([
      { check: 'clearance', severity: 'warning', parts: ['rod-1'], message: 'A rod has less than 36 in of hanging room under it.' },
    ])
  })

  it('leaves the design it was given unchanged', () => {
    const design = fixtures.cases.find((c) => c.problems.length > 0).design
    const before = JSON.stringify(design)
    buildProblems(design)
    expect(JSON.stringify(design)).toBe(before)
  })

  it('has no problems for a space with no parts', () => {
    expect(buildProblems({ zone: zone(72, 96, 24), parts: [] })).toEqual([])
  })

  it('skips a part type it does not know', () => {
    const parts = [{ id: 'hook-1', type: 'hook', x: -50, y: 9999 }]
    expect(buildProblems({ zone: zone(72, 96, 24), parts })).toEqual([])
  })
})

describe('canBuild', () => {
  const warning = { check: 'clearance', severity: 'warning', parts: ['rod-1'], message: '' }
  const error = { check: 'overlap', severity: 'error', parts: ['rod-1', 'shelf-1'], message: '' }

  it('lets a design with no problems, or only warnings, go on', () => {
    expect(canBuild([])).toBe(true)
    expect(canBuild([warning, warning])).toBe(true)
  })

  it('stops a design with an error', () => {
    expect(canBuild([warning, error])).toBe(false)
  })
})
