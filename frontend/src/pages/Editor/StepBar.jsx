import { Link } from 'react-router';
import { Button, Stack, Text } from '../../ui/ui';
import StepPills from '../../StepPills.jsx';
import { NEXT_STEP, nextStep } from '../../steps.jsx';

// The steps a design can be moved to from here by storing the step. Instructions is not
// one: it is a page of its own, and its button is a link to that page.
const OPEN_STEPS = ["design", "tools"];

// Where the design is in the steps, one line under it (what is still to do before the
// next step, or what the next step is), and the buttons that move between steps.
// onStep gets the step to store. instructionsTo is the address of the design's
// instructions, which the last button opens. That button stores nothing.
export default function StepBar({ step, blocked, onStep, instructionsTo }) {
    const next = nextStep(step);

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
                    <Button component={Link} to={instructionsTo}>
                        Continue to {NEXT_STEP[next].name}
                    </Button>
                ) : (
                    <Button disabled={Boolean(blocked) || !OPEN_STEPS.includes(next)} onClick={() => onStep(next)}>
                        Continue to {NEXT_STEP[next].name}
                    </Button>
                ))}
            </Stack>
        </section>
    );
}