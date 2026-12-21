// ---------------------------------------------------------------------------
// Tool profile: the answers to the tool questions, stored as Design.tool_profile.
//   { tools: [..] | 'unknown', cutting: 'self' | 'store' | 'unknown',
//     experience: 'none' | 'kits' | 'built' | 'unknown' }
// A missing key means not answered yet and is treated like 'unknown'. What the answers
// allow (the capabilities and the grade) is worked out here and never stored.
// ---------------------------------------------------------------------------

// The tools the user owns or can borrow. This order is the order tools are listed in.
// A table saw is a valid answer and changes nothing yet: no cut or joint the engine
// suggests may require one.
// TODO(verify): with Milestone 7, whether a table saw is offered for optional repeat rips.
export const TOOLS = ['drill', 'level', 'stud_finder', 'circular_saw', 'saw_guide', 'pocket_hole_jig', 'table_saw', 'router']
// Who cuts the wood: the user, or the store.
export const CUTTING = ['self', 'store', 'unknown']
// none = never built anything, kits = assembled flat-pack furniture,
// built = cut and joined wood into furniture or shelving.
export const EXPERIENCE = ['none', 'kits', 'built', 'unknown']

const PROFILE_KEYS = ['tools', 'cutting', 'experience']

// Every build needs these. A missing one is assumed bought or borrowed, so it is listed
// for the user and never holds a capability back.
const BASICS = ['drill', 'level', 'stud_finder']

// What a tool is called in a message.
export const TOOL_NAMES = {
  drill: 'a drill',
  level: 'a level',
  stud_finder: 'a stud finder',
  circular_saw: 'a circular saw',
  saw_guide: 'a saw guide',
  pocket_hole_jig: 'a pocket-hole jig',
  table_saw: 'a table saw',
  router: 'a router',
}

// Joinery methods and experience answers, lowest first. The grade is the lower of the two.
const RANK = { screws: 1, pocket: 2, dado: 3 }
const CAP = { none: 1, kits: 2, built: 3 }
const LEVEL_NAMES = { 1: 'Starter', 2: 'Confident', 3: 'Advanced' }

// What more tools can give, and how to tell that it is there from the capabilities and
// the tools. Pocket-hole joints come with the jig alone: a router gives dados, not those.
const GAINS = {
  cuts: (can) => can.cuts !== 'store',
  pocket: (can, tools) => tools.includes('pocket_hole_jig'),
  dado: (can) => can.joinery === 'dado',
  drawers: (can) => can.drawers,
}
const GAIN_WORDS = {
  cuts: 'cut full sheets yourself',
  pocket: 'use pocket-hole joints',
  dado: 'cut dado joints',
  drawers: 'build drawers',
}

function isPlainObject(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x)
}

// Shape only. Returns a list of { path, message }, like validateZone; "" means the
// profile itself. Kept in step with backend designs/tool_profile.py through the shared
// cases in fixtures/tool_profile.json.
export function validateToolProfile(profile) {
  if (!isPlainObject(profile)) return [{ path: '', message: 'Must be an object.' }]

  const errors = []
  for (const key of Object.keys(profile)) {
    if (!PROFILE_KEYS.includes(key)) errors.push({ path: key, message: 'Unknown field.' })
  }

  const { tools, cutting, experience } = profile
  if ('tools' in profile && tools !== 'unknown') {
    if (!Array.isArray(tools)) {
      errors.push({ path: 'tools', message: 'Must be a list of tools, or "unknown".' })
    } else {
      tools.forEach((tool, i) => {
        if (!TOOLS.includes(tool)) {
          errors.push({ path: `tools.${i}`, message: `Must be one of ${TOOLS.join(', ')}.` })
        } else if (tools.indexOf(tool) < i) {
          errors.push({ path: `tools.${i}`, message: 'Listed more than once.' })
        }
      })
    }
  }
  if ('cutting' in profile && !CUTTING.includes(cutting)) {
    errors.push({ path: 'cutting', message: `Must be one of ${CUTTING.join(', ')}.` })
  }
  if ('experience' in profile && !EXPERIENCE.includes(experience)) {
    errors.push({ path: 'experience', message: `Must be one of ${EXPERIENCE.join(', ')}.` })
  }
  return errors
}

// The tools in the profile. None when the answer is 'unknown' or missing.
function owned(profile) {
  return Array.isArray(profile?.tools) ? profile.tools : []
}

// The experience answer, with 'unknown' and missing read as 'none'.
function experienceOf(profile) {
  const experience = profile?.experience
  return experience === 'kits' || experience === 'built' ? experience : 'none'
}

/**
 * What the tool answers allow: { cuts, joinery, drawers, needs }.
 *
 * - cuts: who makes the saw cuts of the sheet plan. 'store' = the store makes every cut
 *   and the user uses no saw. 'guided' = the user makes the same cuts, straight
 *   through-cuts with a circular saw on a saw guide.
 * - joinery: 'screws', 'pocket' or 'dado'. It is the highest method available, not a
 *   set: 'dado' does not mean pocket holes are available too. A dado is routed against a
 *   clamped straightedge.
 * - drawers: whether drawer boxes can be built.
 * - needs: the basic tools (drill, level, stud finder) not in the answers.
 *
 * Contract: `drawers: false` means the materials and instructions steps must not emit
 * drawer-box parts or steps. They read capabilities directly, not the problem list.
 */
