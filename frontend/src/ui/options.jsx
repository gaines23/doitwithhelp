export const DOOR_OPTIONS = [
        { value: "none", label: "None" },
        { value: "sliding", label: "Sliding" },
        { value: "bifold", label: "Bifold" },
        { value: "hinged", label: "Hinged" },
        { value: "pocket", label: "Pocket" },
        { value: "accordion", label: "Accordion" }
    ];

export const FINISHES = [
    { value: "birch", label: "Birch", swatch: "#D8C29D" },
    { value: "white", label: "White", swatch: "#F6F5F2" },
];

// What every rod in a design is made of. Stored as finish.rod; empty means metal.
// Kept in step by hand with ROD_MATERIALS in backend/designs/finish.py.
export const ROD_MATERIALS = [
    { value: "metal", label: "Metal", swatch: "#C9CCD1" },
    { value: "wood", label: "Wood", swatch: "#D8C29D" },
];

export const PART_LABELS = {
    panel: "Panel", shelf: "Shelf", rod: "Rod", drawer: "Drawer", divider: "Divider", kick: "Toe kick",
};

// What each kind of part can hold. A part type with no entry has no contents picker.
export const CONTENTS = {
    shelf: [
        { value: "folded", label: "Folded" },
        { value: "shoes", label: "Shoes" },
        { value: "bins", label: "Bins" },
        { value: "none", label: "None" },
    ],
    rod: [
        { value: "mixed", label: "Mixed" },
        { value: "short", label: "Shirts" },
        { value: "long", label: "Long" },
        { value: "none", label: "None" },
    ],
    drawer: [
        { value: "folded", label: "Folded" },
        { value: "none", label: "None" },
    ],
};

const BACK = { key: "z", label: "Distance from back wall", min: 0 };
const DEPTH = { key: "d", label: "Depth" };

export const PART_FIELDS = {
    panel: [{ key: "x", label: "Position", hint: "To the left face", min: 0 }, { key: "h", label: "Height" }, BACK, DEPTH],
    shelf: [
        { key: "x0", label: "Left edge", min: 0 },
        { key: "x1", label: "Right edge" },
        { key: "y", label: "Height", hint: "To the top surface" },
        BACK,
        DEPTH,
    ],
    rod: [
        { key: "x0", label: "Left end", min: 0 },
        { key: "x1", label: "Right end" },
        { key: "y", label: "Height", hint: "To the centre of the rod" },
        BACK,
    ],
    drawer: [
        { key: "x0", label: "Left edge", min: 0 },
        { key: "x1", label: "Right edge" },
        { key: "y0", label: "Bottom", min: 0 },
        { key: "h", label: "Height" },
        BACK,
        DEPTH,
    ],
    divider: [
        { key: "x", label: "Position", hint: "To the left face", min: 0 },
        { key: "y0", label: "Bottom", min: 0 },
        { key: "h", label: "Height" },
        BACK,
        DEPTH,
    ],
    kick: [{ key: "x0", label: "Left edge", min: 0 }, { key: "x1", label: "Right edge" }, { key: "h", label: "Height" }, BACK],
};