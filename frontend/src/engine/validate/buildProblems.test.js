import { describe, expect, it } from 'vitest'
import { buildProblems, canBuild, CHECK_DEFAULTS, drawerTravel } from './index.js'
import { DOOR_TYPES } from '../schema.js'
import { balanced } from '../solve/balanced.jsx'
import { hanging } from '../solve/hanging.jsx'
import { shelving } from '../solve/shelving.jsx'
import fixtures from '../fixtures/buildability.json'
import travelFixtures from '../fixtures/drawer_travel.json'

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
  const sizes = [[36, 60, 19.75], [48, 84, 22], [60, 90, 24], [72, 96, 24], [95.5, 108, 26], [144, 120, 30]]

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
  // One rod from wall to wall with no panels: only the walls hold it, at both ends.
  const lowRod = {
    zone: zone(72, 96, 24),
    parts: [{ id: 'rod-1', type: 'rod', x0: 0, x1: 2304, y: 1120, z: 352, contents: 'mixed' }],   // 35 in up
  }
  const wallHeld = (wall) => ({
    check: 'wall', severity: 'warning', parts: ['rod-1'],
    message: `A shelf or rod end at the ${wall} wall is held only by the wall. The cut list has no board or fixings for it.`,
  })

  it('reads its limits from the settings', () => {
    expect(buildProblems(lowRod)).toEqual([wallHeld('left'), wallHeld('right')])
    expect(buildProblems(lowRod, { ...CHECK_DEFAULTS, hangMin: 36 })).toEqual([
      { check: 'clearance', severity: 'warning', parts: ['rod-1'], message: 'A rod has less than 36 in of hanging room under it.' },
      wallHeld('left'),
      wallHeld('right'),
    ])
  })

  it('warns about an end held only by a wall once for each side wall, and still lets the design be built', () => {
    // A tower panel with a rod to the left wall and a top shelf from wall to wall.
    const parts = [
      { id: 'panel-1', type: 'panel', x: 960, h: 2664, z: 0, d: 448 },
      { id: 'shelf-1', type: 'shelf', x0: 0, x1: 2304, y: 2688, z: 0, d: 448, contents: 'bins' },
      { id: 'rod-1', type: 'rod', x0: 0, x1: 960, y: 2176, z: 352, contents: 'mixed' },
    ]
    const problems = buildProblems({ zone: zone(72, 96, 24), parts })
    expect(problems.map((p) => [p.check, p.severity, p.parts])).toEqual([
      ['wall', 'warning', ['shelf-1', 'rod-1']],
      ['wall', 'warning', ['shelf-1']],
    ])
    expect(canBuild(problems)).toBe(true)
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

describe('buildProblems: obstacles', () => {
  const shelf = { id: 'shelf-1', type: 'shelf', x0: 0, x1: 2304, y: 1152, z: 0, d: 448, contents: 'folded' }   // 36 in up
  const marked = (obstacle) => ({
    zone: { ...zone(72, 96, 24), obstacles: [{ id: 'o-1', source: 'measured', z0: 0, z1: 16, ...obstacle }] },
    parts: [shelf],
  })
  const outlet = { kind: 'outlet', x0: 320, x1: 416, y0: 1100, y1: 1200 }
  // The shelf runs wall to wall with no panels, so every design here also has the warnings
  // for ends held only by a wall. These tests are about the obstacle: they leave those out.
  const found = (design) => buildProblems(design).filter((p) => p.check !== 'wall')

  it('reports a part in an obstacle as an error, with the id of the obstacle', () => {
    expect(found(marked(outlet))).toEqual([
      { check: 'obstacle', severity: 'error', parts: ['shelf-1'], message: 'A shelf runs into the outlet.', obstacles: ['o-1'] },
    ])
  })

  it('has no problem for a part beside, under or in front of an obstacle', () => {
    expect(found(marked({ ...outlet, y0: 1152, y1: 1280 }))).toEqual([])          // sits on the shelf
    expect(found(marked({ ...outlet, y0: 200, y1: 1128 }))).toEqual([])           // up to its underside
    expect(found(marked({ ...outlet, z0: 448, z1: 500 }))).toEqual([])            // against its front edge
    expect(found({ ...marked(outlet), parts: [{ ...shelf, x0: 416 }] }).map((p) => p.check)).toEqual(['support'])
  })

  it('places an obstacle from the wall it was measured from', () => {
    const fromRight = { ...outlet, x0: 0, x1: 96, from: { x: 'right' } }   // the last 3 in before the right wall
    expect(found(marked(fromRight)).map((p) => p.check)).toEqual(['obstacle'])
    const short = { ...marked(fromRight), parts: [{ ...shelf, x1: 2208 }] }
    expect(found(short).map((p) => p.check)).toEqual(['support'])   // it stops at the obstacle
  })

  it('names a kind it does not know like any other marked thing', () => {
    expect(buildProblems(marked({ ...outlet, kind: 'chimney' }))[0].message).toBe('A shelf runs into something you marked.')
  })

  it('has no obstacle problems for a space with none marked, or with an empty list', () => {
    expect(found({ zone: zone(72, 96, 24), parts: [shelf] })).toEqual([])
    expect(found({ zone: { ...zone(72, 96, 24), obstacles: [] }, parts: [shelf] })).toEqual([])
  })
})

describe('buildProblems: doors', () => {
  const measured = (value) => ({ value, source: 'measured' })
  const returns = { left: measured(120), right: measured(120) }   // 3 3/4 in each
  // One drawer on a toe kick from x0 to x1, 14 in deep. Fully open it reaches 26 in from the back wall.
  const stack = (x0, x1) => [
    { id: 'kick-1', type: 'kick', x0, x1, h: 112, z: 372 },
    { id: 'drawer-1', type: 'drawer', x0, x1, y0: 112, h: 339, z: 0, d: 448, contents: 'folded' },
  ]
  const design = (type, parts, opening = returns, depth = 24) => ({
    zone: { ...zone(72, 96, depth), opening }, doors: { planned: type }, parts,
  })
  const checks = (...args) => buildProblems(...args).map((p) => `${p.check} ${p.severity}`)

  it('checks drawers against the doors only when the design says what doors it has', () => {
    const { zone: withOpening, doors, parts } = design('sliding', stack(984, 1544))
    const bare = zone(72, 96, 24)
    expect(buildProblems({ zone: bare, parts })).toEqual([])
    expect(buildProblems({ zone: bare, doors: {}, parts })).toEqual([])
    expect(checks({ zone: bare, doors, parts })).toEqual(['door warning'])
    expect(checks({ zone: withOpening, doors, parts })).toEqual(['door error'])
  })

  it('has no door problems for the layouts in a space deep enough for the drawers to open inside it', async () => {
    for (const type of DOOR_TYPES) {
      const { parts } = await balanced(zone(72, 96, 30), { drawers: true })
      expect(buildProblems(design(type, parts, returns, 30))).toEqual([])
    }
  })

  it('reports each drawer of the Balanced layout behind sliding doors in a 24 in deep space', async () => {
    const { parts } = await balanced(zone(72, 96, 24), { drawers: true })
    const problems = buildProblems(design('sliding', parts))
    expect(problems.map((p) => p.parts)).toEqual([['drawer-1'], ['drawer-2'], ['drawer-3']])
    expect(problems.every((p) => p.check === 'door' && p.severity === 'error')).toBe(true)
  })

  it('checks only the return walls for doors that leave the whole opening clear, and for a type it does not know', () => {
    for (const type of ['none', 'pocket', 'hinged', 'accordion', 'curtain']) {
      expect(buildProblems(design(type, stack(984, 1544)))).toEqual([])
      expect(checks(design(type, stack(0, 960)))).toEqual(['door error'])
    }
  })

  it('reads the return wall it guesses from the settings', () => {
    const drawer = design('hinged', stack(96, 960), {})   // 3 in from the left wall
    expect(checks(drawer)).toEqual(['door warning'])
    expect(buildProblems(drawer, { ...CHECK_DEFAULTS, returnGuess: 3 })).toEqual([])
  })

  it('reads how far a sliding panel stops short of the middle from the settings', () => {
    const drawer = design('sliding', stack(120, 1136))   // 1/2 in short of the middle of the opening
    expect(checks(drawer)).toEqual(['door error'])
    expect(buildProblems(drawer, { ...CHECK_DEFAULTS, slidingOverlap: 0.5 })).toEqual([])
  })

  it('reads the fold of a bifold door from the settings as a ratio, and the leaf thickness in inches', () => {
    const drawer = design('bifold', stack(200, 960))   // 2 1/2 in inside the left edge of the opening
    expect(checks(drawer)).toEqual(['door error'])
    expect(buildProblems(drawer, { ...CHECK_DEFAULTS, bifoldFold: 0.1 })).toEqual([])                   // 1.6 + 0.55 in
    expect(checks(drawer, { ...CHECK_DEFAULTS, bifoldFold: 0.1, bifoldLeafT: 1 })).toEqual(['door error'])   // 1.6 + 1 in
  })

  it('reads the gap behind a drawer box from the settings', () => {
    const drawer = design('sliding', stack(984, 1544), returns, 25)
    expect(checks(drawer)).toEqual(['door error'])                                          // opens to 26 in
    expect(buildProblems(drawer, { ...CHECK_DEFAULTS, drawerRearGap: 2.25 })).toEqual([])   // opens to 25 in
  })

  it('does not look at a drawer too shallow to pull out at all', () => {
    const [kick, drawer] = stack(984, 1544)
    const stub = { ...drawer, z: 728, d: 40 }   // 1 1/4 in deep, at the front of the space
    expect(buildProblems(design('sliding', [{ ...kick, z: 730 }, stub]))).toEqual([])
  })
})

describe('buildProblems: the readings of the space', () => {
  const measured = (value) => ({ value, source: 'measured' })
  const opening = (width) => ({ left: measured(120), width: measured(width), right: measured(120) })
  const space = (width) => ({ zone: { ...zone(72, 96, 24), opening: opening(width) }, parts: [] })
  const sumOff = {
    check: 'zone', severity: 'warning', parts: [],
    message: "The opening and the two return walls don't add up to the width. Check those readings.",
  }

  it('reads the slack between the opening and the width from the settings', () => {
    expect(buildProblems(space(2032))).toEqual([sumOff])   // 1 in short
    expect(buildProblems(space(2032), { ...CHECK_DEFAULTS, openingSlack: 1 })).toEqual([])
  })

  it('warns, and so lets the design go on', () => {
    expect(canBuild(buildProblems(space(2032)))).toBe(true)
  })

  it('counts a return wall of 0 in the sum', () => {
    const flush = { left: measured(0), width: measured(2304), right: measured(0) }
    expect(buildProblems({ zone: { ...zone(72, 96, 24), opening: flush }, parts: [] })).toEqual([])
    expect(buildProblems({ zone: { ...zone(72, 96, 24), opening: { ...flush, width: measured(2200) } }, parts: [] })).toEqual([sumOff])
  })

  it('reports no obstacle outside a space it is inside of, or measured wall to wall across', () => {
    const inside = { id: 'o-1', kind: 'vent', source: 'measured', x0: 0, x1: 2304, y0: 0, y1: 3072, z0: 0, z1: 768 }
    const across = { ...inside, x1: 9999, from: { x: 'both' } }
    expect(buildProblems({ zone: { ...zone(72, 96, 24), obstacles: [inside, across] }, parts: [] })).toEqual([])
  })

  it('leaves a design with doors, an opening and obstacles unchanged', () => {
    const design = fixtures.cases.find((c) => c.name.startsWith('order:')).design
    const before = JSON.stringify(design)
    expect(buildProblems(design).length).toBeGreaterThan(3)
    expect(JSON.stringify(design)).toBe(before)
  })
})

describe('buildProblems: tool answers', () => {
  it('puts the tools problem after the door problems and before the zone ones', () => {
    const { design } = fixtures.cases.find((c) => c.name.startsWith('order:'))
    const unknown = { tools: 'unknown', cutting: 'unknown', experience: 'unknown' }
    const checks = buildProblems({ ...design, tool_profile: unknown }).map((p) => p.check)
    expect(checks.filter((check) => ['door', 'tools', 'zone'].includes(check)).join()).toMatch(/^(door,)+tools(,zone)+$/)
    expect(checks.filter((check) => check === 'tools')).toHaveLength(1)
  })

  it('never stops the build: the tools problem is a warning', () => {
    const { design } = fixtures.cases.find((c) => c.name.startsWith('tools: every question'))
    expect(canBuild(buildProblems(design))).toBe(true)
  })
})

describe('drawerTravel', () => {
  for (const c of travelFixtures.cases) {
    it(c.name, () => {
      expect(drawerTravel(c.design)).toEqual(c.travel)
    })
  }

  it('stops exactly the drawers the door check reports, for every layout and kind of door', async () => {
    const measured = (value) => ({ value, source: 'measured' })
    for (const layout of [balanced, shelving]) {
      for (const [w, h, d] of [[48, 84, 22], [72, 96, 24], [72, 96, 26], [95.5, 108, 30]]) {
        const { parts } = await layout(zone(w, h, d), { drawers: true })
        for (const type of [...DOOR_TYPES, '']) {
          for (const opening of [undefined, {}, { left: measured(0), right: measured(400) }]) {
            const design = { zone: { ...zone(w, h, d), opening }, doors: { planned: type }, parts }
            const travel = drawerTravel(design)
            const stopped = Object.keys(travel).filter((id) => travel[id].open < travel[id].full)
            const reported = buildProblems(design).filter((p) => p.check === 'door').flatMap((p) => p.parts)
            expect(stopped).toEqual([...new Set(reported)])
            expect(Object.keys(travel)).toEqual(parts.filter((p) => p.type === 'drawer').map((p) => p.id))
          }
        }
      }
    }
  })

  it('reads its sizes from the settings and leaves the design unchanged', () => {
    const { design } = travelFixtures.cases.find((c) => c.name.startsWith('behind the middle of sliding doors: '))
    const before = JSON.stringify(design)
    expect(drawerTravel(design, { ...CHECK_DEFAULTS, drawerRearGap: 2 })).toEqual({ 'drawer-1': { full: 360, open: 320 } })
    expect(JSON.stringify(design)).toBe(before)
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
