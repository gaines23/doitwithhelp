import { describe, expect, it } from 'vitest'
import { toolProblems } from './tools.js'
import { CUTTING, EXPERIENCE, TOOLS, capabilities, toolUnlocks } from '../tools/index.js'
import fixtures from '../fixtures/tools.json'

const drawer = (id) => ({ id, type: 'drawer', x0: 984, x1: 1544, y0: 112, h: 320, z: 0, d: 448, contents: 'folded' })
const shelf = (id) => ({ id, type: 'shelf', x0: 0, x1: 2304, y: 1152, z: 0, d: 448 })

const LEAD = 'Drawer boxes are more than your tool answers cover yet.'

// Answers that do not cover drawers, and answers that do.
const UNKNOWN = { tools: 'unknown', cutting: 'unknown', experience: 'unknown' }
const ABLE = { tools: ['circular_saw', 'saw_guide', 'pocket_hole_jig'], cutting: 'self', experience: 'kits' }

describe('toolProblems: golden cases', () => {
  it.each(fixtures.cases)('$name', (c) => {
    const expected = c.problem === null
      ? []
      : [{ check: 'tools', severity: 'warning', parts: ['drawer-1'], message: c.problem }]
    expect(toolProblems([drawer('drawer-1')], c.profile)).toEqual(expected)
  })

  it('has cases with a problem and cases without', () => {
    expect(fixtures.cases.some((c) => c.problem !== null)).toBe(true)
    expect(fixtures.cases.some((c) => c.problem === null)).toBe(true)
  })
})

describe('toolProblems', () => {
  it('reports one problem that names every drawer, in parts order', () => {
    const parts = [drawer('drawer-2'), shelf('shelf-1'), drawer('drawer-1'), drawer('drawer-3')]
    expect(toolProblems(parts, UNKNOWN)).toEqual([{
      check: 'tools',
      severity: 'warning',
      parts: ['drawer-2', 'drawer-1', 'drawer-3'],
      message: `${LEAD} They need parts you cut yourself. They are a big step for a first build. They need a circular saw, a saw guide and a pocket-hole jig.`,
    }])
  })

  it('has no problem for a design with no drawers', () => {
    expect(toolProblems([], UNKNOWN)).toEqual([])
    expect(toolProblems([shelf('shelf-1')], UNKNOWN)).toEqual([])
  })

  it('has no problem when the answers cover drawers', () => {
    expect(capabilities(ABLE).drawers).toBe(true)
    expect(toolProblems([drawer('drawer-1'), drawer('drawer-2')], ABLE)).toEqual([])
  })

  it('does not run until all three questions have an answer', () => {
    const parts = [drawer('drawer-1')]
    for (const key of ['tools', 'cutting', 'experience']) {
      const { [key]: _left, ...profile } = UNKNOWN
      expect(toolProblems(parts, profile)).toEqual([])
    }
    expect(toolProblems(parts, {})).toEqual([])
  })

  it('does not run when the profile is not an object', () => {
    const parts = [drawer('drawer-1')]
    for (const profile of [undefined, null, 'unknown', 3, true, [], ['tools', 'cutting', 'experience']]) {
      expect(toolProblems(parts, profile)).toEqual([])
    }
  })

  it('says the store cuts were chosen only when they were', () => {
    const tools = ['circular_saw', 'saw_guide', 'pocket_hole_jig']
    expect(toolProblems([drawer('drawer-1')], { tools, cutting: 'store', experience: 'kits' })[0].message)
      .toBe(`${LEAD} They need parts you cut yourself, and you chose store cuts.`)
    expect(toolProblems([drawer('drawer-1')], { tools, cutting: 'unknown', experience: 'kits' })[0].message)
      .toBe(`${LEAD} They need parts you cut yourself.`)
  })

  it('names tools the same way toolUnlocks does', () => {
    const profile = { tools: [], cutting: 'self', experience: 'kits' }
    const tools = 'a circular saw, a saw guide and a pocket-hole jig'
    expect(toolProblems([drawer('drawer-1')], profile)[0].message).toBe(`${LEAD} They need ${tools}.`)
    expect(toolUnlocks(profile).map((unlock) => unlock.message)).toContain(`With ${tools} you could build drawers.`)
  })

  it('leaves the parts and the profile unchanged', () => {
    const parts = [drawer('drawer-1'), shelf('shelf-1')]
    const profile = { tools: ['drill'], cutting: 'store', experience: 'none' }
    const before = JSON.stringify({ parts, profile })
    toolProblems(parts, profile)
    expect(JSON.stringify({ parts, profile })).toBe(before)
  })
})

// Every profile: every subset of the tools, "unknown" and missing; every cutting and
// experience answer, and missing.
describe('toolProblems: every profile', () => {
  let toolSets = [[]]
  for (const tool of TOOLS) toolSets = [...toolSets, ...toolSets.map((set) => [...set, tool])]

  const profiles = []
  for (const tools of [...toolSets, 'unknown', undefined]) {
    for (const cutting of [...CUTTING, undefined]) {
      for (const experience of [...EXPERIENCE, undefined]) {
        const profile = {}
        if (tools !== undefined) profile.tools = tools
        if (cutting !== undefined) profile.cutting = cutting
        if (experience !== undefined) profile.experience = experience
        profiles.push(profile)
      }
    }
  }
  const parts = [drawer('drawer-1'), shelf('shelf-1'), drawer('drawer-2')]

  it('covers every answer to every question', () => {
    expect(profiles).toHaveLength(258 * 4 * 5)
  })

  it('is never an error: as an error the editor would refuse to add a drawer', () => {
    const errors = profiles.filter((profile) => toolProblems(parts, profile).some((p) => p.severity !== 'warning'))
    expect(errors.map((profile) => JSON.stringify(profile))).toEqual([])
  })

  it('reports one problem exactly when every question is answered and drawers are not covered', () => {
    const wrong = profiles.filter((profile) => {
      const answered = 'tools' in profile && 'cutting' in profile && 'experience' in profile
      const expected = answered && !capabilities(profile).drawers ? 1 : 0
      return toolProblems(parts, profile).length !== expected
    })
    expect(wrong.map((profile) => JSON.stringify(profile))).toEqual([])
  })

  it('always gives a reason after the lead, in fixed text with no numbers', () => {
    const wrong = profiles.filter((profile) => toolProblems(parts, profile).some((p) =>
      !(p.check === 'tools' && p.message.startsWith(`${LEAD} They `) && p.message.endsWith('.') && !/\d/.test(p.message)
        && JSON.stringify(p.parts) === JSON.stringify(['drawer-1', 'drawer-2']))))
    expect(wrong.map((profile) => JSON.stringify(profile))).toEqual([])
  })

  it('has no problem without a drawer, whatever the answers', () => {
    const wrong = profiles.filter((profile) => toolProblems([shelf('shelf-1')], profile).length > 0)
    expect(wrong.map((profile) => JSON.stringify(profile))).toEqual([])
  })
})
