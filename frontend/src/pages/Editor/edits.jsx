import { BALANCED_DEFAULTS, roundHalfUp, sections, toUnits } from "../../engine";
import { HANG_DROP } from '../../scene/clearance';
import { ATTACH, T } from '../../scene/constants';

export const BOARD_T = toUnits(T);

export function flip(parts, width) {
    return parts.map((part) => {
        if ("x" in part) return {...part, x: width - part.x - BOARD_T};
        return {...part, x0: width - part.x1, x1: width - part.x0};
    });
}

// The lowest a shelf or a rod may go, in stored units. TODO(verify): the prototype's 4 in and 30 in.
const LOWEST = { shelf: toUnits(4), rod: toUnits(30) };

// A shelf plus every shelf joined to it end to end at the same height: the halves of a split.
function joined(parts, shelf) {
    const group = [shelf];
    for (let i = 0; i < group.length; i++) {
        for (const p of parts) {
            const meets = p.x0 === group[i].x1 || p.x1 === group[i].x0;
            if (p.type === "shelf" && p.y === shelf.y && meets && !group.includes(p)) group.push(p);
        }
    }
    return group;
}

// Moves a shelf or rod to height y, kept between its lowest height and the ceiling.
// A split shelf moves as one: its other halves, and the dividers standing on the seams.
// Returns the same array when nothing moves, so no undo step is added.
export function moveY(parts, id, y, height) {
    const part = parts.find((p) => p.id === id);
    if (!part || !(part.type in LOWEST)) return parts;
    const to = Math.max(LOWEST[part.type], Math.min(height, y));
    if (to === part.y) return parts;
    if (part.type !== "shelf") return parts.map((p) => (p === part ? { ...p, y: to } : p));

    const halves = joined(parts, part);
    const middle = (d) => d.x + BOARD_T / 2;
    const onSeam = (d) => d.type === "divider" && d.y0 === part.y
        && halves.some((s) => middle(d) === s.x0 || middle(d) === s.x1);
    return parts.map((p) => {
        if (halves.includes(p)) return { ...p, y: to };
        if (onSeam(p)) return { ...p, y0: to };
        return p;
    });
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
// When the only place left is where a shelf already is, returns the same parts and no id.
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

    // A shelf is placed to the whole inch, so one put at the top can sit a little above it.
    // It still counts as a shelf that is there, or the next one would land on it.
    const reach = Math.max(top, toInch(top));
    const edges = [floor, ...ys.filter((y) => y > floor && y <= reach).sort((a, b) => a - b), top];
    let y = top;                             // no shelves yet: as high as it can go
    if (edges.length > 2) {
        let best = 0;
        for (let i = 0; i < edges.length - 1; i++) {
            const gap = edges[i + 1] - edges[i];
            if (gap > best) { best = gap; y = (edges[i] + edges[i + 1]) / 2; }
        }
    }

    if (ys.includes(toInch(y))) return { parts, id: null };   // the gaps are too small to halve

    const like = parts.find((p) => p.type === "panel") ?? { z: 0, d: toUnits(S.boardD) };
    const shelf = {
        id: nextId(parts, "shelf"), type: "shelf",
        x0: s.x0, x1: s.x1, y: toInch(y), z: like.z, d: like.d, contents: "folded",
    };
    return { parts: [...parts, shelf], id: shelf.id };
}

const ROD_APART = 6 * INCH;   // a new rod stays this far from the rods already there. TODO(verify)

// Adds a rod across section s. With no y given, it takes the first of the usual heights
// that is clear of the rods already there. When every one of them has a rod, returns the
// same parts and no id.
export function addRod(parts, s, height, y) {
    if (y === undefined) {
        const taken = inSection(parts, s).filter((p) => p.type === "rod").map((p) => p.y);
        const high = topOf(parts, s, height) + BOARD_T - toUnits(S.rodDrop);
        const tries = [high, toUnits(S.lowerRod), toUnits(66), toUnits(54)];
        y = tries.find((t) => taken.every((v) => Math.abs(v - t) > ROD_APART)) ?? toUnits(60);
        if (taken.includes(y)) return { parts, id: null };
    }
    const like = parts.find((p) => p.type === "rod") ?? { z: toUnits(S.rodZ) };
    const rod = { id: nextId(parts, "rod"), type: "rod", x0: s.x0, x1: s.x1, y, z: like.z, contents: "mixed" };
    return { parts: [...parts, rod], id: rod.id };
}

// A new drawer's height when the section has none: a third of the Balanced drawer stack.
const DRAWER_H = Math.floor((toUnits(S.stackTop) - BOARD_T - toUnits(S.kickH)) / S.drawerCount);
const KICK_BACK = toUnits(1.625);   // a kick sits this far behind the drawer fronts. TODO(verify)

