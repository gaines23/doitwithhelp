import { toUnits } from '../schema.js'

// Starting values for pocket-hole joints, in inches. Each is from published guidance found
// by a web search on 2026-12-24, with every cited page then opened and checked by a second
// reader. None is a structural rule: no source found rates a pocket-screwed shelf for a load.
export const JOINT_DEFAULTS = {
  // What the steps and the shopping list call the screw, as text. TODO(verify): Kreg's K4
  // manual pairs 3/4 in material with a 1 1/4 in screw. Kreg's screw guide and Woodcraft
  // give coarse thread for plywood, particleboard, MDF and melamine, and Kreg gives its
  // washer head for most uses.
  pocketScrew: '1 1/4 in coarse-thread washer-head pocket-hole screw',
  // How far the first and the last hole are from the edges of the board. TODO(verify): Kreg
  // gives 5/8 to 1 1/2 in (K4 manual), "about 1 in" (its FAQ) and 1 to 2 in (an article).
  pocketEdge: 1,
  // The most there may be between two holes. TODO(verify): Kreg gives 6 to 8 in, Woodsmith
  // 4 to 6 in and Family Handyman 8 to 12 in.
  pocketSpacing: 6,
}

// Where the pocket holes go along a joint: how far each one is from one end of the joint,
// in stored units, from the nearest to the farthest. `length` is how long the joint is:
// the depth of a shelf at its end, or the width of a rail.
//
// The first and the last hole are pocketEdge from the two ends, and the others are spread
// evenly between them with no more than pocketSpacing from one to the next. So how many
// there are is worked out, not chosen: three on the end of a 14 in shelf, two on a 3 1/2 in
// rail. A joint under three times pocketEdge long has one hole, in its middle. TODO(verify):
// Kreg's FAQ gives a board under 3 in wide one hole.
export function holePositions(length, settings = JOINT_DEFAULTS) {
  const edge = toUnits(settings.pocketEdge)
  const spacing = toUnits(settings.pocketSpacing)
  if (!(length > 0)) return []
  if (length < 3 * edge) return [Math.floor(length / 2)]

  const span = length - 2 * edge
  const gaps = Math.ceil(span / spacing)
  return Array.from({ length: gaps + 1 }, (_, i) => edge + Math.floor((i * span) / gaps))
}