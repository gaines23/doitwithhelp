import { toUnits } from '../schema.js'
import { box } from '../geometry/boxes.js'
import { BALANCED_DEFAULTS } from '../solve/balanced.jsx'
import { baseProblems } from './base.js'
import { clearanceProblems } from './clearance.js'
import { doorProblems, drawerReach } from './door.js'
import { obstacleProblems } from './obstacle.js'
import { outsideProblems } from './outside.js'
import { overlapProblems } from './overlap.js'
import { sizeProblems } from './size.js'
import { spaceProblems } from './space.js'
import { supportProblems, wallProblems } from './support.js'
import { toolProblems } from './tools.js'

// Starting values, in inches.
export const CHECK_DEFAULTS = {
  boardT: BALANCED_DEFAULTS.boardT,   // board thickness: the layouts' value, so the two agree
  rodR: 0.65,                         // rod radius
  hangMin: 30,                        // least room under a rod. TODO(verify): the prototype's lowest rod height
  // The door opening. The next five are what the 3D view draws, so the check and the picture agree.
  returnGuess: 3.75,                  // return wall when none is measured. TODO(verify): scene/shells/closet.jsx, RETURN 3 + jamb 0.75
  slidingOverlap: 2.5,                // an open sliding panel stops this far short of the middle. TODO(verify): scene/Doors.jsx, OVERLAP 1 + STACK 1.5
  bifoldLeafT: 0.55,                  // half the thickness of a bifold leaf. TODO(verify): scene/Doors.jsx, LEAF_T 1.1
  bifoldFold: 0.3,                    // a ratio, not a length: a folded pair of leaves over one leaf's width. TODO(verify): scene/Doors.jsx, 2 x cos(FOLD 1.42 rad)
  drawerRearGap: 1.25,                // space kept behind a drawer box. TODO(verify): scene/Drawer.jsx, REAR_GAP 1.25
  openingSlack: 0.5,                  // the opening and its return walls may miss the width by this much. TODO(verify): a guess at tape error, no source yet
}

// The buildability check. Returns a list of problems, each
// { check, severity, parts, message }: the check that found it ('zone', 'size', 'overlap',
// 'outside', 'support', 'base', 'clearance', 'obstacle', 'door', 'wall' or 'tools'),
// 'error' or 'warning',
// the ids of the parts involved and a plain-language message. A problem about an obstacle
// also has `obstacles`, the ids of the obstacles involved. An empty list means the design
// can be built. Synchronous: it runs on every edit.
//
// `design` holds zone and parts. With doors it also checks the drawers against them, and
// with tool_profile it checks the drawers against the tool answers.
// The message of a problem is fixed for its check and cause, with no measured sizes in
// it: the editor tells one problem from another by its message.
//
// Not checked yet: shelf span for the material, and carrying parts in through the door
// opening.
export function buildProblems(design, settings = CHECK_DEFAULTS) {
  const ready = prepare(design, settings)
  if (!ready) {
    return [{ check: 'zone', severity: 'error', parts: [], message: 'Enter the width, height and depth of the space.' }]
  }
  const { zone, s, items } = ready

  return [
    ...sizeProblems(items),
    ...overlapProblems(items),
    ...outsideProblems(items, zone),
    ...supportProblems(items, zone),
    ...baseProblems(items),
    ...clearanceProblems(items, s.hangMin, settings.hangMin),
    ...obstacleProblems(items, design.zone.obstacles ?? [], zone),
    ...doorProblems(items, design.zone, design.doors, s, settings.bifoldFold),
    ...wallProblems(items, zone),
    ...toolProblems(items.map((item) => item.part), design.tool_profile),
    ...spaceProblems(design.zone, s.openingSlack),
  ]
}

// What the checks work from: the size of the space as { W, H, D }, the settings in stored
// units and each part with its box. Null until the space has all three sizes.
function prepare(design, settings) {
  const W = design?.zone?.width?.value
  const H = design?.zone?.height?.value
  const D = design?.zone?.depth?.value
  if (!(W > 0 && H > 0 && D > 0)) return null

  // Every setting, converted from inches to stored units once. bifoldFold is a ratio,
  // so the door check is given the setting itself.
  const s = Object.fromEntries(Object.entries(settings).map(([key, inches]) => [key, toUnits(inches)]))
  const items = (design.parts ?? []).map((part) => ({ part, box: box(part, s) })).filter((item) => item.box)
  return { zone: { W, H, D }, s, items }
}

// How far each drawer can be pulled out, for the 3D view to open it: { [id]: { full, open } }
// in stored units. `full` is how far it comes out with nothing in its way. `open` is how
// far it gets, never more than `full`: a drawer the door check has a problem for stops at
// the front of the space. It works as if the doors are open and out of the way. `design`
// holds zone, parts and doors, as for buildProblems. Empty until the space has all three
// sizes.
export function drawerTravel(design, settings = CHECK_DEFAULTS) {
  const ready = prepare(design, settings)
  if (!ready) return {}
  const reach = drawerReach(ready.items, design.zone, design.doors, ready.s, settings.bifoldFold)
  return Object.fromEntries(reach.map(({ part, full, open }) => [part.id, { full, open }]))
}

// Whether a design with these problems can go on to the materials step.
// Only errors stop it: a warning is something to look at, not something to fix.
export function canBuild(problems) {
  return problems.every((problem) => problem.severity !== 'error')
}
