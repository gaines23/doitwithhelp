// Starting values for the supports a rod hangs in. Each is from published guidance found by
// a web search on 2026-12-24, with every cited page then opened and checked by a second
// reader. No maker's page that was read gives a load for the supports.
export const ROD_DEFAULTS = {
  // Screws in each support. TODO(verify): Knape & Vogt's flanges for a 1 5/16 in rod, 764
  // and 766, have three screw holes each.
  supportScrews: 3,
  // What the steps call those screws, as text. TODO(verify): two listings pack #8 x 3/4 in
  // screws with the supports. No source says a 3/4 in screw is safe in a 3/4 in panel whose
  // other face is seen, so the steps name the screws in the pack and say to check them.
  supportScrew: 'the screws packed with the sockets',
  // The same screws for a rod that hangs in one socket, its other end being at a bare side
  // wall: its step speaks of one socket, so these words do too. Text, as supportScrew is.
  supportScrewOne: 'the screws packed with the socket',
}

// The support one end of a rod hangs in, or null for a joint that is made another way:
//   { board, face, support, screws, up, out }
//
// - board is the id of the board the support is screwed to, and face says which of its
//   faces: 'right' for the left end of a rod, 'left' for the right end.
// - support is 'closed' or 'open'. A rod hangs in one of each: its end is pushed into the
//   closed one, a full ring, and its other end is then lowered into the open one, a cup
//   with its opening up. The closed one is at the rod's left end.
// - screws is how many screws hold the support.
// - up and out say where the middle of the support goes on that face, in stored units:
//   up from the floor, and out from the back wall. It is the middle of the rod.
//
// `joint` is one of jointMethods', and `nodes` are assemblyNodes'.
// TODO(verify): one closed and one open support, the open one with its opening up, and the
// rod into the closed one first: Rev-A-Shelf, Weaber and Knape & Vogt. No source says which
// end gets the closed one, so the left is a choice made here.
export function rodSupport(joint, nodes, settings = ROD_DEFAULTS) {
  if (joint.method !== 'rod_supports') return null
  const { box } = nodes.find((node) => node.id === joint.part)
  return {
    board: joint.to,
    face: joint.end === 'left' ? 'right' : 'left',
    support: joint.end === 'left' ? 'closed' : 'open',
    screws: settings.supportScrews,
    up: Math.floor((box.y0 + box.y1) / 2),
    out: Math.floor((box.z0 + box.z1) / 2),
  }
}