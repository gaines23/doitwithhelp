import Board from './Board';
import Rod from './Rod';
import Ghost from './Ghost';
import ShowThrough from './ShowThrough';
import SlideIn from './SlideIn';
import { stepBoxes } from './stepBoxes';
import { explode } from './explode';
import { DRAG_PIXELS } from './constants';

// The build as far as step `at`, for the 3D view of the instructions. `steps` are the rows
// of buildSteps. A board that is already up is drawn in `material`, or in `rodMaterial` if
// it is a rod. The one this step puts up is drawn in `highlight` and shows through what is
// in front of it. A board that is still to come is not drawn, unless `ghost` is on: then it
// is drawn faint, so the finished design shows around the build. With `anchor`, a point given
// as a position is, every board is drawn pulled apart from that point: the exploded view.
// The board this step puts up slides into its place from the front when its step comes, and
// again each time `run` changes. With `still` it does not move.
// A click on a board calls onPick with the number of the step that puts it up. onHover is
// told true while the pointer moves over a board and false when it leaves one, so the view
// can show that a board can be clicked.
export default function StepBoards({ steps, at, material, rodMaterial, highlight, ghost, anchor, run, still, onPick, onHover }) {
    const boxes = stepBoxes(steps, at);
    return (anchor ? explode(boxes, anchor) : boxes).filter((box) => ghost || box.state !== "later").map((box) => {
        const Shape = box.rod ? Rod : Board;

        function handleClick(event) {
            event.stopPropagation();                  // the nearest board only
            if (event.delta > DRAG_PIXELS) return;    // that was a turn of the view, not a click
            onPick?.(box.n);
        }

        return (
            <group key={box.id} onClick={handleClick} onPointerMove={() => onHover?.(true)} onPointerOut={() => onHover?.(false)}>
                {box.state === "later" && <Ghost size={box.size} position={box.position} rod={box.rod} />}
                {box.state === "done" && <Shape size={box.size} position={box.position} material={box.rod ? rodMaterial : material} />}
                {box.state === "current" && (
                    <SlideIn run={run} still={still}>
                        <Shape size={box.size} position={box.position} material={highlight} />
                        <ShowThrough size={box.size} position={box.position} />
                    </SlideIn>
                )}
            </group>
        );
    });
}