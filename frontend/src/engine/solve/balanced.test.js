import { describe, expect, it } from 'vitest'
import { balanced } from './balanced.js'
import fixtures from '../fixtures/balanced.json'

const zone = (w, h, d) => ({
  width: { value: w * 32, source: 'entered' },
  height: { value: h * 32, source: 'entered' },
  depth: { value: d * 32, source: 'entered' },
})

// The parts of one type, as a list of one field in inches.
const inches = (parts, type, field) => parts.filter((p) => p.type === type).map((p) => p[field] / 32)

describe('balanced: golden cases', () => {
  for (const c of fixtures.cases) {
    it(c.name, async () => {
      expect(await balanced(c.zone, c.options)).toEqual({ parts: c.parts, reason: null })
    })
  }
})

describe('balanced: height', () => {
  it('starts the tower shelves at 12 in when there are no drawers', async () => {
    const { parts } = await balanced(zone(72, 96, 24), { drawers: false })
    expect(inches(parts, 'shelf', 'y')).toEqual([12, 24, 36, 48, 60, 72, 84])
    expect(parts.filter((p) => p.type === 'drawer' || p.type === 'kick')).toEqual([])
  })

  it('keeps the top shelf within reach under a higher ceiling', async () => {
    const at96 = await balanced(zone(72, 96, 24), { drawers: true })
    const at120 = await balanced(zone(72, 120, 24), { drawers: true })
    expect(at120).toEqual(at96)
  })

  it('lowers the top shelf under a 90 in ceiling and hangs one rod in each bay', async () => {
    const { parts } = await balanced(zone(72, 90, 24), { drawers: true })
    expect(inches(parts, 'shelf', 'y')).toEqual([36, 48, 60, 78])
    expect(inches(parts, 'panel', 'h')).toEqual([77.25, 77.25])
    expect(inches(parts, 'rod', 'y')).toEqual([68, 68])
  })
})

describe('balanced: width', () => {
  it('moves the tower with the width', async () => {
    const { parts } = await balanced(zone(60, 96, 24), { drawers: true })
    expect(inches(parts, 'panel', 'x')).toEqual([25, 40.25])
    expect(inches(parts, 'rod', 'x1')).toEqual([25, 25, 60])
  })
})

describe('balanced: limits', () => {
  it.each([
    ['zone-incomplete', {}],
    ['too-low', zone(72, 60 - 1 / 32, 24)],
    ['too-narrow', zone(34 - 1 / 32, 96, 24)],
    ['too-shallow', zone(72, 96, 19.75 - 1 / 32)],
  ])('returns %s and no parts', async (reason, z) => {
    expect(await balanced(z, { drawers: true })).toEqual({ parts: [], reason })
  })

  it('fits the smallest space: 34 x 60 x 19.75 in', async () => {
    const { parts, reason } = await balanced(zone(34, 60, 19.75), { drawers: true })
    expect(reason).toBeNull()
    expect(parts.length).toBeGreaterThan(0)
  })
})
