// The working-out that lays a photo of the back wall flat. In the photo the wall is a
// leaning four-sided shape, because the camera was not square to it. Given the wall's four
// corners on the photo, this says which spot of the photo shows any place on the wall.
//
// A place on the wall is [u, v]: u runs 0 to 1 from the wall's left edge to its right, and
// v runs 0 to 1 from its top to its bottom. A spot on the photo is [x, y] in the photo's
// pixels, from the photo's top left with y running down. corners is four such spots: top
// left, top right, bottom right, bottom left (see pages/Editor/photoCorners.jsx).
//
// No React and no three.js here. Nothing here is a length in the design, so these are
// ordinary numbers with fractions.

// The eight numbers that carry a place on the wall to its spot on the photo:
//   x = (a*u + b*v + c) / (g*u + h*v + 1)
//   y = (d*u + e*v + f) / (g*u + h*v + 1)
// given as [a, b, c, d, e, f, g, h]. g and h are what make the far side of the wall take
// up less of the photo than the near side. For a wall seen square on, both are 0.
// corners must make the shape of a wall (isWall in photoCorners.jsx), or this divides by 0.
export function wallToPhoto(corners) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners;
    // The two edges that meet at the bottom right corner.
    const dx1 = x1 - x2;
    const dy1 = y1 - y2;
    const dx2 = x3 - x2;
    const dy2 = y3 - y2;
    // How far the shape is from having its opposite edges equal. 0 and 0 for a shape with
    // no leaning-away in it.
    const sx = x0 - x1 + x2 - x3;
    const sy = y0 - y1 + y2 - y3;

    const bottom = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / bottom;
    const h = (dx1 * sy - sx * dy1) / bottom;
    return [
        x1 - x0 + g * x1, x3 - x0 + h * x3, x0,
        y1 - y0 + g * y1, y3 - y0 + h * y3, y0,
        g, h,
    ];
}

// The spot on the photo that shows the place [u, v] on the wall. numbers is what
// wallToPhoto gave.
export function photoSpot(numbers, u, v) {
    const [a, b, c, d, e, f, g, h] = numbers;
    const w = g * u + h * v + 1;
    return [(a * u + b * v + c) / w, (d * u + e * v + f) / w];
}

// What a 3D wall needs to wear the photo: for each point of a grid over the wall, the spot
// of the photo that belongs there.
//   corners        the wall's four corners on the photo
//   photo          the design's photo: its px_width and px_height are used
//   columns, rows  how many squares the grid has across and down
// Gives a flat list, two numbers for each grid point: how far across the photo (0 at its
// left edge, 1 at its right) and how far UP it (0 at its bottom edge, 1 at its top). Up,
// not down, because that is how three.js counts on a picture. The points go row by row
// from the wall's top left to its bottom right, the order three.js keeps a flat grid in.
export function wallPhotoUVs(corners, photo, columns, rows) {
    const numbers = wallToPhoto(corners);
    const uvs = [];
    for (let row = 0; row <= rows; row += 1) {
        for (let column = 0; column <= columns; column += 1) {
            const [x, y] = photoSpot(numbers, column / columns, row / rows);
            uvs.push(x / photo.px_width, 1 - y / photo.px_height);
        }
    }
    return uvs;
}