import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Button, Stack, Text } from '../../ui/ui';
import StepPills from '../../StepPills.jsx';
import { NEXT_STEP, nextStep } from '../../steps.jsx';

// The steps a design can be moved to from here by storing the step. Instructions is not
// one: it is a page of its own, and its button is a link to that page.
const OPEN_STEPS = ["design", "tools"];

// For this long after the step changes, a click of the mouse or a tap on the button that
// goes on is not counted, in milliseconds.
const SETTLE_MS = 400;

// Where the design is in the steps, one line under it (what is still to do before the
// next step, or what the next step is), and the buttons that move between steps.
// onStep gets the step to store. instructionsTo is the address of the design's
// instructions, which the last button opens. That button stores nothing.
export default function StepBar({ step, blocked, onStep, instructionsTo }) {
    const next = nextStep(step);
    // When the step last changed, by the clock. Null while the step is still the one the bar
    // was first drawn with: the clock is read when the step changes and at a click, never
    // while the bar is drawn.
    const changedAt = useRef(null);
    const drawn = useRef(step);
    useEffect(() => {
        if (drawn.current === step) return;
        drawn.current = step;
        changedAt.current = Date.now();
    }, [step]);
    // The button that goes on is in one place at every step, so the second click of a
    // double-click lands on the button of the step after. Only the first click of a run of
    // clicks counts: event.detail is 1 for it, and 0 for the keyboard.
    // Not every browser is known to number a quick second tap as 2, so a click of the mouse
    // or a tap just after the step changed is not counted either, whatever its number. A
    // click from the keyboard always counts.
    const once = (event) => {
        if (event.detail === 0) return true;
        if (event.detail >= 2) return false;
        if (changedAt.current === null) return true;
        const since = Date.now() - changedAt.current;
        // Less than nothing: the clock was set back since. That is not a second tap.
        return since < 0 || since >= SETTLE_MS;
    };

    return (
        <section aria-label="Steps" className="max-w-sm mx-auto px-6 pt-6">
            <Stack gap="sm">
                {step !== "design" && (
                    <Button variant="text" size="small" className="self-start -ml-3" onClick={() => onStep("design")}>
                        Back to Design
                    </Button>
                )}
                <StepPills step={step} />
                {/* min-h-10 is room for two lines, so the bar is the same height whatever the line says. */}
                <Text small role="status" className="min-h-10">
                    {blocked || NEXT_STEP[step]?.desc}
                </Text>
                {/* Always drawn while there is a next step, and off until the design is ready,
                    so the button never appears or goes while a field is being left. */}
                {next && (next === "instructions" && !blocked ? (
                    <Button component={Link} to={instructionsTo} onClick={(event) => { if (!once(event)) event.preventDefault() }}>
                        Continue to {NEXT_STEP[next].name}
                    </Button>
                ) : (
                    <Button disabled={Boolean(blocked) || !OPEN_STEPS.includes(next)} onClick={(event) => { if (once(event)) onStep(next) }}>
                        Continue to {NEXT_STEP[next].name}
                    </Button>
                ))}
            </Stack>
        </section>
    );
}