import { Stack, Text } from '../../ui/ui';
import { canBuild } from '../../engine';

// Full class names, so Tailwind's scanner finds them.
const TONE = { error: "bg-danger-soft", warning: "bg-accent-soft" };

// What the buildability check found. An error stops the build; a warning doesn't.
// A row selects the first part it is about. onSelect gets that part's id.
export default function Problems({ problems, onSelect }) {
    if (problems.length === 0) return null;

    const errors = problems.filter((problem) => problem.severity === "error").length;
    const heading = canBuild(problems)
        ? "Ready for Tools & Materials. Worth a look first:"
        : `${errors} ${errors === 1 ? "problem" : "problems"} to fix before Tools & Materials`;


    return (
        <section aria-label="Problems" className="max-w-sm mx-auto px-6 pt-6">
            <Stack gap="sm">
                <Text small role="status" className="font-medium">{heading}</Text>
                {problems.map((problem, i) => {
                    const key = `${problem.check}:${problem.parts.join()}:${i}`;
                    const className = `block w-full rounded-md p-3 text-left ${TONE[problem.severity]}`;
                    const text = <Text small as="span">{problem.message}</Text>;
                    if (problem.parts.length === 0) return <div key={key} className={className}>{text}</div>;
                    return (
                        <button
                            key={key}
                            type="button"
                            className={`${className} cursor-pointer`}
                            onClick={() => onSelect(problem.parts[0])}
                        >
                            {text}
                        </button>
                    );
                })}
            </Stack>
        </section>
    );
}
