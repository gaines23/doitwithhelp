import { toUnits } from '../schema.js'
import { box } from '../geometry/boxes.js'
import { BALANCED_DEFAULTS } from '../solve/balanced.js'
import { baseProblems } from './base.js'
import { clearanceProblems } from './clearance.js'
import { outsideProblems } from './outside.js'
import { overlapProblems } from './overlap.js'
import { supportProblems } from './support.js'

// Starting values, in inches.
export const CHECK_DEFAULTS = {
  boardT: BALANCED_DEFAULTS.boardT,   // board thickness: the layouts' value, so the two agree
  rodR: 0.65,                         // rod radius
  hangMin: 30,                        // least room under a rod. TODO(verify): the prototype's lowest rod height
}

// The buildability check. Returns a list of problems, each
// { check, severity, parts, message }: the check that found it ('zone', 'overlap',
// 'outside', 'support', 'base' or 'clearance'), 'error' or 'warning', the ids of the
// parts involved and a plain-language message. An empty list means the design can be
// built. Synchronous: it runs on every edit.
//
// Not checked yet, because the design does not store what they need: obstacle keep-out
// areas, drawers behind a door, shelf span for the material and carrying parts in
// through the door opening.
export function buildProblems(design, settings = CHECK_DEFAULTS) {
  const W = design?.zone?.width?.value
  const H = design?.zone?.height?.value
  const D = design?.zone?.depth?.value
  if (!(W > 0 && H > 0 && D > 0)) {
    return [{ check: 'zone', severity: 'error', parts: [], message: 'Enter the width, height and depth of the space.' }]
  }

  // Every setting, converted from inches to stored units once.
  const s = Object.fromEntries(Object.entries(settings).map(([key, inches]) => [key, toUnits(inches)]))
  const zone = { W, H, D }
  const items = (design.parts ?? []).map((part) => ({ part, box: box(part, s) })).filter((item) => item.box)

  return [
    ...overlapProblems(items),
    ...outsideProblems(items, zone),
    ...supportProblems(items, zone),
    ...baseProblems(items),
    ...clearanceProblems(items, s.hangMin, settings.hangMin),
  ]
}

// Whether a design with these problems can go on to the materials step.
// Only errors stop it: a warning is something to look at, not something to fix.
export function canBuild(problems) {
  return problems.every((problem) => problem.severity !== 'error')
}
