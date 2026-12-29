import { UNITS_PER_INCH, ZONE_DIMENSIONS, lengthText, toUnits, validateParts } from '../schema.js'
import { box, boxesOverlap } from '../geometry/boxes.js'
import { unmeasured } from '../measure/index.js'
import { capabilities } from '../tools/index.js'
import { CHECK_DEFAULTS, buildProblems } from '../validate/index.js'
import { drawerMessage, toolsAnswered } from '../validate/tools.js'
import { obstacleName } from '../validate/problem.js'
import { inWaySentence, wallMount } from '../mount/index.jsx'
import { boardRows, partLabel, railRows, wallEnds } from './boards.js'
import { stripPlan } from './sheets.js'
import { offSheet, shoppingLines } from './shopping.js'

export { partLabel } from './boards.js'

// Starting values, in inches. The buildability check's, so the list and the check agree
// on how thick a board is, three more for the sheet plan, and one for the rods.
export const MATERIALS_DEFAULTS = {
  ...CHECK_DEFAULTS,
  sheetL: 96,    // sheet length. TODO(verify): the build guide's 4 x 8 ft sheet; a sheet as sold may differ
  sheetW: 48,    // sheet width. TODO(verify): as sheetL
  kerf: 0.125,   // what one saw cut removes. TODO(verify): no source yet. Too wide wastes a little wood; too narrow leaves a board short
  // What is taken off a rod's cut length at each end that hangs in a socket, so a rod
  // between two sockets is cut 1/4 in shorter than the space it hangs in. TODO(verify):
  // a default from retailers' worksheets, not a socket maker's figure, and sockets
  // differ. CLOSETbay's worksheet for 1 5/16 in round rod
  // (https://cdn.shopify.com/s/files/1/0443/4270/6329/files/Closet-rod-info.pdf) says,
  // for one open and one closed flange, to "account for the thickness of the open flange
  // back plate", "subtract 1/8 inch", and "You may want to subtract an additional 1/8
  // inch to give the rod some extra play when mounting it". Hardware Decor's guide says
  // "The rod should be 1/4 in shorter than the total distance", and Closets by Liberty's
  // instruction sheet "minus 1/8 in (for socket width)". Weaber, This Old House and a
  // sheet hosted by Home Depot say only to cut to the measured distance, and no socket
  // maker read (Knape & Vogt, Everbilt, Rev-A-Shelf) gives a figure. Found by a web
  // search on 2026-12-28, with each page named here then opened by a second reader.
  rodSocketGap: 0.125,
}

// The settings the sheet plan reads. Each must be a whole number of 1/32 in above zero.
const SHEET_SETTINGS = ['sheetL', 'sheetW', 'kerf']

/**
 * The cut list: every board and rod the design needs, at the size to cut it.
 * Resolves to { ready, blockers, rows, leftOut, screws }.
 *
 * - ready: whether a list could be made. Nothing estimated reaches a cut list, and
 *   neither does a design that can't be built, so when it is false `rows` and `leftOut`
 *   are empty, `screws` is null and `blockers` says why.
 * - blockers: a list of { reason, message } with one more field each:
 *     'parts'    errors, from validateParts: a part is stored in a way that can't be read
 *     'measure'  paths, from unmeasured: what is still to measure
 *     'problems' problems, the errors from buildProblems (warnings do not block)
 * - rows: see boardRows in boards.js for the boards and rods of the stored parts, and
 *   railRows for the rails that fix the unit to the wall. The rails come after the other
 *   boards and before the rods. A rail is a row only once it has a width: see the railW
 *   setting of wallMount in mount/index.jsx, which reads the same `settings`. A rod is
 *   cut shorter than the space it hangs in by the rodSocketGap setting for each of its
 *   ends that hangs in a socket, and its row names that as an allowance.
 * - leftOut: what the design needs that the rows do not cover, as a list of
 *   { what, parts, message } where `parts` holds the ids of the stored parts it is about:
 *     'drawers'  the drawer boxes and their slides
 *     'walls'    the ends only a side wall holds, with `ends`: [{ row, end }]
 *     'baseboard' the boards that stand where the baseboard is: the list gives each at
 *                its full size, with no notch
 *     'rails'    the rails with something in their way, with `rails`, their ids. They
 *                are still rows, at full size. `parts` holds the parts in the way.
 *     'fixings'  screws and every other fixing
 *   Every stored part is in exactly one row or in the 'drawers' entry.
 * - screws: the screws that fix the rails to the wall, { name, count }, as wallMount
 *   gives them, or null while a setting they need is not chosen. Nothing is cut for
 *   them, so they are no row: they are carried here for the shopping list, which never
 *   sees the design.
 *
 * `design` holds zone, parts, doors and tool_profile, as for buildProblems.
 * `options.required` is what else must be measured, as for unmeasured: the screen passes
 * the list it asks the user for. Width, height and depth are always required, named or
 * not. Async because materials/ is on the engine's cold path.
 */
