// How big the ball of each kind of fastener is drawn, in inches across its middle. The
// sizes tell the kinds apart, so the colour does not have to: a rod socket is the biggest.
const RADIUS = { pocket: 0.4, wall: 0.55, socket: 0.8 };

// One fastener of the current step, drawn as a small dark ball where it goes. `position`
// is as Board takes one, and `kind` is the mark's: "pocket", "wall" or "socket". It is
// drawn over whatever is in front of it, as ShowThrough is, so a screw under a shelf or
// behind a board can still be found. renderOrder 12 draws it after ShowThrough (11). It is
// marked transparent for that alone: the renderer draws everything that is not before
// everything that is, whatever their order, and ShowThrough is.
export default function FastenerMark({ position, kind }) {
    return (
        <mesh position={position} renderOrder={12}>
            <sphereGeometry args={[RADIUS[kind], 16, 12]} />
            <meshBasicMaterial color="#1b1b19" transparent depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
    );
}