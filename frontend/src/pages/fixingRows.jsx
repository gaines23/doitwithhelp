// The rails of a design and the found studs each is screwed into, as the rows a screen or
// a PDF shows: { id, label, studs }. `studs` holds each stud's place from the left wall,
// in stored units, left to right. `mount` is what the engine's wallMount resolved to. The
// rails are numbered from the left wall, as the cut list numbers them.
export function fixingRows(mount) {
    return mount.rails.map((rail, i) => ({
        id: rail.id,
        label: `Rail ${i + 1}`,
        studs: mount.fixings.filter((fixing) => fixing.rail === rail.id).map((fixing) => fixing.x),
    }));
}
