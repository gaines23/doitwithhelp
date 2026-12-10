import { ZONE_DIMENSIONS, toUnits, validateParts } from '../schema.js'
import { unmeasured } from '../measure/index.js'
import { capabilities } from '../tools/index.js'
import { CHECK_DEFAULTS, buildProblems } from '../validate/index.js'
import { drawerMessage, toolsAnswered } from '../validate/tools.js'
import { boardRows, wallEnds } from './boards.js'

export { partLabel } from './boards.js'

// Starting values, in inches. The buildability check's, so the list and the check agree
// on how thick a board is.
export const MATERIALS_DEFAULTS = { ...CHECK_DEFAULTS }

/**
 * The cut list: every board and rod the design needs, at the size to cut it.
 * Resolves to { ready, blockers, rows, leftOut }.
 *
 * - ready: whether a list could be made. Nothing estimated reaches a cut list, and
 *   neither does a design that can't be built, so when it is false `rows` and `leftOut`
 *   are empty and `blockers` says why.
 * - blockers: a list of { reason, message } with one more field each:
 *     'parts'    errors, from validateParts: a part is stored in a way that can't be read
 *     'measure'  paths, from unmeasured: what is still to measure
 *     'problems' problems, the errors from buildProblems (warnings do not block)
 * - rows: see boardRows in boards.js.
 * - leftOut: what the design needs that the rows do not cover, as a list of
 *   { what, parts, message } where `parts` holds the ids of the stored parts it is about:
 *     'drawers'  the drawer boxes and their slides
 *     'walls'    the ends only a side wall holds, with `ends`: [{ row, end }]
 *     'fixings'  screws and every other fixing
 *   Every stored part is in exactly one row or in the 'drawers' entry.
 *
 * `design` holds zone, parts, doors and tool_profile, as for buildProblems.
 * `options.required` is what else must be measured, as for unmeasured: the screen passes
 * the list it asks the user for. Width, height and depth are always required, named or
 * not. Async because materials/ is on the engine's cold path.
 */
export async function cutList(design, options = {}, settings = MATERIALS_DEFAULTS) {
  const blockers = blockersOf(design, options.required, settings)
  if (blockers.length > 0) return { ready: false, blockers, rows: [], leftOut: [] }

  const s = { boardT: toUnits(settings.boardT), rodR: toUnits(settings.rodR) }
  const rows = boardRows(design.parts, s)
  return { ready: true, blockers: [], rows, leftOut: leftOutOf(design, rows, s) }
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

function leftOutOf(design, rows, s) {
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
