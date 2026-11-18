import { Text } from './ui/ui'

export const NEXT_STEP = {
    design: "Next: check that your design can be built and adjust measurements for exact layout.",
    check: "Next: tell us which tools you have.",
    tools: "Next: get your cut list and shopping list.",
    materials: "Next: follow the step-by-step 3D build.",
    instructions: "",
};

export const STEP_ORDER = Object.keys(NEXT_STEP);

export function nextStep(step) {
    const i = STEP_ORDER.indexOf(step);
    return i === -1 ? null : STEP_ORDER[i + 1] ?? null;  // null on the last step or an unknown value
}

export function StepPills({ step }) {
    const current = STEP_ORDER.indexOf(step);   // 0-based; -1 if step is unknown
    const total = STEP_ORDER.length;

    return (
        <div className="flex items-center gap-3">
            <div className="flex gap-1" aria-hidden="true">
                {STEP_ORDER.map((s, i) => (
                    <span
                        key={s}
                        className={`h-1.5 w-8 rounded-full ${i <= current ? "bg-accent" : "bg-line"}`}
                    />
                ))}
            </div>
            <Text small muted>Step {current + 1} of {total}</Text>
        </div>
    );
}