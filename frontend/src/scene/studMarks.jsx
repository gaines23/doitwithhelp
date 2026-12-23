import { toInches } from '../engine';

// How wide a mark is drawn, in inches: as wide as a stud is thick.
// TODO(verify): 1 1/2 in for nominal 2 in lumber, dressed and dry, American Softwood Lumber Standard PS 20.
export const STUD_W = 1.5;

// The studs marked on the back wall, as the 3D view draws them: one mark for each stud,
// { id, x, found }, with x the stud's middle in inches from the left wall. `found` tells
// a stud the user found from one guessed from the spacing. A stud past the end of the
// wall is left out: the list on the Measured view says so beside its field. None until
// the space has a width.
export function studMarks(zone) {
    const width = zone?.width?.value;
    if (!(width > 0)) return [];
    return (zone.studs?.back ?? [])
        .filter((stud) => stud.x <= width)
        .map((stud) => ({ id: stud.id, x: toInches(stud.x), found: stud.source === "measured" }));
}