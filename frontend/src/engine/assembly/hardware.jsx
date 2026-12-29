import { toolList } from '../tools/index.js'

// What the joinery of a plan needs bought, as lines for the shopping list, each in the
// shape of one of shoppingLines':
//   { id, what: 'pocket_screws', count, name }
// One screw for each pocket hole of the plan. `name` is what the screw is called, as text.
// The line is left out when the plan has no pocket hole.
//
// The sockets of the rods are not here: the shopping list has its own line for them, two
// for each rod. `plan` is an assembly plan that has been through `joinery`, as every plan
// assemblyPlan resolves to has: that plan's `hardware` is these lines. One that has not
// has no hole to count, so it gives no line. Nothing given is changed.
export function joineryLines(plan) {
  const holes = plan.joints.map((joint) => joint.holes ?? null).filter((each) => each !== null)
  const count = holes.reduce((sum, each) => sum + each.at.length, 0)
  return count > 0 ? [{ id: 'pocket_screws', what: 'pocket_screws', count, name: holes[0].screw }] : []
}

// The tools the joints of a plan take that the tool list of the design does not have,
// each in the shape of one of toolList's: { tool, status }. Today that is a pocket-hole
// jig, when a joint is made with pocket-hole screws: a drill is in the list already.
//
// status is 'have' when the tool is in the tool answers, 'get' when it is not, and
// 'unknown' when the tools question has no answer yet, as in toolList. `profile` is the
// design's tool profile. A plan that has not been through `joinery` names no tool. The
// `toolList` of the plan assemblyPlan resolves to is this list, for the design's profile.
export function joineryTools(plan, profile) {
  const listed = toolList(profile).map((each) => each.tool)
  const answered = Array.isArray(profile?.tools)
  return (plan.tools ?? [])
    .filter((tool) => !listed.includes(tool))
    .map((tool) => ({ tool, status: !answered ? 'unknown' : profile.tools.includes(tool) ? 'have' : 'get' }))
}