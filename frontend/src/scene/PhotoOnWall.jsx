import { usePhotoTexture, useWallPhotoGeometry } from './photoTexture';

// In front of the wall's surface, in inches, so the two do not flicker. Behind the stud
// stripes (0.04) and the tint of a selected section (0.05).
const OFF_WALL = 0.02;

// The design's photo laid flat on the back wall of the 3D room: the part of the photo
// inside the four marked corners, stretched to fill the wall.
//   photo  the design's photo, with its corners marked
//   W, H   the back wall's width and height in inches
// Goes inside the room's group, where x runs from the left wall, y up from the floor and z
// out from the back wall. Draws nothing until the picture has loaded.
// meshBasicMaterial shows the photo as it is: the room's lights and shadows don't change it.
export default function PhotoOnWall({ photo, W, H }) {
    const texture = usePhotoTexture(photo.url);
    const geometry = useWallPhotoGeometry(W, H, photo.corners, photo);

    if (!texture) return null;
    return (
        <mesh geometry={geometry} position={[W / 2, H / 2, OFF_WALL]}>
            <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
    );
}