// Adds a drawer to section s, on top of the drawers already there or on a new toe kick.
// A shelf in its way moves up to sit on it. When it would not fit under the top, returns
// the same parts and no id.
export function addDrawer(parts, s, height) {
    const here = inSection(parts, s);
    let y0 = toUnits(S.kickH);
    let h = DRAWER_H;
    for (const p of here) {
        if (p.type === "drawer" && p.y0 + p.h >= y0) { y0 = p.y0 + p.h; h = p.h; }
    }
    if (y0 + h > topOf(parts, s, height)) return { parts, id: null };

    const sitsOn = y0 + h + BOARD_T;   // the top surface of a shelf resting on the new drawer
    const next = parts.map((p) => {
        const inWay = p.type === "shelf" && p.x0 >= s.x0 && p.x1 <= s.x1 && p.y > y0 && p.y < sitsOn;
        return inWay ? { ...p, y: sitsOn } : p;
    });

    const like = parts.find((p) => p.type === "panel") ?? { z: 0, d: toUnits(S.boardD) };
    if (!here.some((p) => p.type === "kick")) {
        next.push({
            id: nextId(parts, "kick"), type: "kick",
            x0: s.x0, x1: s.x1, h: toUnits(S.kickH), z: like.z + like.d - BOARD_T - KICK_BACK,
        });
    }
    const drawer = {
        id: nextId(parts, "drawer"), type: "drawer",
        x0: s.x0, x1: s.x1, y0, h, z: like.z, d: like.d, contents: "folded",
    };
    return { parts: [...next, drawer], id: drawer.id };
}

// Parts that can be duplicated.
export const COPYABLE = ["shelf", "rod", "drawer"];
const ADD = { shelf: addShelf, rod: addRod, drawer: addDrawer };

// Adds another part like this one: the same span, depth and contents, placed where a new
// part of its kind would go. Returns { parts, id }, or the same parts and no id.
export function duplicate(parts, id, height) {
    const part = parts.find((p) => p.id === id);
    if (!part || !COPYABLE.includes(part.type)) return { parts, id: null };
    const out = ADD[part.type](parts, part, height);   // the part's own x0 and x1 are the span
    if (out.id === null) return out;
    const keep = Object.fromEntries(["z", "d", "contents"].filter((k) => k in part).map((k) => [k, part[k]]));
    return { id: out.id, parts: out.parts.map((p) => (p.id === out.id ? { ...p, ...keep } : p)) };
}

// Moves a panel to x, kept a bay's width from the walls and the other panels, and takes
// along every shelf, rod, drawer and kick that ends at one of its faces. Each of those keeps
// a bay's width too, so the panel can't be pushed past the other end of half a split part.
// Returns the same array when the panel does not move.
export function movePanel(parts, id, x, width) {
    const panel = parts.find((p) => p.id === id && p.type === "panel");
    if (!panel) return parts;
    const gap = toUnits(S.bayMin);
    let lo = gap;
    let hi = width - gap - BOARD_T;
    for (const p of parts) {
        if (p.type !== "panel" || p === panel) continue;
        if (p.x < panel.x) lo = Math.max(lo, p.x + BOARD_T + gap);
        else hi = Math.min(hi, p.x - gap - BOARD_T);
    }
    const left = panel.x;              // the panel's two faces before the move
    const right = panel.x + BOARD_T;
    const near = (u, v) => Math.abs(u - v) < toUnits(ATTACH);
    for (const p of parts) {
        if (!("x0" in p)) continue;
        // One that is already narrower than a bay can't get narrower, but is not made wider.
        if (near(p.x1, left)) lo = Math.max(lo, Math.min(left, p.x0 + gap));
        if (near(p.x0, right)) hi = Math.min(hi, Math.max(left, p.x1 - gap - BOARD_T));
    }
    if (hi < lo) return parts;
    const to = Math.max(lo, Math.min(hi, x));
    if (to === panel.x) return parts;

    return parts.map((p) => {
        if (p === panel) return { ...p, x: to };
        if (!("x0" in p)) return p;
        const x1 = near(p.x1, left) ? to : p.x1;
        const x0 = near(p.x0, right) ? to + BOARD_T : p.x0;
        return x0 === p.x0 && x1 === p.x1 ? p : { ...p, x0, x1 };
    });
}

const HALF_INCH = toUnits(0.5);
const toHalfInch = (units) => roundHalfUp(units / HALF_INCH) * HALF_INCH;
const SPLIT_MIN_W = 16 * INCH;   // narrowest part that splits side by side. TODO(verify)
const SPLIT_MIN_H = 7 * INCH;    // shortest drawer that splits top and bottom. TODO(verify)

