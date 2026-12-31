// Gets a chosen photo ready to upload: turned upright, shrunk, and saved as a JPEG.
// A phone photo is 12 megapixels or more, and the server keeps at most PHOTO_MAX_SIDE on
// the longest side (the same number as PHOTO_MAX_SIDE in backend/designs/photo.py), so
// sending the whole file would only make the upload slow. The server checks and saves
// the picture again whatever arrives; this is for speed, not for safety.
export const PHOTO_MAX_SIDE = 2048;

// The size to draw a width x height picture at, so its longest side is at most max.
// Keeps the shape, and never makes a small picture bigger.
export function fitWithin(width, height, max = PHOTO_MAX_SIDE) {
    const scale = Math.min(1, max / Math.max(width, height));
    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
    };
}

// file: the File from an <input type="file">. Gives a JPEG Blob. Fails when the browser
// can't open the file as a picture.
export async function shrinkPhoto(file) {
    // "from-image" turns a sideways phone photo upright, using the note the phone saved in it.
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    try {
        const { width, height } = fitWithin(bitmap.width, bitmap.height);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
        return await new Promise((resolve, reject) => {
            canvas.toBlob(
                (blob) => (blob ? resolve(blob) : reject(new Error("The browser could not save the photo."))),
                "image/jpeg",
                0.85,
            );
        });
    } finally {
        bitmap.close();
    }
}