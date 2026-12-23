import { Fragment, useEffect, useState } from 'react';
import { wallMount } from '../engine';
import Board from './Board';
import { railBoxes } from './railBoxes';
import ShowThrough from './ShowThrough';

// The rails that fix the unit to the back wall, each drawn as a board under the top shelf
// of its section. The engine works them out from the design and they are not stored, so
// they are asked for again whenever the space or the parts change. zone and parts are as
// stored, in 1/32 inch. The selected rail, one clicked in the cut list, is drawn in
// `highlight` and shows through what is in front of it: the door header hides most of a
// rail. A rail with something in its way is drawn in `caution`, as a part with a warning is.
// A rail is not clicked in the 3D view: a click there goes to what is behind it.
export default function Rails({ zone, parts, material, highlight, caution, selectedId }) {
    const [rails, setRails] = useState([]);

    // wallMount is async. `current` drops an answer that arrives after the design changed again.
    useEffect(() => {
        let current = true;
        wallMount({ zone, parts }).then((mount) => {
            if (current) setRails(mount.rails);
        });
        return () => { current = false };
    }, [zone, parts]);

    return railBoxes(rails).map((box) => {
        const selected = box.id === selectedId;
        return (
            <Fragment key={box.id}>
                <Board size={box.size} position={box.position} material={selected ? highlight : box.blocked ? caution : material} />
                {selected && <ShowThrough size={box.size} position={box.position} />}
            </Fragment>
        );
    });
}