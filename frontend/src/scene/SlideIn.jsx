import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { slideOffset, slideProgress } from './slide';

// Carries what is in it into place from the front: a board that slides in. It slides once
// when it is first drawn, and once more each time `run` changes. With `still` it stays in
// place and nothing moves, for a reader whose device asks for less motion.
export default function SlideIn({ run, still, children }) {
    const group = useRef();
    // The time on the view's clock when this slide began, or null until its first frame.
    const began = useRef(null);

    // A new run starts again from the front.
    useEffect(() => {
        began.current = null;
    }, [run]);

    // Before each frame is drawn, the group is put where the slide has got to.
    useFrame(({ clock }) => {
        if (still) {
            group.current.position.z = 0;
            return;
        }
        if (began.current === null) began.current = clock.elapsedTime;
        group.current.position.z = slideOffset(slideProgress(clock.elapsedTime - began.current));
    });

    return <group ref={group}>{children}</group>;
}