// How far out in front of its place a board starts its slide, in inches.
export const SLIDE = 12;
// How long the slide takes, in seconds.
export const SLIDE_SECONDS = 0.6;

// How far along its slide a board is, `seconds` after it started: 0 at the start, and 1
// once it is in place and from then on. It sets off fast and settles gently.
export function slideProgress(seconds, duration = SLIDE_SECONDS) {
    const t = Math.min(Math.max(seconds / duration, 0), 1);
    return 1 - (1 - t) ** 3;
}

// How far out in front of its place a board is at `progress` of its slide, in inches:
// `distance` at 0, and nothing at 1. A board comes straight in from the front, toward the
// back wall, so this is added to how far out from the back wall it is drawn.
export function slideOffset(progress, distance = SLIDE) {
    return (1 - progress) * distance;
}