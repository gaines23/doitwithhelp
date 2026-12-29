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
  // How far the holes at an end of a board are moved along its edge when another board ends
  // on the other face of the same panel at the same places, or when one board stands on a
  // shelf and another is under it at the same place. Each of the two is moved by
  // this much, the one toward the edge the holes are measured from and the other away from
  // it, so the screws that face each other end up twice this apart, 1/2 in, and the end
  // holes are 3/4 in and 1 1/4 in from the edges at the starting pocketEdge. TODO(verify):
  // this is the app's own choice. Family Handyman, "Building Cabinets with Pocket Screws"
  // (https://www.familyhandyman.com/project/building-cabinets-with-pocket-screws/), gives
  // the rule: "Since screws enter the center upright panel from opposite sides, be sure to
  // offset the pocket holes so the screws don't collide." A plan on Kreg's plans site says
  // the same. No source read gives a distance for the offset.
  pocketStagger: 0.25,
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
//
// A joint under twice pocketEdge long has no hole. One in its middle would be nearer to
// both of its ends than pocketEdge, and on a sliver it would be at the edge itself. The
// joinery then says that the place is too small: see the 'no_room' entry in joinery.jsx.
export function holePositions(length, settings = JOINT_DEFAULTS) {
  const edge = toUnits(settings.pocketEdge)
  const spacing = toUnits(settings.pocketSpacing)
  if (!(length > 0) || length < 2 * edge) return []
  if (length < 3 * edge) return [Math.floor(length / 2)]

  const span = length - 2 * edge
  const gaps = Math.ceil(span / spacing)
  return Array.from({ length: gaps + 1 }, (_, i) => edge + Math.floor((i * span) / gaps))
}