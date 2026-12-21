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

export const CUTTING_OPTIONS = [
    { value: "self", label: "I'll cut it myself", hint: "You make the cuts, with your own saw." },
    { value: "store", label: "The store cuts it", hint: "You won't use a saw. The store makes every cut." },
    { value: "unknown", label: "I don't know yet", hint: "Counted as store cuts for now." },
];

// Whether the user has built furniture or shelves before. Stored as tool_profile.experience;
// `hint` says what the answer means.
export const EXPERIENCE_OPTIONS = [
    { value: "none", label: "No, never", hint: "This is your first build." },
    { value: "kits", label: "Only flat-pack kits", hint: "You've put together flat-pack furniture." },
    { value: "built", label: "Yes, from cut wood", hint: "You've cut wood and built shelves or furniture." },
    { value: "unknown", label: "I don't know yet", hint: "Counted as a first build for now." },
];

export const TOOL_OPTIONS = [
    { value: "drill", label: "Drill" },
    { value: "level", label: "Level" },
    { value: "stud_finder", label: "Stud finder", hint: "Finds the wood studs inside a wall." },
    { value: "circular_saw", label: "Circular saw" },
    { value: "saw_guide", label: "Saw guide", hint: "A long track or straight edge for the saw." },
    { value: "pocket_hole_jig", label: "Pocket-hole jig", hint: "Guides a drill to make angled screw holes." },
    { value: "table_saw", label: "Table saw" },
    { value: "router", label: "Router", hint: "Cuts grooves in a board." },
];

export const NO_TOOLS_OPTIONS = [
    { value: "none", label: "None of these" },
    { value: "unknown", label: "I don't know yet" },
];

export const GRADE_WORDS = {
    cuts: { store: "By the store", storeForNow: "By the store for now", guided: "By you, from full sheets" },
    joinery: { screws: "Screws", pocket: "Pocket-hole joints", dado: "Dado joints" },
    drawers: { yes: "You can build them", no: "Not with these answers" },
};

export const WALL_OPTIONS = [
    { value: "drywall", label: "Drywall", hint: "Also called plasterboard or sheetrock." },
    { value: "plaster", label: "Plaster", hint: "A hard coat over wood strips or board." },
    { value: "masonry", label: "Masonry", hint: "Brick, block or poured concrete." },
    { value: "unknown", label: "I don't know yet", hint: "You can answer this later." },
];