export function capabilities(profile) {
  const tools = owned(profile)
  const has = (tool) => tools.includes(tool)
  const exp = experienceOf(profile)

  const sheet = profile?.cutting === 'self' && has('circular_saw') && has('saw_guide')
  const pocket = has('pocket_hole_jig')
  const dado = sheet && exp === 'built' && has('router')

  return {
    cuts: sheet ? 'guided' : 'store',
    joinery: dado ? 'dado' : pocket ? 'pocket' : 'screws',
    drawers: sheet && exp !== 'none' && (pocket || dado),
    needs: BASICS.filter((tool) => !has(tool)),
  }
}

/**
 * The tools a build needs, and whether the answers say the user has each one:
 * [{ tool, status }], in the order to list them.
 *
 * - Every build needs a tape measure and the basics: a drill, a level and a stud finder.
 * - A circular saw and a saw guide are needed when the user cuts the wood. With store
 *   cuts, or no answer yet to who cuts, the user needs no saw.
 * - status is 'have' when the tool is in the answers, 'get' when it is not (it is then
 *   bought or borrowed), and 'unknown' when the tools question has no answer yet or the
 *   answer is "I don't know yet".
 * - A tape measure is not one of the tool questions. It is always 'have': a list of
 *   tools is only shown for a design measured with one.
 *
 * A pocket-hole jig, a table saw and a router are never listed: nothing the engine plans
 * today needs them.
 */
export function toolList(profile) {
  const answered = Array.isArray(profile?.tools)
  const statusOf = (tool) => (!answered ? 'unknown' : profile.tools.includes(tool) ? 'have' : 'get')
  const saws = profile?.cutting === 'self' ? ['circular_saw', 'saw_guide'] : []
  return [
    { tool: 'tape_measure', status: 'have' },
    ...[...BASICS, ...saws].map((tool) => ({ tool, status: statusOf(tool) })),
  ]
}

// The skill grade: { level, name, cuts, joinery, drawers, needs }. `level` and `name` are
// a label only. Code that picks a method reads cuts, joinery and drawers, never level.
export function grade(profile) {
  const can = capabilities(profile)
  const level = Math.min(RANK[can.joinery], CAP[experienceOf(profile)])
  return { level, name: LEVEL_NAMES[level], ...can }
}

// Every way to pick `size` items from a list, in the list's order.
function picks(list, size) {
  if (size === 0) return [[]]
  return list.flatMap((item, i) => picks(list.slice(i + 1), size - 1).map((rest) => [item, ...rest]))
}

// Every set of tools from `pool` that `gives` what is wanted and has no smaller set
// inside it that does too. Smallest sets first, then in the pool's order.
function minimalSets(pool, gives) {
  const found = []
  for (let size = 0; size <= pool.length; size++) {
    for (const set of picks(pool, size)) {
      if (found.some((smaller) => smaller.every((tool) => set.includes(tool)))) continue
      if (gives(set)) found.push(set)
    }
  }
  return found
}

// What stands between the profile and drawers: { cutting, experience, toolSets }.
// cutting is true when the user does not cut the parts. experience is true when this is
// a first build. toolSets is every smallest set of missing tools that gives drawers once
// the other two are out of the way (cutting taken as 'self', and a first build as
// 'kits'); it is [] when no tool is missing.
export function drawerGaps(profile) {
  const have = owned(profile)
  const missing = TOOLS.filter((tool) => !have.includes(tool))
  const experience = experienceOf(profile) === 'none' ? 'kits' : experienceOf(profile)
  const gives = (set) => capabilities({ tools: [...have, ...set], cutting: 'self', experience }).drawers
  const sets = minimalSets(missing, gives)

  return {
    cutting: profile?.cutting !== 'self',
    experience: experienceOf(profile) === 'none',
    toolSets: sets.filter((set) => set.length > 0 && set.length === sets[0].length),
  }
}

// "a", "a and b" or "a, b and c".
function listed(words) {
  if (words.length < 2) return words.join('')
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

// Sorts tool sets by size, then in TOOLS order.
function bySizeThenTools(a, b) {
  if (a.length !== b.length) return a.length - b.length
  for (let i = 0; i < a.length; i++) {
    const order = TOOLS.indexOf(a[i]) - TOOLS.indexOf(b[i])
    if (order !== 0) return order
  }
  return 0
}

// What each missing tool would change: a list of { tools, gains, message }, e.g.
// "With a pocket-hole jig you could use pocket-hole joints and build drawers."
// For each gain the profile lacks, every set of missing tools that gives it and has no
// smaller set inside it that does. Sets that give several gains are listed once.
// A gain that the cutting or experience answer blocks is not listed: no tool gives it.
export function toolUnlocks(profile) {
  const have = owned(profile)
  const missing = TOOLS.filter((tool) => !have.includes(tool))
  const reaches = (gain, set) => {
    const tools = [...have, ...set]
    return GAINS[gain](capabilities({ ...profile, tools }), tools)
  }

  const gainsBySet = new Map()   // tool set, joined, to the gains it gives
  for (const gain of Object.keys(GAINS)) {
    if (reaches(gain, [])) continue
    for (const set of minimalSets(missing, (extra) => reaches(gain, extra))) {
      const key = set.join(',')
      if (!gainsBySet.has(key)) gainsBySet.set(key, { tools: set, gains: [] })
      gainsBySet.get(key).gains.push(gain)
    }
  }

  return [...gainsBySet.values()]
    .sort((a, b) => bySizeThenTools(a.tools, b.tools))
    .map(({ tools, gains }) => ({
      tools,
      gains,
      message: `With ${listed(tools.map((tool) => TOOL_NAMES[tool]))} you could ${listed(gains.map((gain) => GAIN_WORDS[gain]))}.`,
    }))
}
