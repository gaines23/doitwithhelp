import { Button, Callout, H2, Stack, Text } from '../ui/ui'
import { ZONE_DIMENSIONS, toInches } from '../engine'
import { KIND_LABELS } from './Editor/obstacleNames'

const DIM_LABELS = { width: "Width", height: "Height", depth: "Depth" };

// What was read from the photo, for the person to take or leave. Nothing is stored until
// they press "Use these sizes".
//   guesses      the sizes that would be stored, in 1/32": { width: 2304, ... }. Only the
//                sizes the person did not type themselves.
//   obstacles    the kinds of thing seen on the walls: ["outlet", "window"]
//   description  a one-line description to store with the sizes, or ""
//   photoUrl     where the stored photo is served from
//   busy         true while the sizes are being saved
//   error        a message to show when saving failed, or ""
export default function PhotoReadingReview({ guesses, obstacles, description, photoUrl, busy, error, onUse, onSkip }) {
    const seen = obstacles.map((kind) => KIND_LABELS[kind]).filter(Boolean);

    return (
        <div className="px-2 py-8">
            <div className="flex flex-col max-w-2xl w-full mx-auto gap-5">
                <Stack className="flex flex-col gap-2">
                    <H2>Here's what we read from your photo</H2>
                    <Text muted>These are rough guesses to start from. You'll measure with a tape before anything is cut.</Text>
                </Stack>

                <img src={photoUrl} alt="The photo you chose" className="max-h-64 w-auto mx-auto rounded-md" />

                <section aria-label="Read from your photo" className="bg-page rounded-md p-4 border border-solid border-line">
                    <ul className="list-disc pl-5">
                        {ZONE_DIMENSIONS.filter((dim) => dim in guesses).map((dim) => (
                            <li key={dim}><Text>{DIM_LABELS[dim]}: about {toInches(guesses[dim])} in</Text></li>
                        ))}
                    </ul>
                    {description && <Text small muted className="mt-3">Description: {description}</Text>}
                    {seen.length > 0 && (
                        <Text small muted className="mt-3">
                            Also seen: {seen.join(", ")}. Nothing is stored for these. Add them when you measure the space.
                        </Text>
                    )}
                </section>

                {error && (
                    <Callout tone="danger" role="alert">
                        <Text small className="text-danger">{error}</Text>
                    </Callout>
                )}

                <div className="flex gap-2">
                    <Button onClick={onUse} disabled={busy}>Use these sizes</Button>
                    <Button variant="text" onClick={onSkip} disabled={busy}>Skip</Button>
                </div>
            </div>
        </div>
    );
}