import { toUnits } from '../schema.js'
import { MATERIALS_DEFAULTS, cutList } from '../materials/index.js'
import { wallMount } from '../mount/index.jsx'
import { assemblyNodes } from './nodes.jsx'
import { boardJoints, groundJoints } from './joints.jsx'
import { looseBoards } from './loose.jsx'
import { buildOrder } from './order.jsx'
import { notCovered } from './notcovered.jsx'

// The words of the one blocker made here. They are fixed: no id is in them.
const IDS = 'Two boards of this design have the same id, so no steps can be made from it.'

/**
 * The assembly plan: the boards and rods of a design, what holds each of them, and the
 * order to put them up in.
 * Resolves to { ready, blockers, nodes, joints, steps, stuck, notCovered }.
 *
 * - ready: whether a plan could be made. It is made from the cut list, so it is never
 *   ready when the cut list is not. When it is false every list but `blockers` is empty.
 * - blockers: the cut list's own, as cutList gives them: 'parts', 'measure', 'problems'.
 *   One more is made here, for a design whose cut list is ready:
 *     'ids'  ids: the ids that two boards have, each once, in the nodes' order. A joint
 *            and a step name a board by its id, so two boards with one id cannot be told
 *            apart. It happens only when a stored part is named as a rail is, "rail-1":
 *            the stored parts' ids differ from each other, and so do the rails'.
 * - nodes: one for each row of the cut list, in the rows' order:
 *   { id, type, label, parts, box, length, width, thickness }. The first five are
 *   assemblyNodes': see nodes.jsx. The last three are the row's, the size to cut the
 *   board at. A rod has no width and no thickness (null).
 * - joints: every joint, in the nodes' order of the board that is held, and for one board
 *   its joints to the floor and the walls before its joints to other boards. Each is as
 *   joints.jsx gives it. The joint of a rail to the back wall, 'at_back_wall', has two
 *   more fields:
 *     fixings  wallMount's fixings for that rail, left to right, each as wallMount gives
 *              it: { id, rail, stud, x, y, screws }. Empty when the rail has no found
 *              stud that takes a screw: the 'studs' or 'no_stud' entry of `notCovered`
 *              then names the rail.
 *     screw    what the wall screw is called, as wallMount's `screws` names it, or null
 *              while a setting for the rails is not chosen: then no wall screw is
 *              counted, and the 'settings' entry of `notCovered` says so.
 *   Its method, fasteners and tools stay null, [] and [], as on every joint: they are
 *   for how boards are joined to each other, which is not chosen yet.
 * - steps, stuck: the order to build in, and the boards with no step. See buildOrder in
 *   order.jsx. A step names its board and its joints by id.
 * - notCovered: what the steps do not cover, as a list of { what, nodes, message }. See
 *   notCovered in notcovered.jsx.
 *
 * `design`, `options` and `settings` are the cut list's: see cutList in
 * materials/index.js. The settings are in inches. Every length in the result is in
 * stored units. Nothing in the result is an object of the design's. Async because
 * assembly/ is on the engine's cold path.
 */
export async function assemblyPlan(design, options = {}, settings = MATERIALS_DEFAULTS) {
  const none = (blockers) => ({ ready: false, blockers, nodes: [], joints: [], steps: [], stuck: [], notCovered: [] })

  const list = await cutList(design, options, settings)
  if (!list.ready) return none(list.blockers)

  // The cut list does not carry the rails its rows were made from, so they are worked
  // out again here, with the same settings.
  const mount = await wallMount(design, settings)
  const s = { boardT: toUnits(settings.boardT), rodR: toUnits(settings.rodR) }
  // The rows and the nodes are in the same order.
  const nodes = assemblyNodes(list.rows, design.parts, mount.rails, s).map((node, i) => {
    const { length, width, thickness } = list.rows[i]
    return { ...node, length, width, thickness }
  })

  const ids = nodes.map((node) => node.id)
  const twice = [...new Set(ids.filter((id) => ids.indexOf(id) !== ids.lastIndexOf(id)))]
  if (twice.length > 0) return none([{ reason: 'ids', message: IDS, ids: twice }])

  // The sort keeps the joints of one board as they are: floor and walls, then boards.
  const place = new Map(ids.map((id, i) => [id, i]))
  const joints = [...groundJoints(nodes, design.zone.width.value), ...boardJoints(nodes)]
    .toSorted((a, b) => place.get(a.part) - place.get(b.part))
    .map((joint) => (joint.kind === 'at_back_wall' ? {
      ...joint,
      fixings: mount.fixings.filter((fixing) => fixing.rail === joint.part),
      screw: mount.screws === null ? null : mount.screws.name,
    } : joint))

  const { steps, stuck } = buildOrder(nodes, joints)
  const entries = notCovered(nodes, joints, looseBoards(nodes, joints), list.leftOut, mount.notes)
  return { ready: true, blockers: [], nodes, joints, steps, stuck, notCovered: entries }
}