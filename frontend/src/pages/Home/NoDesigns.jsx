import { useState } from 'react'
import { Button, Callout, Card, H1, H4, SectionLabel, Stack, Text } from '../../ui/ui'
import { useNavigate, useOutletContext } from 'react-router'
import * as api from '../../api.jsx'

const STEPS = [
  { title: "Photo", text: "Upload a photo of the space and mark the area you want to change." },
  { title: "Design", text: "Pick one of the suggested layouts, then move, add, or remove parts." },
  { title: "Measure", text: "Confirm the real size with a tape measure and tell us your tools." },
  { title: "Build", text: "Get your cut list, shopping list and 3D build steps." },
];

function StepCard({ number, title, text }) {
  return (
    <Card className="flex-1 min-w-24">
        <Stack gap="sm">
            <span className="flex h-6 w-6 border border-solid border-line rounded-xl bg-accent/15">
                <Text small muted className="w-max h-max m-auto font-bold">
                    {number}
                </Text>
            </span>
            <H4>{title}</H4>
            <Text small muted>{text}</Text>
        </Stack>
    </Card>
  );
}

export default function NoDesigns() {
    const navigate = useNavigate();
    const [isCreating, setIsCreating] = useState(false);
    const { setDesigns} = useOutletContext();
    const [createError, setCreateError] = useState("");

    async function handleNewDesign() {
        if (isCreating) return;
        setCreateError("");
        setIsCreating(true);
        try {
            const design = await api.createDesign({ name: "Untitled Design" });
            setDesigns((prev) => [design, ...prev]);
            navigate(`/designs/${design.id}`);
        } catch {
            setCreateError("Couldn't create a design. Check your connection and try again.");
        } finally {
            setIsCreating(false);
        }
    }

    return (
        <div className="flex flex-col max-w-4xl w-full mx-auto">
            <div className="flex flex-wrap w-full items-center gap-8 bg-page border-solid border border-line p-10 rounded-lg">
                <Stack className="flex-2 min-w-0 gap-5 flex-col">
                    <H1 className="font-bold">Welcome to DIWH</H1>
                    <Text small muted>
                        Turn a photo into a layout you can see in 3D, with an exact
                        materials list, and step-by-step build instructions.
                    </Text>
                    <div className="flex gap-3">
                        <Button onClick={handleNewDesign}>+ Start your first design</Button>
                        <Button variant="secondary">Try a sample closet</Button>
                    </div>
                    {createError && (
                        <Callout tone="danger" role="alert">
                            <Text small className="text-danger">{createError}</Text>
                        </Callout>
                    )}
                </Stack>
                <section className="flex items-center justify-center flex-1 min-w-0 bg-canvas rounded-md">
                    <div className="flex p-2">
                        <img src="/defaults/space-closet-balanced.svg" width={250} height={200} alt="" />
                    </div>
                </section>
            </div>

            <div className="flex flex-col gap-10 mt-10">
                <SectionLabel>How it works</SectionLabel>

                <section className="flex flex-wrap gap-2">
                    {STEPS.map((step, i) => (
                        <StepCard key={step.title} number={i + 1} title={step.title} text={step.text} />
                    ))}
                </section>
            </div>
        </div>
    )
}