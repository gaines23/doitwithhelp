// The four corners of the back wall, marked on a design's photo. The working-out for the
// marking screen, with no React in it.
//
// Corners are four points, each [x, y] in the stored photo's pixels, counted from the
// photo's top left with y running down. Their order is top left, top right, bottom right,
// bottom left. The server checks the same things when they are saved
// (backend/designs/photo_corners.py).
//
// photo is the design's photo: { url, px_width, px_height, corners, created_on }.

// Where the marks start on a photo that has none: a quarter of the way in from each edge,
// so all four are easy to see and to get hold of.
export function startCorners(photo) {
    const x = Math.round(photo.px_width / 4);
    const y = Math.round(photo.px_height / 4);
    return [
        [x, y],
        [photo.px_width - x, y],
        [photo.px_width - x, photo.px_height - y],
        [x, photo.px_height - y],
    ];
}

// A point as a corner can be stored: on a whole pixel, and moved onto the photo if it was
// off it.
export function onPhoto([x, y], photo) {
    const within = (n, max) => Math.min(Math.max(Math.round(n), 0), max);
    return [within(x, photo.px_width), within(y, photo.px_height)];
}

// A place on the screen as a place on the photo.
//   clientX, clientY  where the pointer is, as a pointer event gives it
//   rect              where the photo is drawn on the screen: its getBoundingClientRect()
// null while the photo has no size on the screen.
export function toPhoto(clientX, clientY, rect, photo) {
    if (!(rect.width > 0 && rect.height > 0)) return null;
    return onPhoto([
        (clientX - rect.left) / rect.width * photo.px_width,
        (clientY - rect.top) / rect.height * photo.px_height,
    ], photo);
}

// The same corners with one of them moved. index is 0 to 3, in the order above.
export function moveCorner(corners, index, point) {
    return corners.map((corner, i) => (i === index ? point : corner));
}

// Which way the path from a to b to c bends. Above 0 is a turn to the right as it looks on
// the photo, where y runs down. 0 is no bend: the three are in a line, or two are the same.
function turn(a, b, c) {
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
}

// Whether four corners make the shape a wall has in a photo. The server refuses any that
// don't, so the page checks first.
export function isWall(corners) {
    const [topLeft, topRight, bottomRight, bottomLeft] = corners;
    // A flat wall shows in a photo as a shape with four corners that all point outwards.
    // Going round it in the order above, every corner is then a turn to the right.
    const turnsRight = corners.every((corner, i) => turn(corner, corners[(i + 1) % 4], corners[(i + 2) % 4]) > 0);
    // And each point is the corner it is kept as: the left ones are left of the right ones,
    // and the top ones are above the bottom ones.
    const inPlace = topLeft[0] < topRight[0]
        && bottomLeft[0] < bottomRight[0]
        && topLeft[1] < bottomLeft[1]
        && topRight[1] < bottomRight[1];
    return turnsRight && inPlace;
}