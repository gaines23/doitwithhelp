export const WALL_VIEWS = [
    { value: "all", label: "All walls" },
    { value: "some", label: "Some walls" },
    { value: "none", label: "No walls" },
];

// Whether a wall is drawn. face is the wall's entry in the shell's faces, if it has one.
// eye is where the camera is, in the room's own coordinates.
export function wallVisible(view, name, face, eye) {
    if (view === "all" || name === "floor") return true;
    if (view === "none") return false;
    if (!face) return true;     // "some": a wall you can't get behind, like the back, stays

    const [nx, ny, nz] = face.normal;
    const [px, py, pz] = face.point;
    const outside = nx * (eye.x - px) + ny * (eye.y - py) + nz * (eye.z - pz);
    return outside <= 0;
}
