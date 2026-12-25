import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Button, Spinner, Text, TextLink } from '../ui/ui';
import { SPACES } from '../spaces';
import { assemblyPlan, joinery } from '../engine';
import NotFound from './NotFound';
import { requiredToMeasure } from './Editor/tapeGroups';
import InstructionsSheet from './InstructionsSheet';
import { buildSteps } from './buildSteps';
import { stepText, studInfo } from './stepText';
import { useDesign } from './useDesign';
import { today } from './today';
import StepScene from '../scene/StepScene';
import { joinSteps } from './joinSteps';
import { joinInfo, joinText } from './joinText';
import { stepMarks } from '../scene/stepMarks';
import { stepDetail } from './stepDetail';
import { loadTicks, saveTicks, taskLines, tickKey, watchTicks } from './ticks';
import { stepJoined } from '../scene/stepJoined';
import { pieceViews } from './pieceViews';

const JIG = "These steps join the boards with pocket-hole screws. You need a pocket-hole jig for them, and your tool answers do not list one.";

// Where the choice to show the piece drawings is remembered in this browser, for every design.
const DRAWINGS_KEY = "diwh-instructions-drawings";

// Whether the piece drawings are shown when the page opens: only when the reader chose so
// before. They are an extra, so they start hidden.
function initialDrawings() {
    try {
        return localStorage.getItem(DRAWINGS_KEY) === "on";
    } catch {
        // Storage can be blocked, as in a private window. They start hidden.
        return false;
    }
}

function rememberDrawings(on) {
    try {
        localStorage.setItem(DRAWINGS_KEY, on ? "on" : "off");
    } catch {
        // Not remembered this time. The button still works.
    }
}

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
            if (current) setPlan(joinery(result));
        });
        return () => { current = false };
    }, [design]);

    // The boxes the builder has ticked, by their keys: see ticks.jsx. They are remembered in
    // this browser for each design, so a build can be left and come back to. When the
    // address changes to another design, the ticks of that design are read in.
    const [kept, setKept] = useState(() => ({ id, keys: loadTicks(id) }));
    if (kept.id !== id) setKept({ id, keys: loadTicks(id) });
    // A tick made in another tab or window of this browser shows here too.
    useEffect(() => watchTicks(id, () => setKept({ id, keys: loadTicks(id) })), [id]);

    // Whether the flat drawings of the pieces are shown with the steps: an extra the reader
    // turns on, and the page remembers.
    const [drawings, setDrawings] = useState(initialDrawings);
    const showDrawings = (on) => {
        setDrawings(on);
        rememberDrawings(on);
    };

    // Inside Layout's <main>, so NotFound renders as a div: a page has one main landmark.
    if (notFound) return <NotFound as="div" />;
    if (error) return <p>{error}</p>;
    if (!design || !plan) return <Spinner />;

    // Everything the sheet shows, as one plain object. A plan that is not ready has no steps,
    // so the width is read only for a design that has one.
    const rows = buildSteps(plan);
    // How the board of each step is joined, in the order of the steps.
    const joins = joinSteps(plan);
    // The flat drawings of each step: the face of a board that is drilled, or that a socket goes on.
    const views = pieceViews(plan);
    // The line about the jig, for a design whose joints need one and whose tool answers have none.
    const owned = Array.isArray(design.tool_profile?.tools) ? design.tool_profile.tools : [];
    const jig = plan.tools.includes("pocket_hole_jig") && !owned.includes("pocket_hole_jig") ? [JIG] : [];
    const sheet = {
        design_name: design.name,
        design_kind: SPACES[design.space]?.label ?? "",
        revision: design.version,
        generated_on: generatedOn,
        all_measured: !plan.blockers.some((blocker) => blocker.reason === "measure"),
        not_ready: plan.blockers.map((blocker) => blocker.message),
        // Nothing above the steps for a design with no parts: it has no sections to speak of.
        above: plan.ready && design.parts.length > 0 ? [...jig, ...rows.above] : [],
        steps: rows.steps.map((step, i) => ({
            n: step.n,
            id: step.id,
            phase: step.phase,
            ...stepText(step, design.zone.width.value),
            ...joinText(joins[i], step.label),
            // More about the step, and the lines of it that get no box to tick.
            about: stepDetail(step, joins[i]),
            info: [...studInfo(step), ...joinInfo(joins[i], step.label)],
            // Where the board is, as text. With its id it tells this board, here, from every
            // other: see tickKey.
            place: [step.box.x0, step.box.x1, step.box.y0, step.box.y1, step.box.z0, step.box.z1].join(","),
            views: views[i],
            notes: step.notes,
        })),
        stuck: rows.stuck,
    };

    // While another design loads, the steps on the page are still the last design's: they
    // show no tick and take none, so no tick is kept with a design it was not made on.
    const own = kept.id === id && design.id === Number(id);
    // Only a tick whose box is on the sheet counts. One kept for a line that has changed
    // since, or for a board that is gone or moved, is dropped at the next tick.
    const boxes = new Set(sheet.steps.flatMap((step) => taskLines(step).map((line) => tickKey(step, line))));
    const ticks = own ? kept.keys.filter((key) => boxes.has(key)) : [];
    const keepTicks = (keys) => {
        if (!own) return;
        setKept({ id, keys });
        saveTicks(id, keys);
    };
    const tick = (key, on) => keepTicks(on ? [...ticks.filter((each) => each !== key), key] : ticks.filter((each) => each !== key));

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
                    <StepScene zone={design.zone} finish={design.finish} steps={rows.steps} at={at} marks={stepMarks(plan, at)} joined={stepJoined(plan, at)} onStep={pick} />
                </section>
            )}
            
            {/* The words scroll here, on their own, under the 3D view. */}
            <div className="min-h-0 flex-1 overflow-y-auto print:overflow-visible">
                <InstructionsSheet sheet={sheet} current={at} ticks={ticks} onTick={tick} onClearTicks={() => keepTicks([])} drawings={drawings} onDrawings={showDrawings} />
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