import { BALANCED_DEFAULTS, roundHalfUp, toUnits } from "../../engine";
import { HANG_DROP } from '../../scene/clearance';
import { T } from '../../scene/constants';

export const BOARD_T = toUnits(T);

export function flip(parts, width) {
    return parts.map((part) => {
        if ("x" in part) return {...part, x: width - part.x - BOARD_T};
        return {...part, x0: width - part.x1, x1: width - part.x0};
    });
}

// The lowest a shelf or a rod may go, in stored units. TODO(verify): the prototype's 4 in and 30 in.
const LOWEST = { shelf: toUnits(4), rod: toUnits(30) };

// Moves a shelf or rod to height y, kept between its lowest height and the ceiling.
// Returns the same array when nothing moves, so no undo step is added.
export function moveY(parts, id, y, height) {
    const part = parts.find((p) => p.id === id);
    if (!part || !(part.type in LOWEST)) return parts;
    const to = Math.max(LOWEST[part.type], Math.min(height, y));
    if (to === part.y) return parts;
    return parts.map((p) => (p === part ? { ...p, y: to } : p));
}

// Parts the user can remove. Panels define the sections and a kick belongs to its drawers,
// so neither is removed by itself.
export const REMOVABLE = ["shelf", "rod", "drawer", "divider"];

export function removePart(parts, id) {
    const part = parts.find((p) => p.id === id);
    if (!part || !REMOVABLE.includes(part.type)) return parts;
    return parts.filter((p) => p !== part);
}

const S = BALANCED_DEFAULTS;      // starting values, in inches. TODO(verify)
const INCH = toUnits(1);
const SHORT_HANG = 30;            // room kept for clothes under a rod, in inches. TODO(verify)

const toInch = (units) => roundHalfUp(units / INCH) * INCH;   // to the nearest whole inch
const overlapsX = (a, b) => a.x0 < b.x1 && b.x0 < a.x1;

// The shelves, rods, drawers and kicks that sit in section s.
const inSection = (parts, s) => parts.filter((p) => "x0" in p && overlapsX(p, s));

// "shelf-7": one past the highest number this type has used in the design.
function nextId(parts, type) {
    const used = parts.filter((p) => p.type === type).map((p) => Number(p.id.split("-")[1]) || 0);
    return `${type}-${Math.max(0, ...used) + 1}`;
}

// The highest a new part may reach in section s: the underside of a shelf that runs past
// the section (a top shelf), or where the Balanced layout would put one.
function topOf(parts, s, height) {
    const over = inSection(parts, s).filter((p) => p.type === "shelf" && (p.x0 < s.x0 || p.x1 > s.x1));
    if (over.length === 0) return Math.min(toUnits(S.topMax), height - toUnits(S.topClear));
    return Math.min(...over.map((p) => p.y)) - BOARD_T;
}

// Adds a shelf across section s, in the middle of its largest open gap.
// Returns { parts, id }: the new list, and the new shelf's id so it can be selected.
export function addShelf(parts, s, height) {
    let top = topOf(parts, s, height);
    let floor = 0;
    const ys = [];
    for (const p of inSection(parts, s)) {
        if (p.type === "rod") top = Math.min(top, p.y - toUnits(HANG_DROP + SHORT_HANG));
        if (p.type === "drawer") floor = Math.max(floor, p.y0 + p.h);
        if (p.type === "shelf" && p.x0 >= s.x0 && p.x1 <= s.x1) ys.push(p.y);
    }
    top = Math.max(top, floor + 6 * INCH);   // a full section still gets a shelf, just above the floor

    const edges = [floor, ...ys.filter((y) => y > floor && y < top).sort((a, b) => a - b), top];
    let y = top;                             // no shelves yet: as high as it can go
    if (edges.length > 2) {
        let best = 0;
        for (let i = 0; i < edges.length - 1; i++) {
            const gap = edges[i + 1] - edges[i];
            if (gap > best) { best = gap; y = (edges[i] + edges[i + 1]) / 2; }
        }
    }

    const like = parts.find((p) => p.type === "panel") ?? { z: 0, d: toUnits(S.boardD) };
    const shelf = {
        id: nextId(parts, "shelf"), type: "shelf",
        x0: s.x0, x1: s.x1, y: toInch(y), z: like.z, d: like.d, contents: "folded",
    };
    return { parts: [...parts, shelf], id: shelf.id };
}
