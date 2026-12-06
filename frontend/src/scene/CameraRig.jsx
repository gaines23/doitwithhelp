import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { MathUtils, Spherical } from 'three';

const AZ_LIMIT = 0.62;     // how far the view turns to each side, in radians (about 35 degrees)
const EL_MIN = -0.04;      // lowest tilt: just below level
const EL_MAX = 0.36;       // highest tilt: about 20 degrees above level
const ZOOM_IN = 0.55;      // closest and farthest zoom, as a share of the fitted distance
const ZOOM_OUT = 1.25;
const IDLE_WAIT = 3500;    // milliseconds after the last touch before the idle motion resumes
const EASE = 5;            // how quickly the view glides back into the idle motion

const LEVEL = Math.PI / 2;           // OrbitControls measures tilt down from straight up
const spherical = new Spherical();   // scratch object, reused every frame

export default function CameraRig({ W, H, D, sway, held }) {
    const controls = useRef();
    const busy = useRef(false);              // true while a drag or pinch is going on
    const lastTouch = useRef(-Infinity);     // when the user last let go
    const camera = useThree((state) => state.camera);
    const size = useThree((state) => state.size);

    // The distance at which the whole closet fits, whichever of width or height is tighter.
    // TODO(verify): the prototype used a fixed half-height of 56, tuned for H = 96.
    const tan = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const aspect = size.width / size.height;
    const fit = Math.max((W / 2 + 14) / (tan * aspect), (H / 2 + 8) / tan);

    // When the fit changes (new size, or the window was resized), move to that distance.
    useEffect(() => {
        const c = controls.current;
        camera.position.sub(c.target).setLength(fit).add(c.target);
        c.update();
    }, [camera, fit]);

    // Idle motion: drift slowly from side to side until the user touches the view.
    useFrame((state, delta) => {
        const now = performance.now();
        if (!sway || busy.current || now - lastTouch.current < IDLE_WAIT) return;

        const c = controls.current;
        const azimuth = 0.3 * Math.sin(now * 0.00028);
        const elevation = 0.1 + 0.04 * Math.sin(now * 0.00019);
        spherical.set(
            c.getDistance(),
            MathUtils.damp(c.getPolarAngle(), LEVEL - elevation, EASE, delta),
            MathUtils.damp(c.getAzimuthalAngle(), azimuth, EASE, delta),
        );
        state.camera.position.setFromSpherical(spherical).add(c.target);
        c.update();
    });

    // A drag on a part's handle counts as touching the view: the idle motion waits, then resumes.
    useEffect(() => {
        if (held) { busy.current = true; return; }
        if (busy.current) { busy.current = false; lastTouch.current = performance.now(); }
    }, [held]);

    return (
        <OrbitControls
            ref={controls}
            // TODO(verify): the prototype used a fixed (0, 50, -8), tuned for a 96 x 24 closet.
            target={[0, H / 2 + 2, -D / 3]}
            enablePan={false}
            minAzimuthAngle={-AZ_LIMIT}
            maxAzimuthAngle={AZ_LIMIT}
            minPolarAngle={LEVEL - EL_MAX}
            maxPolarAngle={LEVEL - EL_MIN}
            minDistance={fit * ZOOM_IN}
            maxDistance={fit * ZOOM_OUT}
            onStart={() => { busy.current = true; }}
            onEnd={() => { busy.current = false; lastTouch.current = performance.now(); }}
        />
    );
}