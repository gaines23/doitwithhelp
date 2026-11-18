// The kinds of space a design can start from, each with its default image.
// Keys must match Design.Space in backend/designs/models.py, and each image is
// public/defaults/space-<key>.svg.
// Usage: spaceImage(design.space), or Object.entries(SPACES) to list them in a picker.
export const SPACES = {
    closet: { label: "Closet", image: "/defaults/space-closet.svg" },
    bathroom: { label: "Bathroom", image: "/defaults/space-bathroom.svg" },
    bedroom: { label: "Bedroom", image: "/defaults/space-bedroom.svg" },
    entryway: { label: "Entryway", image: "/defaults/space-entryway.svg" },
    garage: { label: "Garage", image: "/defaults/space-garage.svg" },
    kitchen: { label: "Kitchen", image: "/defaults/space-kitchen.svg" },
    laundry: { label: "Laundry", image: "/defaults/space-laundry.svg" },
    "wall-shelving": { label: "Wall shelving", image: "/defaults/space-wall-shelving.svg" },
};

// Shown when a design's space is missing or unknown.
export const FALLBACK_SPACE_IMAGE = "/defaults/space-closet-balanced.svg";

export function spaceImage(space) {
    return SPACES[space]?.image ?? FALLBACK_SPACE_IMAGE;
}