export async function cutList(design, options = {}, settings = MATERIALS_DEFAULTS) {
  const blockers = blockersOf(design, options.required, settings)
  if (blockers.length > 0) return { ready: false, blockers, rows: [], leftOut: [], screws: null }

  const s = { boardT: toUnits(settings.boardT), rodR: toUnits(settings.rodR), rodSocketGap: toUnits(settings.rodSocketGap) }
  const boards = boardRows(design.parts, s, design.zone.width.value)
  const mount = await wallMount(design, settings)
  const rails = railRows(mount.rails)
  const isRod = (row) => row.type === 'rod'
  const rows = [...boards.filter((row) => !isRod(row)), ...rails, ...boards.filter(isRod)]
  return { ready: true, blockers: [], rows, leftOut: leftOutOf(design, rows, s, mount), screws: mount.screws }

}

/**
 * The sheet plan: how many sheets to buy, where each board of a cut list is cut from, and
 * the saw cuts that get it out.
 * Resolves to { ready, blockers, sheets, buy, leftOut, notes, kerf }.
 *
 * - ready: false only when a setting can't be used. The sheet size and the saw cut are
 *   taken in whole 1/32 in steps and are never rounded: a saw cut rounded down would plan
 *   boards the blade then leaves short. `blockers` is then [{ reason: 'settings', message,
 *   names }], where `names` holds the settings at fault, the rest is empty and kerf is null.
 * - sheets, buy, leftOut, notes, kerf: see stripPlan in sheets.js.
 *
 * `rows` are the rows of a cut list that is ready. A list that is not ready has no rows,
 * and gives a plan with no sheets. The plan is the same whoever makes the cuts, so it
 * takes no tool answers. Async because materials/ is on the engine's cold path.
 */
export async function sheetPlan(rows, settings = MATERIALS_DEFAULTS) {
  const usable = (inches) => typeof inches === 'number' && inches > 0 && Number.isSafeInteger(inches * UNITS_PER_INCH)
  const names = SHEET_SETTINGS.filter((name) => !usable(settings[name]))
  if (names.length > 0) {
    const message = 'The sheet size and the saw cut must each be a whole number of 1/32 in, above zero.'
    return { ready: false, blockers: [{ reason: 'settings', message, names }], sheets: [], buy: [], leftOut: [], notes: [], kerf: null }
  }

  const s = { sheetL: toUnits(settings.sheetL), sheetW: toUnits(settings.sheetW), kerf: toUnits(settings.kerf) }
  return { ready: true, blockers: [], ...stripPlan(rows, s) }
}

