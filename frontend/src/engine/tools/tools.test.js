import { describe, expect, it } from 'vitest'
import { CUTTING, EXPERIENCE, TOOLS, capabilities, drawerGaps, grade, toolList, toolUnlocks, validateToolProfile } from './index.js'
import fixtures from '../fixtures/tools.json'
import toolListFixtures from '../fixtures/tool_list.json'
import shapeFixtures from '../fixtures/tool_profile.json'

// ---------- every profile ----------

// Every subset of a list, as lists in the list's order.
function subsetsOf(list) {
  let sets = [[]]
  for (const item of list) sets = [...sets, ...sets.map((set) => [...set, item])]
  return sets
}

const TOOL_SETS = subsetsOf(TOOLS)                                  // all 256
const MISSING = Symbol('missing')                                   // a key that is not in the profile
const TOOL_ANSWERS = [...TOOL_SETS, 'unknown', MISSING]
const CUTTING_ANSWERS = [...CUTTING, MISSING]
const EXPERIENCE_ANSWERS = [...EXPERIENCE, MISSING]

function profileOf(tools, cutting, experience) {
  const profile = {}
  if (tools !== MISSING) profile.tools = tools
  if (cutting !== MISSING) profile.cutting = cutting
  if (experience !== MISSING) profile.experience = experience
  return profile
}

// Every profile there is: 258 tool answers x 4 cutting answers x 5 experience answers.
const PROFILES = TOOL_ANSWERS.flatMap((tools) =>
  CUTTING_ANSWERS.flatMap((cutting) =>
    EXPERIENCE_ANSWERS.map((experience) => profileOf(tools, cutting, experience))))

const CUTS_ORDER = ['store', 'guided']
const JOINERY_ORDER = ['screws', 'pocket', 'dado']

// Whether grade `a` gives no more than grade `b` in every way.
function atMost(a, b) {
  return CUTS_ORDER.indexOf(a.cuts) <= CUTS_ORDER.indexOf(b.cuts)
    && JOINERY_ORDER.indexOf(a.joinery) <= JOINERY_ORDER.indexOf(b.joinery)
    && Number(a.drawers) <= Number(b.drawers)
    && a.level <= b.level
}

// How each gain shows in the capabilities and the tools, written out again here so the
// test does not lean on the code it checks. Pocket-hole joints come with the jig alone.
const HAS_GAIN = {
  cuts: (can) => can.cuts === 'guided',
  pocket: (can, tools) => tools.includes('pocket_hole_jig'),
  dado: (can) => can.joinery === 'dado',
  drawers: (can) => can.drawers === true,
}

const owned = (profile) => (Array.isArray(profile.tools) ? profile.tools : [])
const withTools = (profile, extra) => ({ ...profile, tools: [...owned(profile), ...extra] })
const show = (profile) => JSON.stringify(profile)

