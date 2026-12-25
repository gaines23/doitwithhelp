import { TOOLS } from '../tools/index.js'
import { jointMethods } from './methods.jsx'
import { JOINT_DEFAULTS } from './holes.jsx'
import { pocketHoles } from './pockets.jsx'
import { ROD_DEFAULTS, rodSupport } from './rods.jsx'

// Every setting the joinery reads, with its starting value. See holes.jsx and rods.jsx
// for where each one is from.
export const JOINERY_DEFAULTS = { ...JOINT_DEFAULTS, ...ROD_DEFAULTS }

/**
 * An assembly plan with how each joint is made filled in. It takes the plan assemblyPlan
 * resolves to and gives back a new one. Three things differ:
 *
 * - joints: each has its method and its tools (see methods.jsx), and two more fields:
 *     holes    for a joint made with pocket-hole screws, where its holes are drilled:
 *              pocketHoles' { board, end, face, from, at }, with one more field, `screw`:
 *              what the screw is called. null for every other joint.
 *     support  for the end of a rod, the support it hangs in: rodSupport's
 *              { board, face, support, screws, up, out }, with one more field, `screw`:
 *              what its screws are called. null for every other joint.
 *   Everything else about a joint is kept, with the wall screws of a rail among it.
 * - tools: every tool the joints take, each once, in the order the tool questions list
 *   them. It is a new field.
 * - notCovered: the plan's, without its 'fixings' entry. That entry says how the boards
 *   are joined is not in the steps, and now it is. An end that only a side wall holds
 *   still has no method, and the 'walls' entry still says so.
 *
 * A plan that is not ready has no joints, so it comes back with no tools and is
 * otherwise the same. The nodes and the steps are the plan's own lists, not copies.
 * The settings are in inches, and every length in the result is in stored units.
 */
export function joinery(plan, settings = JOINERY_DEFAULTS) {
  const joints = jointMethods(plan.joints, plan.nodes).map((joint) => {
    const holes = pocketHoles(joint, plan.nodes, settings)
    const support = rodSupport(joint, plan.nodes, settings)
    return {
      ...joint,
      holes: holes === null ? null : { ...holes, screw: settings.pocketScrew },
      support: support === null ? null : { ...support, screw: settings.supportScrew },
    }
  })
  const used = new Set(joints.flatMap((joint) => joint.tools))
  return {
    ...plan,
    joints,
    tools: TOOLS.filter((tool) => used.has(tool)),
    notCovered: plan.notCovered.filter((entry) => entry.what !== 'fixings'),
  }
}