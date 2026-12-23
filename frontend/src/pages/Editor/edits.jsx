import {
    BALANCED_DEFAULTS, CHECK_DEFAULTS, atSideWall, box, boxesOverlap, buildProblems, overlapsZ, roundHalfUp, sections, toUnits,
} from "../../engine";
import { HANG_DROP } from '../../scene/clearance';
import { ATTACH, T } from '../../scene/constants';

export const BOARD_T = toUnits(T);

// The sizes the buildability check gives a part, so an edit and the check agree on what overlaps.
const SIZES = { boardT: toUnits(CHECK_DEFAULTS.boardT), rodR: toUnits(CHECK_DEFAULTS.rodR) };

// Whether a part would share space with any of these parts.
// `obstacles` are boxes an obstacle keeps clear, in zone coordinates: it may not be in those either.
function hits(parts, part, obstacles = []) {
    const b = box(part, SIZES);
    return obstacles.some((o) => boxesOverlap(o, b)) || parts.some((p) => {
        const other = box(p, SIZES);
        return other !== null && boxesOverlap(other, b);
    });
}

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

// The halves a divider stands between: those with an end under the divider's middle.
// Empty when the divider does not stand on one of these shelves' seams.
function seamOf(divider, halves) {
    if (divider.type !== "divider" || divider.y0 !== halves[0].y) return [];
    const middle = divider.x + BOARD_T / 2;
    return halves.filter((s) => middle === s.x0 || middle === s.x1);
}

// Whether a panel stands anywhere under the span from x0 to x1.
const overPanel = (parts, span) => parts.some((p) => p.type === "panel" && p.x < span.x1 && p.x + BOARD_T > span.x0);

// How far a shelf or rod may go: { low, high } for its y. It stops at the parts under and
// over it, so it can't be moved into or past one, at the ceiling, and at the tops of the
// panels that hold its ends. `group` is the part with the other halves of a split shelf.
// A divider standing on a lower shelf does not stop a shelf: it is cut down instead, but
// keeps an inch. A shelf with a divider of its own keeps an inch over it for the divider.
function reach(parts, part, group, height) {
    const isShelf = part.type === "shelf";
    const boxes = group.map((g) => box(g, SIZES));
    const bottom = boxes[0].y0;
    const top = boxes[0].y1;
    const own = isShelf && parts.some((p) => seamOf(p, group).length > 0) ? INCH : 0;
    let low = -Infinity;       // where the part's underside may go
    let high = height - own;   // and its top
    for (const p of parts) {
        if (group.includes(p) || seamOf(p, group).length > 0) continue;
        const b = box(p, SIZES);
        if (!b || !boxes.some((g) => overlapsX(g, b) && overlapsZ(g, b))) continue;
        if (isShelf && p.type === "divider") {
            if (b.y0 + INCH <= bottom) low = Math.max(low, b.y0 + INCH);
        } else if (b.y1 <= bottom) low = Math.max(low, b.y1);
        else if (b.y0 >= top) high = Math.min(high, b.y0 - own);
    }
    const x0 = Math.min(...group.map((g) => g.x0));
    const x1 = Math.max(...group.map((g) => g.x1));
    for (const p of parts) {
        if (p.type === "panel" && (p.x + BOARD_T === x0 || p.x === x1)) high = Math.min(high, p.h);
    }
    return { low: Math.max(LOWEST[part.type], low + part.y - bottom), high: high - (top - part.y) };
}

// Cuts down a divider that reaches up into a shelf, so it stops at the shelf's underside.
function cutUnder(parts, shelf) {
    const under = shelf.y - BOARD_T;
    const reaches = (p) => p.type === "divider" && p.x < shelf.x1 && p.x + BOARD_T > shelf.x0
        && p.y0 < under && p.y0 + p.h > under;
    return parts.some(reaches) ? parts.map((p) => (reaches(p) ? { ...p, h: under - p.y0 } : p)) : parts;
}

