// How each joint of the assembly graph is made: its method, and the tools the method takes.
//
// Every method here is done from inside the bay, with the boards standing where they go.
// A screw driven through the far face of a panel is not one of them. At a side wall that
// face cannot be reached, and where two boards end on the two faces of one panel at one
// height, the first one up hides the place for the screws of the second.
//
//   'pocket_screws'  pocket-hole screws. The holes are drilled in one of the two boards
//                    while it lies flat, and the screws go through them into the other.
//   'rod_supports'   a rod end support screwed to the face the rod ends on
//   'wall_screws'    screws through a rail into the studs behind it
//   'rests'          nothing fixes it there: it stands on the floor, or lies on a rail
//   null             no method. Only for an end at a side wall, which nothing in the plan holds.
//
// TODO(verify): the choice of pocket-hole screws for every joint between two boards. Kreg's
// own closet organizer plan joins 3/4 in plywood towers and a 1x4 rail this way, and the
// published built-in guides (Fine Homebuilding, Family Handyman, Popular Woodworking) each
// fix a shelf between standing uprights from inside the bay. No source rates the joint for
// a shelf's load, and cabinetmakers are divided on pocket screws in melamine particleboard.

// The tools each method takes, by the names in tools/index.js.
export const JOINT_TOOLS = {
  pocket_screws: ['pocket_hole_jig', 'drill'],
  rod_supports: ['drill'],
  wall_screws: ['drill'],
  rests: [],
}

// The method for one joint. `types` gives the type of each node by its id.
function methodOf(joint, types) {
  if (joint.kind === 'at_back_wall') return 'wall_screws'
  if (joint.kind === 'on_floor') return 'rests'
  // A rod hangs in a pair of supports. Any other end on a face is screwed to it.
  if (joint.kind === 'end_on_face') return types.get(joint.part) === 'rod' ? 'rod_supports' : 'pocket_screws'
  // A shelf is screwed to the tops of the boards that stand under it. It only lies on a rail.
  if (joint.kind === 'on_top') return types.get(joint.to) === 'rail' ? 'rests' : 'pocket_screws'
  if (joint.kind === 'stands_on') return 'pocket_screws'
  return null
}

// The joints with their method and their tools filled in, in the order given. `joints` are
// boardJoints' and groundJoints', and `nodes` are assemblyNodes'. Nothing given is changed.
export function jointMethods(joints, nodes) {
  const types = new Map(nodes.map((node) => [node.id, node.type]))
  return joints.map((joint) => {
    const method = methodOf(joint, types)
    return { ...joint, method, tools: method === null ? [] : [...JOINT_TOOLS[method]] }
  })
}