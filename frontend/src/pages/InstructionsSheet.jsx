import { useEffect, useRef } from 'react';
import { H1, H2, H3, Text } from '../ui/ui';
import SheetHeader from './SheetHeader';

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
//     stuck      the labels of the boards with no step. The engine expects none.
// `current` is the number of the step the reader is at, when the page keeps one. That step
// is marked. With none, no step is marked and nothing on the sheet can take the focus.
export default function InstructionsSheet({ sheet, current }) {
    // When another step becomes the current one, its heading takes the focus, so a screen
    // reader reads it, and it goes to the top of the screen. A sheet opens at its top, where
    // its first step is: one that opens with a later step current goes to that step.
    const heading = useRef(null);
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

            {phaseRuns(sheet.steps).map((run) => (
                <section key={run[0].id} aria-label={PHASE_HEADING[run[0].phase]}>
                    <H2 className="pb-1 text-xl font-bold">{PHASE_HEADING[run[0].phase]}</H2>
                    {/* `start` gives the list the numbers of the steps. No list number is
                        drawn: the heading of each step shows it. role="list" keeps the list
                        a list for a screen reader when its markers are off. */}
                    <ol role="list" start={run[0].n}>
                        {run.map((step) => {
                            // The checks come before the wall screws: a rail is checked
                            // for level before it is screwed.
                            const lines = [...step.meets, ...step.checks, ...step.studs];
                            const isCurrent = step.n === current;
                            return (
                                // break-inside-avoid: a printed page does not split one step.
                                                                <li key={step.id} aria-current={isCurrent ? "step" : undefined} className="break-inside-avoid border-b border-line-strong py-4">
                                    {/* scroll-mt: room above a heading that is put at the top of the
                                        screen. Under md that is Layout's 3.5rem top bar and more. */}
                                    <H3 ref={isCurrent ? heading : undefined} tabIndex={isCurrent ? -1 : undefined} className="scroll-mt-18 text-lg font-semibold md:scroll-mt-4">Step {step.n}: {step.title}</H3>
                                    {/* The words and their border mark the current step, not a colour. Not for paper. */}
                                    {isCurrent && (
                                        <Text small as="div" className="my-1 w-max rounded-sm border-[1.5px] border-accent px-2.5 py-0.5 font-semibold text-accent print:hidden">Current step</Text>
                                    )}

                                    <Text small className="text-muted">{step.size}</Text>
                                    <Text className="pt-2">{step.caption}</Text>
                                    {lines.length > 0 && (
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