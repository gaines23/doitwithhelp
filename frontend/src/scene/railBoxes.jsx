import { toInches } from '../engine';

// The rails as the 3D view draws them: a box for each rail that has a width,
// { id, size, position, blocked }, in inches. `blocked` says something is in the rail's way. `rails` are wallMount's, in stored units. A rail lies
// flat against the back wall, its top edge under the shelf it sits under, between the
// faces it is fixed to. size is [along the wall, up, out from the wall] and position is
// the box's middle, as Board takes them.
export function railBoxes(rails) {
    return rails.filter((rail) => rail.width !== null).map((rail) => {
        const [x0, x1, y, width, thickness] = [rail.x0, rail.x1, rail.y, rail.width, rail.thickness].map(toInches);
        const blocked = (rail.inWay?.parts.length ?? 0) + (rail.inWay?.obstacles.length ?? 0) > 0;
        return { id: rail.id, size: [x1 - x0, width, thickness], position: [(x0 + x1) / 2, y - width / 2, thickness / 2], blocked };
    });
}