// Moves a shelf or rod to height y, as far as it can go: see reach.
// A split shelf moves as one: its other halves, and the dividers standing on the seams,
// which are made as tall as the room above the shelf allows, as when it was split.
// Returns the same array when nothing moves, so no undo step is added.
export function moveY(parts, id, y, height) {
    const part = parts.find((p) => p.id === id);
    if (!part || !(part.type in LOWEST)) return parts;
    const halves = part.type === "shelf" ? joined(parts, part) : [part];
    const { low, high } = reach(parts, part, halves, height);
    const to = Math.max(low, Math.min(high, y));
    if (to === part.y) return parts;
    if (part.type !== "shelf") return parts.map((p) => (p === part ? { ...p, y: to } : p));

    let moved = parts.map((p) => {
        if (halves.includes(p)) return { ...p, y: to };
        if (seamOf(p, halves).length > 0) return { ...p, y0: to };
        return p;
    });
    for (const s of halves) moved = cutUnder(moved, { ...s, y: to });
    return moved.map((p, i) => {
        const beside = seamOf(parts[i], halves);
        if (beside.length === 0) return p;
        return { ...p, h: Math.min(...beside.map((s) => dividerH(moved, { ...s, y: to }, height))) };
    });
}

// Parts the user can remove. Panels define the sections and a kick belongs to its drawers,
// so neither is removed by itself.
export const REMOVABLE = ["shelf", "rod", "drawer", "divider"];

// A split shelf is one board, so its halves go together, with the dividers on the seams.
// A drawer takes more with it: see removeDrawer.
export function removePart(parts, id) {
    const part = parts.find((p) => p.id === id);
    if (!part || !REMOVABLE.includes(part.type)) return parts;
    if (part.type === "drawer") return removeDrawer(parts, part);
    if (part.type !== "shelf") return parts.filter((p) => p !== part);
    const halves = joined(parts, part);
    return parts.filter((p) => !halves.includes(p) && seamOf(p, halves).length === 0);
}

// Whether a divider stands against the side of a drawer.
const beside = (d, drawer) => d.type === "divider" && (d.x === drawer.x1 || d.x + BOARD_T === drawer.x0)
    && d.y0 < drawer.y0 + drawer.h && drawer.y0 < d.y0 + d.h;

