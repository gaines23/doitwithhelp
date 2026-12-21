import { CHECK_DEFAULTS, ZONE_DIMENSIONS, openingRange, toUnits } from '../../engine';
import { SPACES } from '../../spaces';
import { HEADER_MIN, OPENING_MAX } from '../../scene/shells/closet';
import { obstacleInWords } from './obstacleNames';

// A size of 0 off the tape: no baseboard.
const NONE = { value: 0, source: "measured" };

// Besides its fields, a group may have:
//   hints(zone)   what the picture shows for a field until it is measured, by field key, in 1/32"
//   quick(value)  one click that fills fields in: { label, fill }, or null with nothing to offer
export const TAPE_GROUPS = [
    {
        name: "opening",
        title: "Measure the door opening",
        hint: "Width and height are inside the door frame. A return wall is measured on the inside, from the side wall to the edge of the opening. Enter 0 if there is none.",
        fields: [
            { key: "left", label: "Left return wall", min: 0 },
            { key: "right", label: "Right return wall", min: 0 },
            { key: "width", label: "Opening width", min: 1 },
            { key: "height", label: "Opening height", min: 1 },
        ],
        // Until a return wall is measured the picture draws one of CHECK_DEFAULTS.returnGuess,
        // and the opening is what is left of the width between the two. Its height is the
        // shell's: OPENING_MAX, or less under a low ceiling.
        hints: (zone) => {
            if (zone.width?.value == null) return {};
            const guess = toUnits(CHECK_DEFAULTS.returnGuess);
            const range = openingRange(zone, { returnGuess: guess });
            const top = zone.height?.value != null
                ? Math.min(toUnits(OPENING_MAX), zone.height.value - toUnits(HEADER_MIN))
                : null;
            return {
                left: guess,
                right: guess,
                width: range.x1 > range.x0 ? range.x1 - range.x0 : null,
                height: top > 0 ? top : null,
            };
        },
        quick: (value) => (value?.left?.value != null && value?.right?.value == null
            ? { label: "Right same as left", fill: { right: value.left } }
            : null),
    },
    {
        name: "baseboard",
        title: "Measure the baseboard",
        hint: "The trim along the bottom of the walls inside the space. Height is up from the floor, thickness is out from the wall. Enter 0 for both if there is none.",
        fields: [
            { key: "height", label: "Baseboard height", min: 0 },
            { key: "thickness", label: "Baseboard thickness", min: 0 },
        ],
        quick: (value) => (value?.height?.value == null && value?.thickness?.value == null
            ? { label: "No baseboard", fill: { height: NONE, thickness: NONE } }
            : null),
    },
];

// The tape groups a space asks for. Only a closet has a door opening.
export function tapeGroups(space) {
    return TAPE_GROUPS.filter((group) => group.name !== "opening" || SPACES[space]?.label === "Closet");
}

// Everything that must be measured before the cut list is made: the three sizes, every
// field of the space's tape groups, and the question of what is in the way.
export function requiredToMeasure(space) {
    const paths = tapeGroups(space).flatMap((group) => group.fields.map((field) => `${group.name}.${field.key}`));
    return [...ZONE_DIMENSIONS, ...paths, "obstacles"];
}

// What a path from unmeasured() is called on screen, as in "Still to measure: width top".
export function pathLabel(path, obstacles = []) {
    if (path === "obstacles") return "what is in the way";
    const obstacle = obstacles.find((o) => path === `obstacles.${o.id}`);
    return obstacle ? obstacleInWords(obstacle, obstacles) : path.replace(".", " ");
}