describe('every profile', () => {
  it('covers every answer to every question', () => {
    expect(TOOL_SETS).toHaveLength(256)
    expect(PROFILES).toHaveLength(258 * 4 * 5)
    expect(new Set(PROFILES.map(show)).size).toBe(PROFILES.length)
  })

  it('gives capabilities and a grade of the documented shape', () => {
    const bad = PROFILES.filter((profile) => {
      const can = capabilities(profile)
      const g = grade(profile)
      return !(CUTS_ORDER.includes(can.cuts) && JOINERY_ORDER.includes(can.joinery) && typeof can.drawers === 'boolean'
        && Array.isArray(can.needs) && [1, 2, 3].includes(g.level)
        && JSON.stringify(g) === JSON.stringify({ level: g.level, name: g.name, ...can }))
    })
    expect(bad.map(show)).toEqual([])
  })

  it('never lowers cuts, joinery, drawers or level when a tool is added', () => {
    const lowered = []
    for (const profile of PROFILES) {
      if (!Array.isArray(profile.tools)) continue
      for (const tool of TOOLS) {
        if (profile.tools.includes(tool)) continue
        if (!atMost(grade(profile), grade(withTools(profile, [tool])))) lowered.push(`${show(profile)} + ${tool}`)
      }
    }
    expect(lowered).toEqual([])
  })

  it('never gives more for unknown or missing tools than for any list of tools', () => {
    const more = []
    for (const profile of PROFILES) {
      if (Array.isArray(profile.tools)) continue
      for (const tools of TOOL_SETS) {
        if (!atMost(grade(profile), grade({ ...profile, tools }))) more.push(`${show(profile)} vs ${tools}`)
      }
    }
    expect(more).toEqual([])
  })

  it('never gives more for unknown or missing cutting than for self or store', () => {
    const more = []
    for (const profile of PROFILES) {
      if (profile.cutting === 'self' || profile.cutting === 'store') continue
      for (const cutting of ['self', 'store']) {
        if (!atMost(grade(profile), grade({ ...profile, cutting }))) more.push(`${show(profile)} vs ${cutting}`)
      }
    }
    expect(more).toEqual([])
  })

  it('never gives more for unknown or missing experience than for none, kits or built', () => {
    const more = []
    for (const profile of PROFILES) {
      if (['none', 'kits', 'built'].includes(profile.experience)) continue
      for (const experience of ['none', 'kits', 'built']) {
        if (!atMost(grade(profile), grade({ ...profile, experience }))) more.push(`${show(profile)} vs ${experience}`)
      }
    }
    expect(more).toEqual([])
  })

  it('treats a missing answer exactly like unknown', () => {
    const different = []
    for (const profile of PROFILES) {
      const unknown = { tools: 'unknown', cutting: 'unknown', experience: 'unknown', ...profile }
      for (const fn of [capabilities, grade, drawerGaps, toolUnlocks]) {
        if (JSON.stringify(fn(profile)) !== JSON.stringify(fn(unknown))) different.push(`${fn.name} ${show(profile)}`)
      }
    }
    expect(different).toEqual([])
  })

  it('never lowers anything with more experience', () => {
    const lowered = []
    for (const profile of PROFILES) {
      const none = grade({ ...profile, experience: 'none' })
      const kits = grade({ ...profile, experience: 'kits' })
      const built = grade({ ...profile, experience: 'built' })
      if (!atMost(none, kits) || !atMost(kits, built)) lowered.push(show(profile))
    }
    expect(lowered).toEqual([])
  })

  it('never yields dado joinery without experience "built"', () => {
    const dado = PROFILES.filter((profile) => profile.experience !== 'built' && capabilities(profile).joinery === 'dado')
    expect(dado.map(show)).toEqual([])
    // The rule is not empty: some profile does reach dado.
    expect(PROFILES.some((profile) => capabilities(profile).joinery === 'dado')).toBe(true)
  })

  it('gives the same capabilities and grade with and without a table saw', () => {
    const changed = []
    for (const profile of PROFILES) {
      if (!Array.isArray(profile.tools) || profile.tools.includes('table_saw')) continue
      const withSaw = withTools(profile, ['table_saw'])
      if (JSON.stringify(capabilities(withSaw)) !== JSON.stringify(capabilities(profile))) changed.push(show(profile))
      if (JSON.stringify(grade(withSaw)) !== JSON.stringify(grade(profile))) changed.push(show(profile))
    }
    expect(changed).toEqual([])
  })

  it('gives drawers with all eight tools exactly when cutting is self and experience is kits or built', () => {
    const wrong = []
    for (const cutting of CUTTING_ANSWERS) {
      for (const experience of EXPERIENCE_ANSWERS) {
        const profile = profileOf([...TOOLS], cutting, experience)
        const expected = cutting === 'self' && (experience === 'kits' || experience === 'built')
        if (capabilities(profile).drawers !== expected) wrong.push(show(profile))
      }
    }
    expect(wrong).toEqual([])
  })

  it('lists exactly the basic tools that are not owned as needs, and they never gate anything', () => {
    const wrong = []
    for (const profile of PROFILES) {
      const expected = ['drill', 'level', 'stud_finder'].filter((tool) => !owned(profile).includes(tool))
      if (JSON.stringify(capabilities(profile).needs) !== JSON.stringify(expected)) wrong.push(show(profile))

      const { needs: _needs, ...rest } = grade(profile)
      const { needs: _all, ...withBasics } = grade(withTools(profile, expected))
      if (JSON.stringify(rest) !== JSON.stringify(withBasics)) wrong.push(`gated: ${show(profile)}`)
    }
    expect(wrong).toEqual([])
  })

  it('says why whenever drawers are not covered', () => {
    const silent = PROFILES.filter((profile) => {
      if (capabilities(profile).drawers) return false
      const gaps = drawerGaps(profile)
      return !(gaps.cutting || gaps.experience || gaps.toolSets.length > 0)
    })
    expect(silent.map(show)).toEqual([])
  })

  it('reports drawer gaps that are true: each tool set is missing, enough, and as small as any', () => {
    const wrong = []
    for (const profile of PROFILES) {
      const gaps = drawerGaps(profile)
      if (gaps.cutting !== (profile.cutting !== 'self')) wrong.push(`cutting: ${show(profile)}`)
      if (gaps.experience !== (profile.experience !== 'kits' && profile.experience !== 'built')) wrong.push(`experience: ${show(profile)}`)

      // Worked out again by trying every set of missing tools.
      const missing = TOOLS.filter((tool) => !owned(profile).includes(tool))
      const experience = profile.experience === 'built' ? 'built' : 'kits'   // a first build is taken as kits
      const enough = subsetsOf(missing).filter((set) =>
        capabilities({ tools: [...owned(profile), ...set], cutting: 'self', experience }).drawers)
      const size = Math.min(...enough.map((set) => set.length))
      const expected = size === 0 ? [] : enough.filter((set) => set.length === size)
      const sorted = (sets) => sets.map((set) => set.join(',')).sort()
      if (JSON.stringify(sorted(gaps.toolSets)) !== JSON.stringify(sorted(expected))) wrong.push(`toolSets: ${show(profile)}`)
      if (gaps.toolSets.some((set) => set.length === 0)) wrong.push(`empty set: ${show(profile)}`)
    }
    expect(wrong).toEqual([])
  })

  it('never names a table saw in an unlock', () => {
    const named = PROFILES.filter((profile) => toolUnlocks(profile).some((unlock) => unlock.tools.includes('table_saw')))
    expect(named.map(show)).toEqual([])
  })

  it('reports only unlocks that are real: missing tools, whose addition gives each gain the profile lacked', () => {
    const wrong = []
    for (const profile of PROFILES) {
      const now = capabilities(profile)
      for (const unlock of toolUnlocks(profile)) {
        const after = capabilities(withTools(profile, unlock.tools))
        const label = `${show(profile)} + ${unlock.tools}`
        if (unlock.tools.length === 0 || unlock.gains.length === 0) wrong.push(`empty: ${label}`)
        if (unlock.tools.some((tool) => owned(profile).includes(tool) || !TOOLS.includes(tool))) wrong.push(`not missing: ${label}`)
        for (const gain of unlock.gains) {
          if (HAS_GAIN[gain](now, owned(profile))) wrong.push(`already had ${gain}: ${label}`)
          if (!HAS_GAIN[gain](after, [...owned(profile), ...unlock.tools])) wrong.push(`no ${gain}: ${label}`)
          // Minimal: no smaller set inside this one gives the gain.
          const smaller = subsetsOf(unlock.tools).filter((set) => set.length < unlock.tools.length)
          const gives = (set) => HAS_GAIN[gain](capabilities(withTools(profile, set)), [...owned(profile), ...set])
          if (smaller.some(gives)) wrong.push(`not minimal for ${gain}: ${label}`)
        }
      }
    }
    expect(wrong).toEqual([])
  })

  it('reports every minimal set for every gain the profile lacks, and nothing an answer blocks', () => {
    const wrong = []
    for (const profile of PROFILES) {
      const now = capabilities(profile)
      const unlocks = toolUnlocks(profile)
      const missing = TOOLS.filter((tool) => !owned(profile).includes(tool))
      const sets = subsetsOf(missing).map((set) => ({ set, can: capabilities(withTools(profile, set)) }))

      for (const gain of Object.keys(HAS_GAIN)) {
        const reported = unlocks.filter((unlock) => unlock.gains.includes(gain)).map((unlock) => unlock.tools.join(',')).sort()
        const has = (can, set) => HAS_GAIN[gain](can, [...owned(profile), ...set])
        const giving = has(now, []) ? [] : sets.filter(({ set, can }) => has(can, set)).map(({ set }) => set)
        const minimal = giving.filter((set) => !giving.some((other) => other.length < set.length && other.every((tool) => set.includes(tool))))
        const expected = minimal.map((set) => set.join(',')).sort()
        if (JSON.stringify(reported) !== JSON.stringify(expected)) wrong.push(`${gain}: ${show(profile)}`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('lists unlocks once each, by set size and then in TOOLS order, with gains in a fixed order', () => {
    const wrong = []
    const rank = (tools) => [tools.length, ...tools.map((tool) => TOOLS.indexOf(tool))]
    const before = (a, b) => {
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        if (a[i] !== b[i]) return a[i] < b[i]
      }
      return false   // the same set twice
    }
    for (const profile of PROFILES) {
      const unlocks = toolUnlocks(profile)
      for (let i = 0; i < unlocks.length; i++) {
        const { tools, gains } = unlocks[i]
        if (i > 0 && !before(rank(unlocks[i - 1].tools), rank(tools))) wrong.push(`order: ${show(profile)}`)
        if (JSON.stringify(tools) !== JSON.stringify(TOOLS.filter((tool) => tools.includes(tool)))) wrong.push(`tool order: ${show(profile)}`)
        if (JSON.stringify(gains) !== JSON.stringify(Object.keys(HAS_GAIN).filter((gain) => gains.includes(gain)))) wrong.push(`gain order: ${show(profile)}`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('reaches no gain through tools when cutting is not self, except pocket-hole joints', () => {
    const wrong = PROFILES.filter((profile) => profile.cutting !== 'self'
      && toolUnlocks(profile).some((unlock) => unlock.gains.some((gain) => gain !== 'pocket')))
    expect(wrong.map(show)).toEqual([])
  })

  it('passes the shape check for every profile', () => {
    const invalid = PROFILES.filter((profile) => validateToolProfile(profile).length > 0)
    expect(invalid.map(show)).toEqual([])
  })

  it('leaves the profile it was given unchanged', () => {
    const changed = []
    for (const profile of PROFILES) {
      const before = show(profile)
      capabilities(profile)
      grade(profile)
      drawerGaps(profile)
      toolUnlocks(profile)
      if (show(profile) !== before) changed.push(before)
    }
    expect(changed).toEqual([])
  })
})

// ---------- toolList ----------

describe('toolList: golden cases', () => {
  it.each(toolListFixtures.cases)('$name', (c) => {
    expect(toolList(c.profile)).toEqual(c.tools)
  })
})

describe('toolList', () => {
  const BASIC = ['drill', 'level', 'stud_finder']
  const SAWS = ['circular_saw', 'saw_guide']

  it('lists a tape measure first, then the basics, then the saws only when the user cuts', () => {
    for (const profile of PROFILES) {
      const expected = ['tape_measure', ...BASIC, ...(profile.cutting === 'self' ? SAWS : [])]
      expect(toolList(profile).map((entry) => entry.tool), show(profile)).toEqual(expected)
    }
  })

  it('says have, get or unknown from the tools answer alone, and a tape measure is always had', () => {
    for (const profile of PROFILES) {
      for (const { tool, status } of toolList(profile)) {
        let expected = 'unknown'
        if (tool === 'tape_measure') expected = 'have'
        else if (Array.isArray(profile.tools)) expected = profile.tools.includes(tool) ? 'have' : 'get'
        expect(status, `${show(profile)} ${tool}`).toBe(expected)
      }
    }
  })

  it('agrees with capabilities on which basics are missing', () => {
    for (const profile of PROFILES.filter((p) => Array.isArray(p.tools))) {
      const toGet = toolList(profile).filter((entry) => entry.status === 'get' && BASIC.includes(entry.tool)).map((entry) => entry.tool)
      expect(toGet, show(profile)).toEqual(capabilities(profile).needs)
    }
  })

  it('never lists a tool that no plan needs today', () => {
    const listed = new Set(PROFILES.flatMap((profile) => toolList(profile).map((entry) => entry.tool)))
    expect([...listed].sort()).toEqual(['circular_saw', 'drill', 'level', 'saw_guide', 'stud_finder', 'tape_measure'])
  })

  it('reads a profile that is missing or not an object as nothing answered', () => {
    const nothing = toolList({})
    for (const profile of [undefined, null, 'unknown', []]) expect(toolList(profile), String(profile)).toEqual(nothing)
  })

  it('changes nothing it is given, and gives new objects each time', () => {
    const profile = Object.freeze({ tools: Object.freeze(['drill']), cutting: 'self' })
    const first = toolList(profile)
    const second = toolList(profile)
    expect(second).toEqual(first)
    first.forEach((entry, i) => expect(entry).not.toBe(second[i]))
  })
})

// ---------- golden cases ----------

describe('capabilities: golden cases', () => {
  it.each(fixtures.cases)('$name', (c) => {
    expect(capabilities(c.profile)).toEqual(c.capabilities)
  })
})

describe('grade: golden cases', () => {
  const NAMES = { 1: 'Starter', 2: 'Confident', 3: 'Advanced' }

  it.each(fixtures.cases)('$name', (c) => {
    expect(grade(c.profile)).toEqual({ level: c.level, name: NAMES[c.level], ...c.capabilities })
  })
})

describe('drawerGaps: golden cases', () => {
  it.each(fixtures.cases)('$name', (c) => {
    expect(drawerGaps(c.profile)).toEqual(c.drawerGaps)
  })
})

describe('toolUnlocks: golden cases', () => {
  it.each(fixtures.cases)('$name', (c) => {
    expect(toolUnlocks(c.profile)).toEqual(c.toolUnlocks)
  })
})

// ---------- the rest ----------

describe('the allowed answers', () => {
  it('lists the eight tools in the order they are asked about', () => {
    expect(TOOLS).toEqual(['drill', 'level', 'stud_finder', 'circular_saw', 'saw_guide', 'pocket_hole_jig', 'table_saw', 'router'])
  })

  it('has an "unknown" answer for cutting and experience', () => {
    expect(CUTTING).toEqual(['self', 'store', 'unknown'])
    expect(EXPERIENCE).toEqual(['none', 'kits', 'built', 'unknown'])
  })
})

describe('grade', () => {
  it('reaches levels 1, 2 and 3 with three different sets of answers', () => {
    expect(grade({})).toMatchObject({ level: 1, name: 'Starter' })
    expect(grade({ tools: ['drill', 'pocket_hole_jig'], experience: 'kits' })).toMatchObject({ level: 2, name: 'Confident' })
    expect(grade({ tools: ['circular_saw', 'saw_guide', 'router'], cutting: 'self', experience: 'built' }))
      .toMatchObject({ level: 3, name: 'Advanced' })
  })

  it('is held at level 1 on a first build, whatever the tools', () => {
    expect(grade({ tools: [...TOOLS], cutting: 'self', experience: 'none' }).level).toBe(1)
  })

  it('is held at level 2 without having built before, whatever the tools', () => {
    expect(grade({ tools: [...TOOLS], cutting: 'self', experience: 'kits' }).level).toBe(2)
  })

  it('is held at level 1 by screws-only joinery, whatever the experience', () => {
    expect(grade({ tools: ['drill', 'level', 'stud_finder'], cutting: 'self', experience: 'built' }).level).toBe(1)
  })
})

describe('capabilities', () => {
  it('needs both the saw and the guide, and the user cutting, for guided cuts', () => {
    expect(capabilities({ tools: ['circular_saw', 'saw_guide'], cutting: 'self' }).cuts).toBe('guided')
    expect(capabilities({ tools: ['circular_saw'], cutting: 'self' }).cuts).toBe('store')
    expect(capabilities({ tools: ['saw_guide'], cutting: 'self' }).cuts).toBe('store')
    expect(capabilities({ tools: ['circular_saw', 'saw_guide'], cutting: 'store' }).cuts).toBe('store')
  })

  it('does not take a table saw in place of a circular saw and guide', () => {
    expect(capabilities({ tools: ['table_saw', 'pocket_hole_jig'], cutting: 'self', experience: 'built' }))
      .toMatchObject({ cuts: 'store', drawers: false })
  })

  it('names the highest joinery only: dado without a pocket-hole jig is still dado', () => {
    const profile = { tools: ['circular_saw', 'saw_guide', 'router'], cutting: 'self', experience: 'built' }
    expect(capabilities(profile).joinery).toBe('dado')
    expect(capabilities({ ...profile, tools: [...profile.tools, 'pocket_hole_jig'] }).joinery).toBe('dado')
  })

  it('does not give dado joints for a router without guided cuts', () => {
    expect(capabilities({ tools: ['router'], cutting: 'self', experience: 'built' }).joinery).toBe('screws')
    expect(capabilities({ tools: ['circular_saw', 'saw_guide', 'router'], cutting: 'store', experience: 'built' }).joinery).toBe('screws')
  })

  it('reads a profile that is not there as nothing answered', () => {
    expect(capabilities(undefined)).toEqual(capabilities({}))
    expect(capabilities(null)).toEqual(capabilities({}))
    expect(grade(undefined)).toEqual(grade({}))
    expect(drawerGaps(null)).toEqual(drawerGaps({}))
    expect(toolUnlocks(undefined)).toEqual(toolUnlocks({}))
  })
})

describe('drawerGaps', () => {
  it('names no tools when the tools are enough and only an answer is in the way', () => {
    const tools = ['circular_saw', 'saw_guide', 'pocket_hole_jig']
    expect(drawerGaps({ tools, cutting: 'store', experience: 'kits' })).toEqual({ cutting: true, experience: false, toolSets: [] })
    expect(drawerGaps({ tools, cutting: 'self', experience: 'none' })).toEqual({ cutting: false, experience: true, toolSets: [] })
  })

  it('names only the tools that are missing', () => {
    expect(drawerGaps({ tools: ['saw_guide'], cutting: 'self', experience: 'kits' }).toolSets)
      .toEqual([['circular_saw', 'pocket_hole_jig']])
  })
})

describe('toolUnlocks', () => {
  it('reports nothing when no tool is missing', () => {
    expect(toolUnlocks({ tools: [...TOOLS], cutting: 'store', experience: 'none' })).toEqual([])
  })

  it('does not offer drawers on a first build', () => {
    const unlocks = toolUnlocks({ tools: ['circular_saw', 'saw_guide'], cutting: 'self', experience: 'none' })
    expect(unlocks).toEqual([
      { tools: ['pocket_hole_jig'], gains: ['pocket'], message: 'With a pocket-hole jig you could use pocket-hole joints.' },
    ])
  })

  it('does not offer dado joints without having built before', () => {
    const unlocks = toolUnlocks({ tools: ['circular_saw', 'saw_guide', 'pocket_hole_jig'], cutting: 'self', experience: 'kits' })
    expect(unlocks).toEqual([])
  })
})

// The same cases run in backend designs/test_tool_profile.py, so both sides agree on the shape.
describe('validateToolProfile', () => {
  it.each(shapeFixtures.cases)('$name', ({ profile, errors }) => {
    const paths = validateToolProfile(profile).map((e) => e.path).sort()
    expect(paths).toEqual([...errors].sort())
  })

  it('gives every error a message', () => {
    for (const { profile } of shapeFixtures.cases) {
      for (const error of validateToolProfile(profile)) {
        expect(error.message).toEqual(expect.any(String))
        expect(error.message).not.toBe('')
      }
    }
  })

  it('has passing and failing cases', () => {
    expect(shapeFixtures.cases.some((c) => c.errors.length === 0)).toBe(true)
    expect(shapeFixtures.cases.some((c) => c.errors.length > 0)).toBe(true)
  })
})
