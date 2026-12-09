import { Text } from './ui/ui'
import { NEXT_STEP, STEP_ORDER } from './steps.jsx'

// Where a design is in the steps: a row of pills and "Step 2 of 3 · Tools & Materials".
export default function StepPills({ step }) {
    const current = STEP_ORDER.indexOf(step);   // 0-based; -1 if step is unknown
    const total = STEP_ORDER.length;

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <div className="flex gap-1" aria-hidden="true">
                {STEP_ORDER.map((s, i) => (
                    <span
                        key={s}
                        className={`h-1.5 w-8 rounded-full ${i <= current ? "bg-accent" : "bg-line"}`}
                    />
                ))}
            </div>
            <Text small muted>
                Step {current + 1} of {total}
                {NEXT_STEP[step]?.name && ` · ${NEXT_STEP[step].name}`}
            </Text>
        </div>
    );
}
