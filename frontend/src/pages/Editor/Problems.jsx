import { Callout, Stack, Text } from '../../ui/ui';

// What the buildability check found. An error stops the build; a warning doesn't.
export default function Problems({ problems }) {
    if (problems.length === 0) return null;
    return (
        <section aria-label="Problems" className="max-w-sm mx-auto px-6 pt-6">
            <Stack gap="sm">
                {problems.map((problem, i) => (
                    <Callout
                        key={`${problem.check}:${problem.parts.join()}:${i}`}
                        tone={problem.severity === "error" ? "danger" : "accent"}
                        className="p-3"
                    >
                        <Text small>{problem.message}</Text>
                    </Callout>
                ))}
            </Stack>
        </section>
    );
}
