// The kinds of space a design can start from, each with its label, default image, and
// the text on its card on the New design page (desc), which lists every entry here.
// Keys must match Design.Space in backend/designs/models.py, and each image is
// public/defaults/space-<key>.svg.
// Usage: spaceImage(design.space), or Object.entries(SPACES) to list them in a picker.
export const SPACES = {
    closet: {
        label: "Closet",
        image: "/defaults/space-closet.svg",
        desc: "Hanging, shelves and drawers",
        sizeHint: "Width is wall to wall, height is floor to ceiling, depth is back wall to the door opening.",
        descriptionPlaceholder: "e.g. Update bathroom closet for more storage",
        sample: { width: 2304, height: 3072, depth: 768 },
        // The options of the Layout picker in ClosetPanel. The Hanging and Shelving
        // layouts themselves come in Milestone 4.
        layouts: [
            { value: "balanced", label: "Balanced" },
            { value: "hanging", label: "Hanging" },
            { value: "shelving", label: "Shelving" },
        ],
    },
    bathroom: { label: "Bathroom", image: "/defaults/space-bathroom.svg", desc: "Linen towers and over-toilet shelves" },
    bedroom: { label: "Bedroom", image: "/defaults/space-bedroom.svg", desc: "Wardrobes and built-ins" },
    entryway: { label: "Entryway", image: "/defaults/space-entryway.svg", desc: "Benches, cubbies and hooks" },
    garage: { label: "Garage", image: "/defaults/space-garage.svg", desc: "Shelving, bins and pegboards" },
    kitchen: { label: "Kitchen", image: "/defaults/space-kitchen.svg", desc: "Cabinets, pantry and open shelves" },
    laundry: { label: "Laundry", image: "/defaults/space-laundry.svg", desc: "Shelves and cabinets around machines" },
    "wall-shelving": { label: "Wall shelving", image: "/defaults/space-wall-shelving.svg", desc: "Shelves and storage on any wall" },
};

// Shown when a design's space is missing or unknown.
export const FALLBACK_SPACE_IMAGE = "/defaults/space-closet-balanced.svg";

export function spaceImage(space) {
    return SPACES[space]?.image ?? FALLBACK_SPACE_IMAGE;
}
