import { UNITS_PER_INCH } from '../../engine';

// A stored length (in 1/32") the way a tape reads it: "83 1/4", "17 1/2", "72" or "19/32".
export function tapeText(units) {
    const whole = Math.floor(units / UNITS_PER_INCH);
    let top = units % UNITS_PER_INCH;
    let bottom = UNITS_PER_INCH;
    // 16/32 is 1/2: halve both while the top is even.
    while (top > 0 && top % 2 === 0) {
        top /= 2;
        bottom /= 2;
    }
    if (top === 0) return String(whole);
    return whole === 0 ? `${top}/${bottom}` : `${whole} ${top}/${bottom}`;
}