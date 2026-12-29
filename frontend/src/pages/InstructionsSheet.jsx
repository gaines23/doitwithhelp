import { useEffect, useRef } from 'react';
import { Button, Checkbox, H1, H2, H3, Text } from '../ui/ui';
import SheetHeader from './SheetHeader';
import PieceDrawing from './PieceDrawing';
import { taskLines, tickKey } from './ticks';

// The heading over each part of the build, by the phase of its steps. The words are the
// names the steps give the boards.
const PHASE_HEADING = {
    frame: "Panels and rails",
    shelves: "Shelves, toe kicks and dividers",
    rods: "Rods",
};

// The steps in runs: steps that follow one another in one phase are one run. A phase that
// comes back later starts a new run, so every step keeps its place.
function phaseRuns(steps) {
    const runs = [];
    for (const step of steps) {
        const last = runs[runs.length - 1];
        if (last && last[0].phase === step.phase) last.push(step);
        else runs.push([step]);
    }
    return runs;
}

// The build steps as a sheet of paper. Everything on it comes from `sheet`, a plain object
// the page builds. The sheet works out only which heading the steps come under, so
// anything else that shows the steps can be given the same object:
//   { design_name, design_kind, revision, generated_on, all_measured,
//     not_ready, above, steps, stuck }
//     the first five   the header's: see SheetHeader
//     not_ready  why there are no steps yet, as messages. With one or more, nothing else shows.
//     above      the messages of what the steps do not cover that are about no one board
//     steps      one for each step, in the order to build in:
//                { n, id, phase, title, size, caption, meets, checks, studs, notes }
//                n, id, phase and notes are the row's, from buildSteps. The rest are its
//                words, from stepText. meets, checks, studs and notes are lists of sentences.
//                A step may have three more lists of sentences, from joinText: `before`,
//                what is done to the board before it goes up, `how`, how it goes into
//                its place, shown directly after where it goes, and `fix`, what fixes it
//                once it is in its place. A step with none of them is shown without them.
//                It may also have `about`, rows of { name, text } from stepDetail that
//                say more about the step under its heading, and `info`, the lines among
//                the others that are nothing to do on their own: see taskLines. And
//                `place`, where its board is, as text, for the keys of its boxes.
//     stuck      the labels of the boards with no step. The engine expects none.
// `current` is the number of the step the reader is at, when the page keeps one. That step
// is marked. With none, no step is marked and nothing on the sheet can take the focus.
// With `onStep`, the current step ends with a button that goes on to the step after it:
// it calls onStep with the number of that step. The last step has none.
// With `onTick`, every line of a step that is a thing to do has a box to tick. `ticks` is
// the list of the keys that are ticked (see tickKey), and a box that is ticked or unticked
// calls onTick with its key and true or false. A step with every box ticked is marked
// done, and the sheet says how many steps are. onClearTicks, when given, unticks them all:
// the sheet offers it while a box is ticked, and then moves the focus to the count.
// With no onTick the sheet has no box, and its lines are a plain list.
// A step may have `views`, the flat drawings of pieceViews. They are drawn under what is
// said about the step while `drawings` is on, and not otherwise. With onDrawings, and a
// step that has a drawing, a button shows them and hides them: it calls onDrawings with
// true or false.
export default function InstructionsSheet({ sheet, current, onStep, ticks = [], onTick, onClearTicks, drawings = false, onDrawings }) {
    // When another step becomes the current one, its heading takes the focus, so a screen
    // reader reads it, and it goes to the top of the screen. A sheet opens at its top, where
    // its first step is: one that opens with a later step current goes to that step.
    const heading = useRef(null);
    // The count of the steps that are done, which takes the focus when every box is unticked.
    const count = useRef(null);
    const shown = useRef(sheet.steps[0]?.n);
    useEffect(() => {
        if (shown.current === current) return;
        shown.current = current;
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView?.({ block: "start" });
    }, [current]);

    // A design that can't have steps yet: say why, and show nothing else.
    if (sheet.not_ready.length > 0) {
        return (
            <article className="bg-surface p-5">
                <H1>Instructions</H1>
                <Text>The instructions for {sheet.design_name} are not ready yet.</Text>
                <ul className="list-disc pl-5">
                    {sheet.not_ready.map((message) => <Text as="li" key={message}>{message}</Text>)}
                </ul>
            </article>
        );
    }

    // A step is done when every one of its boxes is ticked.
    const ticked = new Set(ticks);
    const isTicked = (step, line) => ticked.has(tickKey(step, line));
    const isDone = (step) => Boolean(onTick) && taskLines(step).every((line) => isTicked(step, line));
    const doneCount = sheet.steps.filter(isDone).length;
    const anyTicked = sheet.steps.some((step) => taskLines(step).some((line) => isTicked(step, line)));
    // The last step has no step to go on to.
    const lastStep = sheet.steps[sheet.steps.length - 1];
    // The button for the drawings is there only when a step has one.
    const canDraw = Boolean(onDrawings) && sheet.steps.some((step) => (step.views ?? []).length > 0);
    // The button that unticks every box goes when it is pressed, so the focus it had is
    // moved to the count, which then says that no step is done.
    const clearTicks = () => {
        onClearTicks();
        count.current?.focus();
    };

    return (
        <article className="flex flex-col gap-6 bg-surface px-5 pt-7 pb-6 sm:px-14 sm:pt-13 sm:pb-11">
            <SheetHeader title="Instructions" sheet={sheet} />

            {/* What the steps do not cover. Always open, and before step 1. Its heading and
                its border mark it, not a colour. */}
            {sheet.above.length > 0 && (
                <section aria-label="Before you start" className="rounded-sm border-[1.5px] border-ink p-4">
                    <H2 className="pb-1 text-xl font-bold">Before you start</H2>
                    <ul className="list-disc pl-5">
                        {sheet.above.map((message) => <Text as="li" key={message}>{message}</Text>)}
                    </ul>
                </section>
            )}

            {/* A board with no step. The engine expects none. If there is one, say so before step 1. */}
            {sheet.stuck.length > 0 && (
                <Text className="border-l-2 border-ink pl-3">
                    <span className="font-semibold">Not in any step: </span>{sheet.stuck.join(", ")}.
                </Text>
            )}

            {sheet.steps.length === 0 && sheet.stuck.length === 0 && <Text>Nothing to build yet.</Text>}

            {/* How far the build is, by the boxes ticked. On paper too, where it says how far
                the build was when the sheet was printed. */}
            {(onTick || canDraw) && sheet.steps.length > 0 && (
                // min-h-9: as high as a button, so the row keeps its height when a button comes and goes.
                <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
                    {onTick && <Text as="div" role="status" ref={count} tabIndex={-1} className="font-semibold">{doneCount} of {sheet.steps.length} steps done</Text>}
                    {/* The buttons, at the right. Not for paper. */}
                    <div className="ml-auto flex flex-wrap items-center gap-2 print:hidden">
                        {canDraw && (
                            <Button variant="secondary" size="small" onClick={() => onDrawings(!drawings)}>
                                {drawings ? "Hide the piece drawings" : "Show the piece drawings"}
                            </Button>
                        )}
                        {onClearTicks && anyTicked && (
                            <Button variant="text" size="small" className="print:hidden" onClick={clearTicks}>Untick every box</Button>
                        )}
                    </div>
                </div>
            )}

            {phaseRuns(sheet.steps).map((run) => (
                <section key={run[0].id} aria-label={PHASE_HEADING[run[0].phase]}>
                    <H2 className="pb-1 text-xl font-bold">{PHASE_HEADING[run[0].phase]}</H2>
                    {/* `start` gives the list the numbers of the steps. No list number is
                        drawn: the heading of each step shows it. role="list" keeps the list
                        a list for a screen reader when its markers are off. */}
                    <ol role="list" start={run[0].n}>
                        {run.map((step) => {
                            // How the board goes into its place is read directly after
                            // where it goes. The checks come before the wall screws: a rail
                            // is checked for level before it is screwed.
                            const before = step.before ?? [];
                            const lines = [...(step.how ?? []), ...step.meets, ...step.checks, ...step.studs, ...(step.fix ?? [])];
                            const tasks = taskLines(step);
                            const about = step.about ?? [];
                            const isCurrent = step.n === current;
                            return (
                                // break-inside-avoid: a printed page does not split one step.
                                <li key={step.id} aria-current={isCurrent ? "step" : undefined} className="break-inside-avoid border-b border-line-strong py-4">
                                    {/* The word and its border mark a step that is done, not a colour. It is
                                        beside the heading, so the boxes under it stay where they are
                                        when the last one is ticked. */}
                                    <div className="flex flex-wrap items-center gap-x-3">
                                        <H3 ref={isCurrent ? heading : undefined} tabIndex={isCurrent ? -1 : undefined} className="scroll-mt-4 text-lg font-semibold">Step {step.n}: {step.title}</H3>
                                        {isDone(step) && (
                                            <Text small as="div" className="w-max rounded-sm border-[1.5px] border-ink px-2.5 font-semibold">Done</Text>
                                        )}
                                    </div>
                                    {/* The words and their border mark the current step, not a colour. Not for paper. */}
                                    {isCurrent && (
                                        <Text small as="div" className="my-1 w-max rounded-sm border-[1.5px] border-accent px-2.5 py-0.5 font-semibold text-accent print:hidden">Current step</Text>
                                    )}

                                    <Text small className="text-muted">{step.size}</Text>
                                    {/* More about the step: the piece, what it joins, and what to have at hand. */}
                                    {about.length > 0 && (
                                        <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 pt-2">
                                            {about.map((row) => (
                                                <div key={row.name} className="contents">
                                                    <Text small as="dt" className="font-semibold">{row.name}</Text>
                                                    <Text small as="dd">{row.text}</Text>
                                                </div>
                                            ))}
                                        </dl>
                                    )}

                                    {/* The flat drawings of the step, when the reader has them on: the
                                        face that is drilled, or that a socket goes on. */}
                                    {drawings && (step.views ?? []).length > 0 && (
                                        <div className="flex flex-col gap-4 pt-3">
                                            {step.views.map((view) => <PieceDrawing key={view.id} view={view} />)}
                                        </div>
                                    )}

                                    {/* With boxes, every line of the step is in one list, in the
                                        order read. A thing to do has a box. A line that only says
                                        more is set in under the words of the boxes, with a dot. The
                                        gap keeps the click areas of the boxes apart. */}
                                    {onTick && (
                                        <ul className="flex list-none flex-col gap-2 pt-3">
                                            {[...before, step.caption, ...lines].map((line) => (tasks.includes(line) ? (
                                                <li key={line}>
                                                    <Checkbox label={line} checked={isTicked(step, line)} onChange={(on) => onTick(tickKey(step, line), on)} />
                                                </li>
                                            ) : (
                                                <Text as="li" key={line} className="ml-12 list-item list-disc">{line}</Text>
                                            )))}
                                        </ul>
                                    )}
                                    {/* With none: what is done to the board before it goes up is read before where it goes. */}
                                    {!onTick && before.length > 0 && (
                                        <ul className="list-disc pt-2 pl-5">
                                            {before.map((line) => <Text as="li" key={line}>{line}</Text>)}
                                        </ul>
                                    )}
                                    {!onTick && <Text className="pt-2">{step.caption}</Text>}

                                    {!onTick && lines.length > 0 && (
                                        <ul className="list-disc pl-5">
                                            {lines.map((line) => <Text as="li" key={line}>{line}</Text>)}
                                        </ul>
                                    )}
                                    {/* The word "Note" and a line down the side mark a note, not a colour. */}
                                    {step.notes.map((note) => (
                                        <Text key={note} className="mt-2 border-l-2 border-ink pl-3">
                                            <span className="font-semibold">Note: </span>{note}
                                        </Text>
                                    ))}
                                    {/* The way on from the current step, at its end. The heading of a
                                        step takes the focus when it becomes the current one, and the
                                        buttons of the page come after every step, so without this the
                                        Tab key passes the boxes of every later step to reach them.
                                        Not for paper. */}
                                    {isCurrent && onStep && step !== lastStep && (
                                        <Button variant="secondary" size="small" className="mt-3 print:hidden" onClick={() => onStep(current + 1)}>Next step</Button>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                </section>
            ))}

            <footer className="border-t border-ink pt-3">
                <Text className="max-w-118 text-xs leading-[1.45] text-muted">
                    These instructions match revision {sheet.revision} of your design. If you change the design, open them again before you build.
                </Text>
            </footer>
        </article>
    );
}