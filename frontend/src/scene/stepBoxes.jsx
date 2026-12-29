import { toInches } from '../engine';

// The boards of the build steps as the 3D view of the instructions draws them: a box for
// each step, { id, n, rod, state, size, position }, in inches. `steps` are the rows of
// buildSteps, whose boxes are in stored units: x from the left wall, y up from the floor
// and z out from the back wall. size is [along the wall, up, out from the wall] and
// position is the box's middle, as Board takes them. A rod's box is the square around it,
// so `rod` says to draw it round. state says where the build is at step `at`: "done" for a
// board that is already up, "current" for the one this step puts up, and "later" for one
// that is still to come. With no `at`, every board is still to come.
export function stepBoxes(steps, at) {
    return steps.map((step) => {
        const { x0, x1, y0, y1, z0, z1 } = step.box;
        const [left, right, bottom, top, back, front] = [x0, x1, y0, y1, z0, z1].map(toInches);
        return {
            id: step.id,
            n: step.n,
            rod: step.type === "rod",
            state: step.n < at ? "done" : step.n === at ? "current" : "later",
            size: [right - left, top - bottom, front - back],
            position: [(left + right) / 2, (bottom + top) / 2, (back + front) / 2],
        };
    });
}