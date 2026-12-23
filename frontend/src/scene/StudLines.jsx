import { STUD_W, studMarks } from './studMarks';

const OFF_WALL = 0.04;   // in front of the wall's surface, in inches, so the two do not flicker

// The studs marked on the back wall, each a stripe from the floor to the ceiling. A stud
// that was found is drawn strong. One guessed from the spacing is drawn faint.
// zone is as stored, in 1/32 inch. H is the height of the space in inches.
// renderOrder 8 draws a stripe over the selected section's tint and under the obstacle
// boxes (9) and the tape guide (10).
export default function StudLines({ zone, H }) {
    return studMarks(zone).map((mark) => (
        <mesh key={mark.id} position={[mark.x, H / 2, OFF_WALL]} renderOrder={8}>
            <planeGeometry args={[STUD_W, H]} />
            <meshBasicMaterial color="#4f7cac" transparent opacity={mark.found ? 0.85 : 0.3} depthWrite={false} toneMapped={false} />
        </mesh>
    ));
}