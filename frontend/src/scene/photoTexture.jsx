// What three.js needs to draw the design's photo on the back wall: the picture, and a flat
// shape that knows which spot of the picture goes where.
//
// A texture is a picture three.js can paint a shape with. A shape is made of points, and
// each point carries two numbers, called its UV, that say which spot of the picture is
// painted there. three.js fills in between the points. For a photo taken at an angle that
// filling-in is only right over a short distance, so the wall is cut into a grid of small
// squares and every grid point gets its own exact UV (from wallPhoto.jsx).
import { useEffect, useMemo, useState } from 'react';
import { Float32BufferAttribute, PlaneGeometry, SRGBColorSpace, TextureLoader } from 'three';
import { wallPhotoUVs } from './wallPhoto';

// How many squares the wall's grid has each way. Enough that the filling-in between points
// is off by less than about a pixel of the photo. Too few bends the picture.
export const GRID = 24;

// A flat wall, W by H inches, that wears the part of the photo inside the corners.
//   corners  the back wall's four corners on the photo
//   photo    the design's photo: its px_width and px_height are used
// Whoever makes one must call dispose() on it when done: three.js keeps it on the
// graphics card until then. useWallPhotoGeometry below does that.
export function wallPhotoGeometry(W, H, corners, photo) {
    const geometry = new PlaneGeometry(W, H, GRID, GRID);
    geometry.setAttribute("uv", new Float32BufferAttribute(wallPhotoUVs(corners, photo, GRID, GRID), 2));
    return geometry;
}

// The same shape for a component in the scene: kept while nothing about it changes, and
// taken off the graphics card when it is replaced or the component goes away.
export function useWallPhotoGeometry(W, H, corners, photo) {
    const geometry = useMemo(() => wallPhotoGeometry(W, H, corners, photo), [W, H, corners, photo]);
    useEffect(() => () => geometry.dispose(), [geometry]);
    return geometry;
}

// The picture at this address as a texture. null until it has loaded, and null for good if
// it can't be loaded. A texture is taken off the graphics card when the address changes or
// the component using this goes away.
export function usePhotoTexture(url) {
    // The texture, with the address it was loaded from: { url, texture }.
    const [loaded, setLoaded] = useState(null);

    useEffect(() => {
        let wanted = true;
        let texture = null;
        new TextureLoader().load(url, (ready) => {
            // The address changed, or the scene closed, while this was loading.
            if (!wanted) {
                ready.dispose();
                return;
            }
            // A photo's colours are stored the way screens show them. Without this three.js
            // takes them for plain light values, and the photo comes out washed out.
            ready.colorSpace = SRGBColorSpace;
            // Keeps the photo sharp when the wall is seen from the side. three.js lowers it to
            // what the device supports.
            ready.anisotropy = 16;
            texture = ready;
            setLoaded({ url, texture: ready });
        });
        return () => {
            wanted = false;
            texture?.dispose();
        };
    }, [url]);

    return loaded?.url === url ? loaded.texture : null;
}