// Removes a drawer. A divider left with no drawer beside it goes too. The drawers above
// drop down onto what is left, with their dividers, so none is left over a gap. A toe
// kick left with no drawer over it is removed.
function removeDrawer(parts, drawer) {
    const rest = parts.filter((p) => p !== drawer);
    const drawers = rest.filter((p) => p.type === "drawer");
    let next = rest.filter((p) => !(beside(p, drawer) && !drawers.some((q) => beside(p, q))));

    // The drawers stacked over the removed one, from the lowest up.
    const stack = [drawer];
    for (const d of drawers.toSorted((a, b) => a.y0 - b.y0)) {
        if (stack.some((under) => overlapsX(d, under) && d.y0 >= under.y0 + under.h)) stack.push(d);
    }
    for (const d of stack.slice(1)) {
        const tops = next
            .filter((p) => p !== d && ["kick", "shelf", "drawer"].includes(p.type) && overlapsX(p, d))
            .map((p) => (p.type === "drawer" ? p.y0 + p.h : p.type === "kick" ? p.h : p.y))
            .filter((top) => top <= d.y0);
        const drop = tops.length > 0 ? d.y0 - Math.max(...tops) : 0;
        if (drop === 0) continue;
        next = next.map((p) => (p === d || beside(p, d) ? { ...p, y0: p.y0 - drop } : p));
    }

    return next.filter((p) => !(p.type === "kick" && overlapsX(p, drawer)
        && !next.some((q) => q.type === "drawer" && overlapsX(q, p))));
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
// the section (a top shelf) or, with no such shelf, where the Balanced layout would put
// one. Never higher than the panels at the section's sides, which have to hold the part's ends.
function topOf(parts, s, height) {
    const over = inSection(parts, s).filter((p) => p.type === "shelf" && (p.x0 < s.x0 || p.x1 > s.x1));
    const top = over.length > 0
        ? Math.min(...over.map((p) => p.y)) - BOARD_T
        : Math.min(toUnits(S.topMax), height - toUnits(S.topClear));
    const sides = parts.filter((p) => p.type === "panel" && (p.x + BOARD_T === s.x0 || p.x === s.x1));
    return Math.min(top, ...sides.map((p) => p.h));
}

// Adds a shelf across section s, in the middle of its largest open gap.
// Returns { parts, id }: the new list, and the new shelf's id so it can be selected.
// When the only place left is where a shelf already is, or inside another part, returns
// the same parts and no id.
// A gap whose middle is taken, by a part or by an obstacle, is passed over for the next largest.
// A divider standing under the new shelf is cut down to stop at its underside.
export function addShelf(parts, s, height, obstacles = []) {
    const limit = topOf(parts, s, height);   // the top shelf or the panel tops: nothing goes past it
    let top = limit;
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
    // The middle of each gap, largest gap first. No shelves yet: as high as it can go.
    const gaps = edges.slice(1).map((edge, i) => ({ size: edge - edges[i], y: (edge + edges[i]) / 2 }));
    const open = gaps.filter((gap) => gap.size > 0).toSorted((a, b) => b.size - a.size);
    const tries = edges.length > 2 ? open.map((gap) => gap.y) : [top];

    const like = s.like ?? parts.find((p) => p.type === "panel") ?? { z: 0, d: toUnits(S.boardD) };
    for (const y of tries) {
        // To the whole inch. That can round up into the room kept for clothes, but never past the limit.
        const at = Math.min(toInch(y), Math.floor(limit / INCH) * INCH);
        if (ys.includes(at)) continue;   // the gap is too small to halve
        const shelf = {
            id: nextId(parts, "shelf"), type: "shelf",
            x0: s.x0, x1: s.x1, y: at, z: like.z, d: like.d, contents: "folded",
        };
        const next = cutUnder(parts, shelf);
        if (!hits(next, shelf, obstacles)) return { parts: [...next, shelf], id: shelf.id };
    }
    return { parts, id: null };
}

const ROD_APART = 6 * INCH;   // a new rod stays this far from the rods already there. TODO(verify)

// Adds a rod across section s. With no y given, it takes the first of the usual heights
// that is clear of the rods already there and of every other part, so it never lands in a
// shelf, a drawer or a divider, and is no higher than just under the top, so a low space
// gets no rod above its panels. When no height is left, returns the same parts and no id.
// A height where the rod would be in an obstacle is not taken either.
export function addRod(parts, s, height, obstacles = [], y) {
    const like = s.like ?? parts.find((p) => p.type === "rod") ?? { z: toUnits(S.rodZ) };
    const at = (h) => ({ type: "rod", x0: s.x0, x1: s.x1, y: h, z: like.z });
    if (y === undefined) {
        const taken = inSection(parts, s).filter((p) => p.type === "rod").map((p) => p.y);
        const high = topOf(parts, s, height) + BOARD_T - toUnits(S.rodDrop);
        const tries = [high, toUnits(S.lowerRod), toUnits(66), toUnits(54)];
        const fits = (t) => t <= high && !hits(parts, at(t), obstacles);
        y = tries.find((t) => taken.every((v) => Math.abs(v - t) > ROD_APART) && fits(t)) ?? toUnits(60);
        if (taken.includes(y) || !fits(y)) return { parts, id: null };
    }
    const rod = { id: nextId(parts, "rod"), ...at(y), contents: "mixed" };
    return { parts: [...parts, rod], id: rod.id };
}

// A new drawer's height when the section has none: a third of the Balanced drawer stack.
const DRAWER_H = Math.floor((toUnits(S.stackTop) - BOARD_T - toUnits(S.kickH)) / S.drawerCount);
const KICK_BACK = toUnits(1.625);   // a kick sits this far behind the drawer fronts. TODO(verify)

// Adds a drawer to section s, on top of the drawers already there or on a new toe kick.
// The lowest shelf in its way moves up to sit on it. Any other shelf in its way, or where
// that shelf lands, is removed, so two shelves never end up in one place. When the drawer
// would not fit under the top, or would land in another part such as a rod, or the shelf
// would have no room left to sit on it, or it would be in an obstacle, returns the same parts and no id.
export function addDrawer(parts, s, height, obstacles = []) {
    const here = inSection(parts, s);
    let y0 = toUnits(S.kickH);
    let h = DRAWER_H;
    for (const p of here) {
        if (p.type === "drawer" && p.y0 + p.h >= y0) { y0 = p.y0 + p.h; h = p.h; }
    }
    const top = topOf(parts, s, height);
    if (y0 + h > top) return { parts, id: null };

    const hasKick = here.some((p) => p.type === "kick");
    const from = hasKick ? y0 : 0;     // a new stack needs the space for its toe kick too
    const sitsOn = y0 + h + BOARD_T;   // the top surface of a shelf resting on the new drawer
    const within = (p) => p.type === "shelf" && p.x0 >= s.x0 && p.x1 <= s.x1 && p.y > from;
    const inWay = parts.filter((p) => within(p) && p.y < sitsOn);
    if (inWay.length > 0 && sitsOn > top) return { parts, id: null };
    let next = parts;
    if (inWay.length > 0) {
        const lowest = inWay.reduce((a, b) => (b.y < a.y ? b : a));
        // A split shelf needs an inch over where it lands, for its divider.
        const halves = joined(parts, lowest);
        const over = parts.some((p) => seamOf(p, halves).length > 0) ? INCH : 0;
        for (const p of parts) {
            if (within(p) && p.y !== lowest.y && p.y < sitsOn + BOARD_T + over) next = removePart(next, p.id);
        }
        next = moveY(next, lowest.id, sitsOn, height);
    }

    const like = s.like ?? parts.find((p) => p.type === "panel") ?? { z: 0, d: toUnits(S.boardD) };
    if (!hasKick) {
        next = [...next, {
            id: nextId(parts, "kick"), type: "kick",
            x0: s.x0, x1: s.x1, h: toUnits(S.kickH), z: like.z + like.d - BOARD_T - KICK_BACK,
        }];
    }
    const drawer = {
        id: nextId(parts, "drawer"), type: "drawer",
        x0: s.x0, x1: s.x1, y0, h, z: like.z, d: like.d, contents: "folded",
    };
    if (hits(next, drawer, obstacles)) return { parts, id: null };
    return { parts: [...next, drawer], id: drawer.id };
}

// Parts that can be duplicated.
export const COPYABLE = ["shelf", "rod", "drawer"];
const ADD = { shelf: addShelf, rod: addRod, drawer: addDrawer };

// Adds another part like this one: the same span, depth and contents, placed where a new
// part of its kind would go. Half of a split shelf is copied as the whole board, so both
// ends of the copy are held. A shelf that passes over panels is not copied: a copy lower
// down would run through them. Returns { parts, id }, or the same parts and no id.
export function duplicate(parts, id, height, obstacles = []) {
    const part = parts.find((p) => p.id === id);
    if (!part || !COPYABLE.includes(part.type)) return { parts, id: null };
    let span = part;   // the part's own x0 and x1
    if (part.type === "shelf") {
        const halves = joined(parts, part);
        span = { x0: Math.min(...halves.map((s) => s.x0)), x1: Math.max(...halves.map((s) => s.x1)) };
        if (overPanel(parts, span)) return { parts, id: null };
    }
    // `like` is the part being copied: the copy is tried at its depth, not the usual one.
    const out = ADD[part.type](parts, { x0: span.x0, x1: span.x1, like: part }, height, obstacles);
    if (out.id === null) return out;
    const keep = Object.fromEntries(["z", "d", "contents"].filter((k) => k in part).map((k) => [k, part[k]]));
    return { id: out.id, parts: out.parts.map((p) => (p.id === out.id ? { ...p, ...keep } : p)) };
}

// Moves a panel to x, kept a bay's width from the walls and the other panels, and takes
// along every shelf, rod, drawer and kick that ends at one of its faces. Each of those keeps
// a bay's width too, so the panel can't be pushed past the other end of half a split part.
// A shelf lying on top of the panel is not held by its faces and stays where it is.
// A panel that stands at a side wall is not moved: it holds the ends at that wall.

// Returns the same array when the panel does not move.
export function movePanel(parts, id, x, width) {
    const panel = parts.find((p) => p.id === id && p.type === "panel");
    if (!panel) return parts;
    if (atSideWall(panel, width, BOARD_T)) return parts;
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
    const fixed = (p) => !("x0" in p) || (p.type === "shelf" && p.y - BOARD_T >= panel.h);
    for (const p of parts) {
        if (fixed(p)) continue;
        // One that is already narrower than a bay can't get narrower, but is not made wider.
        if (near(p.x1, left)) lo = Math.max(lo, Math.min(left, p.x0 + gap));
        if (near(p.x0, right)) hi = Math.min(hi, Math.max(left, p.x1 - gap - BOARD_T));
    }
    if (hi < lo) return parts;
    const to = Math.max(lo, Math.min(hi, x));
    if (to === panel.x) return parts;

    return parts.map((p) => {
        if (p === panel) return { ...p, x: to };
        if (fixed(p)) return p;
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
// With solid set, clothes don't count: only the next shelf, a rod itself and the ceiling.
function clearAbove(parts, shelf, height, solid = false) {
    let clear = height - shelf.y;
    for (const p of parts) {
        if (p === shelf || !("x0" in p) || !overlapsX(p, shelf)) continue;
        if (p.type === "shelf" && p.y > shelf.y) clear = Math.min(clear, p.y - BOARD_T - shelf.y);
        // A divider may stand in the room kept for clothes, but not in the rod itself.
        const under = solid ? SIZES.rodR : toUnits(HANG_DROP + SHORT_HANG);
        if (p.type === "rod" && p.y > shelf.y) clear = Math.min(clear, p.y - under - shelf.y);
    }
    return clear;
}

// How tall a divider standing on a shelf is: the free height above the shelf, between 4 and
// 14 in, but never up into the next shelf, a rod or the ceiling.
function dividerH(parts, shelf, height) {
    const h = Math.max(4 * INCH, Math.min(14 * INCH, clearAbove(parts, shelf, height)));
    return Math.max(1, Math.min(h, clearAbove(parts, shelf, height, true)));
}

// Splits a shelf or drawer in two. The first half keeps the part's id. Side by side adds a
// divider on the seam, when there is room for one. Returns the same array when the part can't be split that way.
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
            // With less than an inch over the shelf there is no room for a divider.
            if (clearAbove(parts, part, height, true) >= INCH) {
                extra.push({ ...divider, y0: part.y, h: dividerH(parts, part, height), z: part.z, d: part.d - HALF_INCH });
            }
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
        // The boards are whole units, so only the open part is rounded: a part that ends at a
        // board's face lands exactly on it again.
        return hard + roundHalfUp((x - hard) * scale);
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

// Refits the parts when the zone's height changes from `from` to `to`. The parts at the
// top follow the ceiling the way the layouts place them: the top shelf, the panels under
// it and the rods hung just under it move by as much as the top shelf's height changes,
// which is nothing while both ceilings are above its reach. Everything else stays where
// it is from the floor. Then whatever still reaches past the new top is squeezed under it.
// Parts that no longer fit at all are left for dropUnbuildable.
export function refitHeight(parts, from, to) {
    const topAt = (h) => Math.min(toUnits(S.topMax), h - toUnits(S.topClear));
    const was = topAt(from);
    const by = topAt(to) - was;
    const drop = toUnits(S.rodDrop);
    let next = by === 0 ? parts : parts.map((p) => {
        if (p.type === "panel" && p.h === was - BOARD_T) return { ...p, h: p.h + by };
        if (p.type === "shelf" && p.y === was) return { ...p, y: p.y + by };
        if (p.type === "divider" && p.y0 === was) return { ...p, y0: p.y0 + by };
        if (p.type === "rod" && p.y === was - drop) return { ...p, y: p.y + by };
        return p;
    });

    // Nothing goes through the ceiling, and no panel goes through a shelf lying on it.
    next = next.map((p) => (p.type === "shelf" && p.y > to ? { ...p, y: to } : p));
    next = next.map((p) => {
        if (p.type !== "panel") return p;
        const over = next.filter((q) => q.type === "shelf" && overPanel([p], q)).map((q) => q.y - BOARD_T);
        const h = Math.min(p.h, to, ...over.filter((under) => under > 0));
        return h === p.h ? p : { ...p, h };
    });
    // A rod that no longer fits under its top hangs just under it.
    next = next.map((p) => {
        if (p.type !== "rod") return p;
        const top = topOf(next, p, to);
        return p.y + SIZES.rodR > top ? { ...p, y: top + BOARD_T - drop } : p;
    });
    // A divider stops at the shelf over it, and at the ceiling.
    for (const shelf of next.filter((p) => p.type === "shelf")) next = cutUnder(next, shelf);
    next = next.map((p) => (p.type === "divider" && p.y0 < to && p.y0 + p.h > to ? { ...p, h: to - p.y0 } : p));

    return next.every((p, i) => p === parts[i]) ? parts : next;
}

// Refits the parts when the zone's depth changes to `to`. Nothing changes while every
// part still fits. A board that would stick out of the front is cut back to the new
// depth, and a rod or a toe kick moves back with the fronts.
export function refitDepth(parts, to) {
    const next = parts.map((p) => {
        const b = box(p, SIZES);
        if (!b) return p;
        if (p.type === "kick") {
            const z = Math.max(0, to - BOARD_T - KICK_BACK);
            return p.z > z ? { ...p, z } : p;
        }
        if (b.z1 <= to) return p;
        if (p.type === "rod") return { ...p, z: to - SIZES.rodR };
        return { ...p, d: Math.max(1, to - p.z) };
    });
    return next.every((p, i) => p === parts[i]) ? parts : next;
}

// The errors the buildability check finds in the design `after` that `before` did not have.
// Each design is { zone, parts }. Warnings are left out: they never stop an edit.
// So is a drawer behind a door: it is reported, but no edit is refused and no part removed for it.
export function newErrors(before, after) {
    const key = (p) => `${p.check}|${p.parts.join()}|${(p.obstacles ?? []).join()}|${p.message}`;
    const errors = (design) => buildProblems(design).filter((p) => p.severity === "error" && p.check !== "door");
    const had = new Set(errors(before).map(key));
    return errors(after).filter((p) => !had.has(key(p)));
}

// The last step of a refit: removes parts until the design has no error that `before`
// did not have. Of the parts in an error, the narrowest goes, so a divider goes before a
// shelf and a shelf in one section before the top shelf. A panel or a toe kick is never
// removed to make room, so an error only they can fix is left for the check to report.
// One panel does go: a panel the new size has left with no height or no depth. There is no
// board left to build, and no edit removes a panel. A shelf or rod that it held then goes
// like any other part that does not fit. A toe kick that ran to it goes here, because no
// check reports a toe kick with an open end, and its drawers go after it.
export function dropUnbuildable(before, design) {
    const wide = (p) => ("x0" in p ? p.x1 - p.x0 : BOARD_T);
    const sizeless = newErrors(before, design).filter((error) => error.check === "size").flatMap((error) => error.parts);
    const noBoard = (p) => p.type === "panel" && sizeless.includes(p.id);
    // The same array when nothing goes, so a refit that changes nothing is seen as no change.
    let parts = design.parts;
    if (parts.some(noBoard)) {
        parts = parts.filter((p) => !noBoard(p));
        // A toe kick runs from a panel or a side wall to a panel or a side wall. One that has
        // lost an end goes. The drawers on it then have nothing under them, which the check
        // reports, so the loop below removes them, with their dividers.
        const width = design.zone.width?.value;
        const panels = parts.filter((p) => p.type === "panel");
        const held = (kick) => (kick.x0 === 0 || panels.some((p) => p.x + BOARD_T === kick.x0))
            && (kick.x1 === width || panels.some((p) => p.x === kick.x1));
        parts = parts.filter((p) => p.type !== "kick" || held(p));
    }
    for (let i = design.parts.length; i > 0; i--) {
        // The first new error with a part that can be removed. One about only a panel or a
        // toe kick is passed over, so it does not hide the errors after it.
        const removable = parts.filter((p) => REMOVABLE.includes(p.type));
        const involved = newErrors(before, { ...design, parts })
            .map((error) => removable.filter((p) => error.parts.includes(p.id)))
            .find((list) => list.length > 0);
        if (!involved) break;
        const victim = involved.reduce((a, b) => (wide(b) <= wide(a) ? b : a));
        parts = removePart(parts, victim.id);
    }
    return parts;
}
