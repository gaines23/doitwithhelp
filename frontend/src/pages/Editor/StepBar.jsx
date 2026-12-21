import { Button, Stack, Text } from '../../ui/ui';
import StepPills from '../../StepPills.jsx';
import { NEXT_STEP, nextStep } from '../../steps.jsx';

// The steps a design can be moved to from here. Instructions is not built yet.
const OPEN_STEPS = ["design", "tools"];

// Where the design is in the steps, one line under it (what is still to do before the
// next step, or what the next step is), and the buttons that move between steps.
// onStep gets the step to store.
export default function StepBar({ step, blocked, onStep }) {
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
                {next && (
                    <Button disabled={Boolean(blocked) || !OPEN_STEPS.includes(next)} onClick={() => onStep(next)}>
                        Continue to {NEXT_STEP[next].name}
                    </Button>
                )}
            </Stack>
        </section>
    );
}