/**
 * The shopping list: everything the cut list needs bought, one line for each thing.
 * Resolves to { ready, blockers, lines, leftOut }.
 *
 * - ready: false when the cut list is not ready, or a setting can't be used. `blockers`
 *   then says why and the rest is empty. A cut list that is not ready gives its own
 *   blockers and nothing more. Otherwise they are the sheet plan's 'settings' blocker,
 *   and { reason: 'rod', message, names: ['rodR'] } when the list has a rod and the rod
 *   radius is not a number that comes to 1/32 in or more.
 * - lines: the sheets, the edge banding, the rods, the rod sockets and the wall screws.
 *   See shoppingLines in shopping.js.
 * - leftOut: what has to be bought that no line covers, as a list of { what, message }
 *   in which no `what` comes twice. First the boards the sheet plan put on no sheet
 *   ('size', 'other': see offSheet in shopping.js), each with `rows`, the ids of the
 *   rows it is about. They come first because the sheets line must not be read without
 *   them. Then the cut list's entries ('drawers', 'walls', 'fixings'), each with
 *   `parts`, the ids of the stored parts it is about, as cutList gives them. The cut
 *   list's 'baseboard' and 'rails' entries are left out: they say how a board is cut,
 *   not what to buy. One
 *   message differs: once the wall screws have a line, the 'fixings' entry says that
 *   the screws and fixings that join the boards are the ones not listed.
 *
 * Nothing in the result is an object of `list`'s. `list` is what cutList resolved to.
 * `finish` is the design's finish, { color, rod }. The sheets are the ones sheetPlan
 * gives for the list's rows with the same settings. Async because materials/ is on the
 * engine's cold path.
 */
export async function shoppingList(list, finish = {}, settings = MATERIALS_DEFAULTS) {
  const none = (blockers) => ({ ready: false, blockers, lines: [], leftOut: [] })
  if (!list.ready) return none(structuredClone(list.blockers))

  const plan = await sheetPlan(list.rows, settings)
  const blockers = [...plan.blockers]
  const rodR = typeof settings.rodR === 'number' ? toUnits(settings.rodR) : NaN
  const usable = Number.isSafeInteger(rodR) && rodR >= 1
  if (!usable && list.rows.some((row) => row.type === 'rod')) {
    blockers.push({ reason: 'rod', message: 'The rod radius must be 1/32 in or more.', names: ['rodR'] })
  }
  if (blockers.length > 0) return none(blockers)

  const lines = shoppingLines(list.rows, plan, finish, { rodR }, list.screws ?? null)
  // Beside a line of wall screws, the cut list's word that no screw is listed is not true.
  const screwsListed = lines.some((line) => line.what === 'wall_screws')
  // The entries about how a board is cut ('baseboard', 'rails') are for the cut list alone.
  const toBuy = list.leftOut.filter((entry) => entry.what !== 'baseboard' && entry.what !== 'rails')
  const rest = structuredClone(toBuy).map((entry) => (screwsListed && entry.what === 'fixings'
    ? { ...entry, message: 'The screws and other fixings that join the boards are not in this list yet.' }
    : entry))
  return { ready: true, blockers: [], lines, leftOut: [...offSheet(plan), ...rest] }
}

function blockersOf(design, required, settings) {
  const blockers = []

  const errors = validateParts(design?.parts)
  if (errors.length > 0) {
    blockers.push({ reason: 'parts', message: "Some parts of this design can't be read, so no list can be made from it.", errors })
  }

  // Width, height and depth must be measured whatever the screen asks for.
  const all = [...ZONE_DIMENSIONS, ...(required ?? []).filter((path) => !ZONE_DIMENSIONS.includes(path))]
  const paths = unmeasured(design?.zone, all)
  if (paths.length > 0) blockers.push({ reason: 'measure', message: 'Measure the space with a tape first.', paths })

  // The check reads every part's fields, so it runs only on parts that have them all.
  if (errors.length === 0) {
    const problems = buildProblems(design, settings).filter((problem) => problem.severity === 'error')
    if (problems.length > 0) blockers.push({ reason: 'problems', message: 'Fix the problems in the design first.', problems })
  }
  return blockers
}

