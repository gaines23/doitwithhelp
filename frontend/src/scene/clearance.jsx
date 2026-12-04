import { T } from './constants';

const FLOOR_GAP = 2;         // clothes stop this far above the floor
const GAP_ABOVE = 1.5;       // and this far above whatever is under the rod
const NEAR = 3;              // something this close under the rod doesn't count
const LONGEST = 58;          // the longest garment drawn
export const HANG_DROP = 2.2;   // rod centre down to the top of a garment
export const MIN_HANG = 14;   // with less room than this, the rod is drawn empty.

function overlapsX(a, b) {
    return a.x0 < b.x1 - 0.01 && b.x0 < a.x1 - 0.01;
}

export function rodHang(rod, parts) {
    let top = FLOOR_GAP;
    for (const q of parts) {
        if (q.id === rod.id) continue;
        let y;
        if (q.type === "drawer") y = q.y0 + q.h;
        else if (q.type === "rod") y = q.y + 1;
        else if (q.type === "shelf") y = q.y;
        else continue;                       // panels, kicks and dividers don't limit a rod
        if (!overlapsX(rod, q)) continue;
        if (y < rod.y - NEAR && y + GAP_ABOVE > top) top = y + GAP_ABOVE;
    }
    return Math.min(LONGEST, rod.y - HANG_DROP - top);
}

// Free height above a shelf: up to the next shelf, the clothes on a rod above, or the ceiling.
// Takes parts in inches. H is the ceiling height.
export function shelfClear(shelf, parts, H) {
    let clear = H - shelf.y;
    for (const q of parts) {
        if (q.id === shelf.id || (q.type !== "shelf" && q.type !== "rod")) continue;
        if (!overlapsX(shelf, q) || q.y <= shelf.y) continue;
        if (q.type === "shelf") {
            clear = Math.min(clear, q.y - T - shelf.y);
        } else {
            const hang = rodHang(q, parts);
            clear = Math.min(clear, hang < MIN_HANG ? q.y - 1 - shelf.y : q.y - HANG_DROP - hang - shelf.y);
        }
    }
    return clear;
}