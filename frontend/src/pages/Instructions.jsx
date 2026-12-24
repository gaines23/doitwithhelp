import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Button, Spinner, Text, TextLink } from '../ui/ui';
import { SPACES } from '../spaces';
import { assemblyPlan } from '../engine';
import NotFound from './NotFound';
import { requiredToMeasure } from './Editor/tapeGroups';
import InstructionsSheet from './InstructionsSheet';
import { buildSteps } from './buildSteps';
import { stepText } from './stepText';
import { useDesign } from './useDesign';
import { today } from './today';
import StepScene from '../scene/StepScene';

// The number of the current step, from the text after ?step= in the address. Text that is
// not the number of one of the `count` steps is step 1, and so is an address with no ?step=.
function currentStep(text, count) {
    const n = /^\d+$/.test(text ?? "") ? Number(text) : 1;
    return n >= 1 && n <= count ? n : 1;
}

// The build instructions for one design, on a page of its own: every board and rod in the
// order to put it up, in words.
export default function Instructions() {
    const { id } = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const { design, notFound, error } = useDesign(id);
    // The clock is read once, when the page opens. The sheet is given its date and never
    // reads the clock itself.
    const [generatedOn] = useState(today);

    // The assembly plan, worked out from the design once it has loaded. The engine call is
    // async. `current` drops an answer that arrives after another design has loaded.
    const [plan, setPlan] = useState(null);
    useEffect(() => {
        if (!design) return;
        let current = true;
        assemblyPlan(design, { required: requiredToMeasure(design.space) }).then((result) => {
            if (current) setPlan(result);
        });
        return () => { current = false };
    }, [design]);

    // Inside Layout's <main>, so NotFound renders as a div: a page has one main landmark.
    if (notFound) return <NotFound as="div" />;
    if (error) return <p>{error}</p>;
    if (!design || !plan) return <Spinner />;

    // Everything the sheet shows, as one plain object. A plan that is not ready has no steps,
    // so the width is read only for a design that has one.
    const rows = buildSteps(plan);
    const sheet = {
        design_name: design.name,
        design_kind: SPACES[design.space]?.label ?? "",
        revision: design.version,
        generated_on: generatedOn,
        all_measured: !plan.blockers.some((blocker) => blocker.reason === "measure"),
        not_ready: plan.blockers.map((blocker) => blocker.message),
        // Nothing above the steps for a design with no parts: it has no sections to speak of.
        above: plan.ready && design.parts.length > 0 ? rows.above : [],
        steps: rows.steps.map((step) => ({ n: step.n, id: step.id, phase: step.phase, ...stepText(step, design.zone.width.value), notes: step.notes })),
        stuck: rows.stuck,
    };

    // The step the reader is at, and the way to another one: a new address.
    const count = sheet.steps.length;
    const at = currentStep(searchParams.get("step"), count);
    const goTo = (n) => setSearchParams({ step: String(n) });
    
    // A click on a board in the 3D view goes to the step that puts it up. A click on the
    // board of the current step changes nothing, so the browser's Back button gets nothing
    // more to undo.
    const pick = (n) => {
        if (n !== at) goTo(n);
    };

    return (
        <div className="mx-auto flex h-[calc(100dvh-5.5rem)] w-full max-w-204 flex-col md:h-[calc(100dvh-2rem)] print:block print:h-auto">
            <div className="my-3 shrink-0">
                <TextLink component={Link} to={`/designs/${id}`}>Back to the design</TextLink>
            </div>
                        {/* The build as far as the current step, in 3D. Not for paper. */}
            {count > 0 && (
                <section aria-label="3D view" className="h-[38dvh] shrink-0 print:hidden">
                    <StepScene zone={design.zone} finish={design.finish} steps={rows.steps} at={at} onStep={pick} />
                </section>
            )}
            
            {/* The words scroll here, on their own, under the 3D view. */}
            <div className="min-h-0 flex-1 overflow-y-auto print:overflow-visible">
                <InstructionsSheet sheet={sheet} current={at} />
                {/* Outside the sheet, which is the paper. It stays at the bottom of what
                    scrolls, so it is in reach at every step. */}
                {count > 0 && (
                    <div role="group" aria-label="Steps" className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-line-strong bg-surface px-5 py-3 sm:px-14 print:hidden">
                        <Button variant="secondary" disabled={at === 1} onClick={() => goTo(at - 1)}>Back</Button>
                        <Text>Step {at} of {count}</Text>
                        <Button disabled={at === count} onClick={() => goTo(at + 1)}>Next</Button>
                    </div>
                )}
            </div>

        </div>
    );
}