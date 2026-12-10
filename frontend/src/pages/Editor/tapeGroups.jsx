import { ZONE_DIMENSIONS } from '../../engine';
import { SPACES } from '../../spaces';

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
    },
    {
        name: "baseboard",
        title: "Measure the baseboard",
        hint: "The trim along the bottom of the walls inside the space. Height is up from the floor, thickness is out from the wall. Enter 0 for both if there is none.",
        fields: [
            { key: "height", label: "Baseboard height", min: 0 },
            { key: "thickness", label: "Baseboard thickness", min: 0 },
        ],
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