import { obstacleName } from '../../engine';

// What each kind of obstacle is called on screen.
export const KIND_LABELS = {
    outlet: "Outlet", switch: "Light switch", vent: "Vent", pipe: "Pipe", access: "Access panel",
    light: "Light", window: "Window", soffit: "Soffit", other: "Something else",
};

// Where an obstacle comes among those of its kind, counting from 1 in list order. 0 when it
// is the only one of its kind, which needs no number.
function numberOf(obstacle, obstacles) {
    const same = obstacles.filter((o) => o.kind === obstacle.kind);
    return same.length > 1 ? same.findIndex((o) => o.id === obstacle.id) + 1 : 0;
}

// The heading of an obstacle's card: "Outlet", or "Outlet 2" when there are several outlets.
export function obstacleTitle(obstacle, obstacles) {
    const n = numberOf(obstacle, obstacles);
    return n ? `${KIND_LABELS[obstacle.kind]} ${n}` : KIND_LABELS[obstacle.kind];
}

// An obstacle named in a sentence: "the outlet", as the check's messages say it, or
// "outlet 2" when there are several outlets.
export function obstacleInWords(obstacle, obstacles) {
    const n = numberOf(obstacle, obstacles);
    return n ? `${KIND_LABELS[obstacle.kind].toLowerCase()} ${n}` : obstacleName(obstacle);
}
