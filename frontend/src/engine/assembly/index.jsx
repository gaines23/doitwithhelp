import { toUnits } from '../schema.js'
import { MATERIALS_DEFAULTS, cutList } from '../materials/index.js'
import { wallMount } from '../mount/index.jsx'
import { assemblyNodes } from './nodes.jsx'
import { boardJoints, groundJoints } from './joints.jsx'
import { hungJoints, looseBoards } from './loose.jsx'
import { buildOrder } from './order.jsx'
import { notCovered } from './notcovered.jsx'
import { JOINERY_DEFAULTS, joinery } from './joinery.jsx'
import { joineryLines, joineryTools } from './hardware.jsx'

// The words of the one blocker made here. They are fixed: no id is in them.
const IDS = 'Two boards of this design have the same id, so no steps can be made from it.'

/**
 * The assembly plan: the boards and rods of a design, what holds each of them, how each
 * joint is made, and the order to put them up in.
 * Resolves to { ready, blockers, nodes, joints, steps, stuck, notCovered, tools, hardware,
 * toolList }.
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
 *   board at. A rod has no width and no thickness (null). A rod that hangs in sockets
 *   is cut shorter than its box is long: the box is the space it hangs in, from face to
 *   face, and the places of its sockets come from that. See socketed in
 *   materials/boards.js.
 * - joints: every joint, in the nodes' order of the board that is held, and for one board
 *   its joints to the floor and the walls before its joints to other boards. Each is as
 *   joints.jsx gives it, with how it is made filled in by `joinery`: its method, its
 *   tools, and `holes` and `support`, where its pocket holes are drilled and the support
 *   of a rod goes. See joinery.jsx. The joint of a rail to the back wall,
 *   'at_back_wall', has two more fields:
 *     fixings  wallMount's fixings for that rail, left to right, each as wallMount gives
 *              it: { id, rail, stud, x, y, screws }. Empty when the rail has no found
 *              stud that takes a screw: the 'studs' or 'no_stud' entry of `notCovered`
 *              then names the rail.
 *     screw    what the wall screw is called, as wallMount's `screws` names it, or null
 *              while a setting for the rails is not chosen: then no wall screw is
 *              counted, and the 'settings' entry of `notCovered` says so.
 *   Its method is 'wall_screws', as methods.jsx chooses it.
 * - steps, stuck: the order to build in, and the boards with no step. See buildOrder in
 *   order.jsx. A step names its board and its joints by id. A board that nothing holds
 *   and that a held shelf lies on hangs under that shelf: it goes up after the shelf, and
 *   the joint between the two is made at its step, not at the shelf's. The joint itself
 *   is as joints.jsx gives it, with the shelf as its `part`. A board that is all that
 *   holds one end of the shelf does not hang: it stays loose. See hungJoints in loose.jsx.
 * - notCovered: what the steps do not cover, as a list of { what, nodes, message }. See
 *   notCovered in notcovered.jsx. The joinery is in the plan, so its 'fixings' entry is
 *   not here, and the joinery's own entries are at the end when there are any: 'opposed',
 *   'no_room', 'covered', 'seam', 'on_seam' and 'part_end'. See joinery.jsx.
 * - tools: every tool the joints take, each once, as `joinery` gives them.
 * - hardware: what the joinery needs bought, as lines for the shopping list. See
 *   joineryLines in hardware.jsx.
 * - toolList: the tools the joints take that the tool list of the design does not have,
 *   each with whether the design's tool answers have it. See joineryTools in
 *   hardware.jsx. It reads `design.tool_profile`, which may be missing.
 *
 * `design`, `options` and `settings` are the cut list's: see cutList in
 * materials/index.js. The joinery reads its settings from the same `settings`, and one
 * that is not there has its starting value: see JOINERY_DEFAULTS in joinery.jsx. The
 * settings are in inches. Every length in the result is in stored units. Nothing in the
 * result is an object of the design's. Async because assembly/ is on the engine's cold
 * path.
 */
export async function assemblyPlan(design, options = {}, settings = MATERIALS_DEFAULTS) {
  const none = (blockers) => ({ ready: false, blockers, nodes: [], joints: [], steps: [], stuck: [], notCovered: [], tools: [], hardware: [], toolList: [] })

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

  // A board that hangs under a shelf waits for the shelf, and the shelf holds it: the
  // order and the notes both read the joint between the two the other way round.
  const hung = hungJoints(nodes, joints)
  const { steps, stuck } = buildOrder(nodes, joints, hung)
  const entries = notCovered(nodes, joints, looseBoards(nodes, joints, hung), list.leftOut, mount.notes)
  // How each joint is made is part of the plan, and so is what that needs bought and the
  // tools it takes: the pages read them from here and work nothing out themselves.
  const plan = joinery({ ready: true, blockers: [], nodes, joints, steps, stuck, notCovered: entries }, { ...JOINERY_DEFAULTS, ...settings })
  return { ...plan, hardware: joineryLines(plan), toolList: joineryTools(plan, design.tool_profile) }
}