export const RETURN = 3;
export const OPENING_MAX = 80;
export const HEADER_MIN = 3.5;
export const FRONT_WALL_T = 4.5;

export function closetShell({ W, H, D }) {
    const oh = Math.min(OPENING_MAX, H - HEADER_MIN);
    const ow = W - 2 * RETURN;
    const frontZ = D + FRONT_WALL_T / 2;

    return {
        oh, 
        items: [
            plane("floor", "floor", "floor", [760, 760], [W / 2, 0, D + 140], -Math.PI / 2),
            box("back", "back", "inner", [W + 2, H, 1], [W / 2, H / 2, -0.5]),
            box("side-left", "left", "inner", [1, H, D], [-0.5, H / 2, D / 2]),
            box("header", "front", "wall", [ow, H - oh, FRONT_WALL_T], [W / 2, (H + oh) / 2, frontZ]),
            
        ]
    }
}