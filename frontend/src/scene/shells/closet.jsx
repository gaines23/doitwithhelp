export const RETURN = 3;
export const OPENING_MAX = 80;
export const HEADER_MIN = 3.5;
export const FRONT_WALL_T = 4.5;

// Trim sizes, from the prototype. TODO(verify)
const side = 320;       // length of front wall drawn on each side of the opening
const jamb = 0.75;      // door frame thickness
const casingW = 3.5;    // casing width
const casingT = 0.75;   // casing thickness
const baseH = 4.5;      // baseboard height
const baseT = 0.6;      // baseboard thickness
const baseLen = side - casingW;

// x0 and x1 are the edges of the clear opening, from the left wall, and top is its height.
// Left out, the opening is drawn with a RETURN wall on each side, as tall as it can be.
export function closetShell({ W, H, D, x0 = RETURN + jamb, x1 = W - RETURN - jamb, top = null, baseboard = null }) {
    const oh = Math.min(top ?? OPENING_MAX, H - HEADER_MIN);
    const left = x0 - jamb;      // where the front wall ends on each side of the opening
    const right = x1 + jamb;
    const ow = right - left;
    const mid = (left + right) / 2;
    const frontZ = D + FRONT_WALL_T / 2;
    // These two use D, which only exists inside this function.
    const casingZ = D + FRONT_WALL_T + casingT / 2;
    const baseZ = D + FRONT_WALL_T + baseT / 2;

    // The baseboard inside the space, along the back and side walls: { h, t } in inches.
    // Drawn only when it has a height and a thickness.
    const { h, t } = baseboard ?? {};
    const inside = h > 0 && t > 0 ? [
        box("baseboard-in-back", "back", "trim", [W, h, t], [W / 2, h / 2, t / 2]),
        box("baseboard-in-left", "left", "trim", [t, h, D], [t / 2, h / 2, D / 2]),
        box("baseboard-in-right", "right", "trim", [t, h, D], [W - t / 2, h / 2, D / 2]),
    ] : [];

    return {
        oh,
        opening: { x0, x1, top: oh, z: D },
        faces: {
            left: { normal: [-1, 0, 0], point: [0, 0, 0] },
            right: { normal: [1, 0, 0], point: [W, 0, 0] },
            front: { normal: [0, 0, 1], point: [0, 0, D] },
            ceiling: { normal: [0, 1, 0], point: [0, H, 0] },
        },
        items: [
            plane("floor", "floor", "floor", [760, 760], [W / 2, 0, D + 140], -Math.PI / 2),
            box("back", "back", "inner", [W + 2, H, 1], [W / 2, H / 2, -0.5]),
            box("side-left", "left", "inner", [1, H, D], [-0.5, H / 2, D / 2]),
            box("header", "front", "wall", [ow, H - oh, FRONT_WALL_T], [mid, (H + oh) / 2, frontZ]),
            plane("ceiling", "ceiling", "ceil", [760, 760], [W / 2, H, D + 140], Math.PI / 2),
            box("side-right", "right", "inner", [1, H, D], [W + 0.5, H / 2, D / 2]),

            box("front-left", "front", "wall", [side, H, FRONT_WALL_T], [left - side / 2, H / 2, frontZ]),
            box("front-right", "front", "wall", [side, H, FRONT_WALL_T], [right + side / 2, H / 2, frontZ]),

            box("jamb-left", "front", "trim", [jamb, oh, FRONT_WALL_T], [left + jamb / 2, oh / 2, frontZ]),
            box("jamb-right", "front", "trim", [jamb, oh, FRONT_WALL_T], [right - jamb / 2, oh / 2, frontZ]),
            box("jamb-head", "front", "trim", [ow, jamb, FRONT_WALL_T], [mid, oh - jamb / 2, frontZ]),

            box("casing-left", "front", "trim", [casingW, oh + casingW, casingT], [left - casingW / 2, (oh + casingW) / 2, casingZ]),
            box("casing-right", "front", "trim", [casingW, oh + casingW, casingT], [right + casingW / 2, (oh + casingW) / 2, casingZ]),
            box("casing-head", "front", "trim", [ow + 2 * casingW, casingW, casingT], [mid, oh + casingW / 2, casingZ]),

            box("baseboard-left", "front", "trim", [baseLen, baseH, baseT], [left - casingW - baseLen / 2, baseH / 2, baseZ]),
            box("baseboard-right", "front", "trim", [baseLen, baseH, baseT], [right + casingW + baseLen / 2, baseH / 2, baseZ]),
            ...inside,
        ]
    }
}

function box(key, wall, material, size, position) {
    return { key, wall, shape: "box", material, size, position }
}

function plane(key, wall, material, size, position, rotationX) {
    return { key, wall, shape: "plane", material, size, position, rotationX }
}