import Board from './Board';
import Rod from './Rod';
import Ghost from './Ghost';
import ShowThrough from './ShowThrough';
import SlideIn from './SlideIn';
import FastenerMark from './FastenerMark';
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
// `marks` are the fasteners of this step, as stepMarks gives them. Each is drawn on the
// board it names, and moves with that board: out with it when the boards are pulled
// apart, and in with it when it slides.
// `joined` are the ids of the boards the board of this step is joined to, as stepJoined
// gives them. Each of those that is up is drawn in `joinedMaterial`, so what the piece goes
// into is told apart from the rest of the build. A rod is never one of them.
// A click on a board calls onPick with the number of the step that puts it up. onHover is
// told true while the pointer moves over a board and false when it leaves one, so the view
// can show that a board can be clicked.
export default function StepBoards({ steps, at, material, rodMaterial, highlight, ghost, anchor, run, still, marks = [], joined = [], joinedMaterial, onPick, onHover }) {
    const built = stepBoxes(steps, at);
    const boxes = anchor ? explode(built, anchor) : built;
    return boxes.map((box, i) => {
        if (!ghost && box.state === "later") return null;
        const Shape = box.rod ? Rod : Board;
        // How far the board is drawn from where it is built, and its fasteners moved as far.
        const shift = box.position.map((place, axis) => place - built[i].position[axis]);
        const dots = marks.filter((mark) => mark.board === box.id).map((mark) => (
            <FastenerMark key={mark.id} kind={mark.kind} position={mark.position.map((place, axis) => place + shift[axis])} />
        ));

        function handleClick(event) {
            event.stopPropagation();                  // the nearest board only
            if (event.delta > DRAG_PIXELS) return;    // that was a turn of the view, not a click
            onPick?.(box.n);
        }

        return (
            <group key={box.id} onClick={handleClick} onPointerMove={() => onHover?.(true)} onPointerOut={() => onHover?.(false)}>
                {box.state === "later" && <Ghost size={box.size} position={box.position} rod={box.rod} />}
                {box.state === "done" && <Shape size={box.size} position={box.position} material={box.rod ? rodMaterial : joined.includes(box.id) ? joinedMaterial : material} />}
                {box.state !== "current" && dots}
                {box.state === "current" && (
                    <SlideIn run={run} still={still}>
                        <Shape size={box.size} position={box.position} material={highlight} />
                        <ShowThrough size={box.size} position={box.position} />
                        {dots}
                    </SlideIn>
                )}
            </group>
        );
    });
}