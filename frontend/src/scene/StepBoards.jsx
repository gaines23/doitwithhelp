import { Fragment } from 'react';
import Board from './Board';
import Rod from './Rod';
import ShowThrough from './ShowThrough';
import { stepBoxes } from './stepBoxes';

// The build as far as step `at`, for the 3D view of the instructions. `steps` are the rows
// of buildSteps. A board that is already up is drawn in `material`, or in `rodMaterial` if
// it is a rod. The one this step puts up is drawn in `highlight` and shows through what is
// in front of it. A board that is still to come is not drawn.
export default function StepBoards({ steps, at, material, rodMaterial, highlight }) {
    return stepBoxes(steps, at).filter((box) => box.state !== "later").map((box) => {
        const current = box.state === "current";
        const Shape = box.rod ? Rod : Board;
        return (
            <Fragment key={box.id}>
                <Shape size={box.size} position={box.position} material={current ? highlight : box.rod ? rodMaterial : material} />
                {current && <ShowThrough size={box.size} position={box.position} />}
            </Fragment>
        );
    });
}