// Whether a part can be split. way is "side" (shelves and drawers) or "stack" (drawers).
export function canSplit(part, way) {
    if (way === "side") return (part.type === "shelf" || part.type === "drawer") && part.x1 - part.x0 >= SPLIT_MIN_W;
    return part.type === "drawer" && part.h >= SPLIT_MIN_H;
}

// The free height above a shelf: up to the next shelf over it, or the clothes of a rod.
function clearAbove(parts, shelf, height) {
    let clear = height - shelf.y;
    for (const p of parts) {
        if (p === shelf || !("x0" in p) || !overlapsX(p, shelf)) continue;
        if (p.type === "shelf" && p.y > shelf.y) clear = Math.min(clear, p.y - BOARD_T - shelf.y);
        if (p.type === "rod" && p.y > shelf.y) clear = Math.min(clear, p.y - toUnits(HANG_DROP + SHORT_HANG) - shelf.y);
    }
    return clear;
}

// Splits a shelf or drawer in two. The first half keeps the part's id. Side by side adds a
// divider on the seam. Returns the same array when the part can't be split that way.
export function split(parts, id, way, height) {
    const part = parts.find((p) => p.id === id);
    if (!part || !canSplit(part, way)) return parts;

    let first;
    const second = { ...part, id: nextId(parts, part.type) };
    const extra = [];
    if (way === "side") {
        const middle = toHalfInch((part.x0 + part.x1) / 2);
        const x = middle - BOARD_T / 2;   // the divider's left face
        const divider = { id: nextId(parts, "divider"), type: "divider", x };
        if (part.type === "drawer") {
            // The divider stands between the two drawers.
            first = { ...part, x1: x };
            second.x0 = x + BOARD_T;
            extra.push({ ...divider, y0: part.y0, h: part.h, z: part.z, d: part.d - BOARD_T });
        } else {
            // The halves meet, and the divider stands on top of the seam.
            first = { ...part, x1: middle };
            second.x0 = middle;
            const h = Math.max(4 * INCH, Math.min(14 * INCH, clearAbove(parts, part, height)));
            extra.push({ ...divider, y0: part.y, h, z: part.z, d: part.d - HALF_INCH });
        }
    } else {
        const lower = Math.ceil(part.h / 2);   // an odd unit goes to the lower drawer
        first = { ...part, h: lower };
        second.y0 = part.y0 + lower;
        second.h = part.h - lower;
    }

    const at = parts.indexOf(part);
    return [...parts.slice(0, at), first, second, ...extra, ...parts.slice(at + 1)];
}

// Refits the parts when the zone's width changes from `from` to `to`. The open space
// stretches or shrinks by one ratio and every panel and divider keeps its thickness, so
// parts that met before still meet. A section squeezed under a bay's minimum width loses
// its contents; its panels stay.
export function refitWidth(parts, from, to) {
    // The rigid spans, left to right. Boards that overlap count once.
    const rigid = [];
    const spans = parts.filter((p) => "x" in p).map((p) => [p.x, p.x + BOARD_T]).sort((m, n) => m[0] - n[0]);
    for (const [a, b] of spans) {
        const last = rigid[rigid.length - 1];
        if (last && a <= last[1]) last[1] = Math.max(last[1], b);
        else rigid.push([a, b]);
    }
    const boards = rigid.reduce((sum, [a, b]) => sum + (b - a), 0);
    if (from <= boards || to <= boards) return parts;   // no open space to scale

    // Where x lands: the boards to its left keep their size, the open space is scaled.
    const scale = (to - boards) / (from - boards);
    const place = (x) => {
        const hard = rigid.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(x, b) - a), 0);
        return roundHalfUp(hard + (x - hard) * scale);
    };
    const next = parts.map((p) => ("x" in p ? { ...p, x: place(p.x) } : { ...p, x0: place(p.x0), x1: place(p.x1) }));

    // Sections that have just become too narrow to use lose what is inside them.
    const min = toUnits(S.bayMin);
    const before = sections(parts, from, BOARD_T);
    const after = sections(next, to, BOARD_T);
    if (before.length !== after.length) return next;
    const gone = after.filter((s, i) => s.x1 - s.x0 < min && before[i].x1 - before[i].x0 >= min);
    const inside = (p, s) => ("x" in p ? p.x >= s.x0 && p.x + BOARD_T <= s.x1 : p.x0 >= s.x0 && p.x1 <= s.x1);
    return next.filter((p) => p.type === "panel" || !gone.some((s) => inside(p, s)));
}