// "a", "a and b" or "a, b and c".
function listed(words) {
  if (words.length < 2) return words.join('')
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

// The stored parts of the rows that stand where a baseboard is: against the back wall or
// a side wall, lower than the baseboard is high. None while the baseboard's height and
// thickness are not both measured with a tape.
function atBaseboard(design, rows, s) {
  const { height, thickness } = design.zone.baseboard ?? {}
  const taped = (size) => size?.source === 'measured' && Number.isSafeInteger(size.value) && size.value > 0
  if (!taped(height) || !taped(thickness)) return []
  const h = height.value
  const t = thickness.value
  const W = design.zone.width.value
  const D = design.zone.depth.value
  const strips = [
    { x0: 0, x1: W, y0: 0, y1: h, z0: 0, z1: t },       // along the back wall
    { x0: 0, x1: t, y0: 0, y1: h, z0: 0, z1: D },       // along the left wall
    { x0: W - t, x1: W, y0: 0, y1: h, z0: 0, z1: D },   // along the right wall
  ]
  const inRows = new Set(rows.flatMap((row) => row.parts))
  return design.parts.filter((part) => {
    const space = inRows.has(part.id) && part.type !== 'rod' ? box(part, s) : null
    return space !== null && strips.some((strip) => boxesOverlap(space, strip))
  })
}

function leftOutOf(design, rows, s, mount) {
  const leftOut = []

  const drawers = design.parts.filter((part) => part.type === 'drawer')
  if (drawers.length > 0) {
    leftOut.push({ what: 'drawers', parts: drawers.map((part) => part.id), message: drawersMessage(design.tool_profile) })
  }

  const ends = wallEnds(design.parts, rows, design.zone.width.value, s)
  if (ends.length > 0) {
    const message = ends.length === 1
      ? '1 end is held only by a wall. The board and fixings that hold it there are not in this list yet.'
      : `${ends.length} ends are held only by a wall. The boards and fixings that hold them there are not in this list yet.`
    leftOut.push({ what: 'walls', parts: [...new Set(ends.flatMap((end) => rows.find((row) => row.id === end.row).parts))], message, ends })
  }

  // What a stored part is called in this list: its row's label, so the halves of a split
  // shelf are the one board they are cut as. A drawer is no row and keeps its own name.
  const partsById = new Map(design.parts.map((part) => [part.id, part]))
  const nameOf = (id) => rows.find((row) => row.parts.includes(id))?.label ?? partLabel(partsById.get(id))
  const namesOf = (ids) => [...new Set(ids.map(nameOf))]

  const low = atBaseboard(design, rows, s)
  if (low.length > 0) {
    const { height, thickness } = design.zone.baseboard
    const names = namesOf(low.map((part) => part.id))
    const message = `${listed(names)} ${names.length === 1 ? 'stands' : 'stand'} where the baseboard is (${lengthText(height.value)} high, ${lengthText(thickness.value)} thick). `
      + `Cut a notch in ${names.length === 1 ? 'it' : 'each'} to fit over the baseboard, or take the baseboard off there. The sizes in this list are the full boards.`
    leftOut.push({ what: 'baseboard', parts: low.map((part) => part.id), message })
  }

  const blocked = mount.rails.filter((rail) => rail.inWay.parts.length + rail.inWay.obstacles.length > 0)
  if (blocked.length > 0) {
    const obstaclesById = new Map((design.zone.obstacles ?? []).map((obstacle) => [obstacle.id, obstacle]))
    const sentences = blocked.map((rail) => inWaySentence(rail, [
      ...namesOf(rail.inWay.parts),
      ...new Set(rail.inWay.obstacles.map((id) => obstacleName(obstaclesById.get(id)))),
    ]))
    const still = blocked.length === 1 ? 'The rail is still in this list at its full size.' : 'Those rails are still in this list at their full size.'
    const parts = [...new Set(blocked.flatMap((rail) => rail.inWay.parts))]
    leftOut.push({ what: 'rails', parts, message: `${sentences.join(' ')} ${still}`, rails: blocked.map((rail) => rail.id) })
  }

  if (rows.length > 0) {
    leftOut.push({ what: 'fixings', parts: [], message: 'Screws and other fixings are not in this list yet.' })
  }
  return leftOut
}

// Why the drawer boxes are not in the list. With tool answers that do not cover drawers
// they stay out for good (see capabilities in tools/index.js), and the reasons are the
// buildability warning's.
function drawersMessage(profile) {
  if (!toolsAnswered(profile)) return 'Answer the tool questions to see whether drawer boxes can be on this list.'
  if (!capabilities(profile).drawers) return drawerMessage(profile)
  return 'Drawer boxes and their slides are not in this list yet.'
}