import { useState } from 'react'
import { Button, Callout, Card, H1, H2, H4, SectionLabel, Stack, Text } from '../../ui/ui'
import { NavLink, useNavigate, useOutletContext } from 'react-router'
import * as api from '../../api.jsx'
import { NEXT_STEP, nextStep, StepPills } from '../../steps.jsx'

function DesignCard({ number, title, text }) {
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

export default function WithDesigns() {
    const navigate = useNavigate();
    const [isCreating, setIsCreating] = useState(false);
    const { designs, setDesigns, loading, error } = useOutletContext();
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

    const recentDesigns = designs.slice(0, 3);

    return (
        <Stack className="flex flex-col flex-wrap max-w-4xl w-full mx-auto gap-10">
            <div className="w-full flex flex-wrap flex-row gap-5">
                <Stack className="flex flex-col gap-2">
                    <H1>Welcome back</H1>
                    <Text muted>
                        Pick up where you left off, or start something new
                    </Text>
                </Stack>
                <div onClick={handleNewDesign} className="h-max w-max ml-auto my-auto">
                    <Button>+ New Design</Button>
                </div>
                {createError && (
                    <Callout tone="danger" role="alert">
                        <Text small className="text-danger">{createError}</Text>
                    </Callout>
                )}
            </div>

            <div className="flex flex-wrap w-full items-center gap-8 bg-page border-solid border border-line p-10 rounded-lg">
                <section className="flex items-center justify-center flex-1 min-w-0 bg-canvas rounded-md">
                    <div className="flex p-2">
                        <img src="/closet-balanced.svg" width={250} height={200} alt="" />
                    </div>
                </section>

                <Stack className="flex-2 min-w-0 gap-5 flex-col">
                    <SectionLabel small muted className="uppercase font-semibold">Continue where you left off</SectionLabel>
                    <H2 className="font-bold">{recentDesigns[0].name}</H2>
                    <Text>{recentDesigns[0].description}</Text>
                    <Text>{NEXT_STEP[recentDesigns[0].step]}</Text>
                    <StepPills step={recentDesigns[0].step} />
                    <div className="flex gap-3">
                        <Button>
                            <NavLink to={`/designs/${recentDesigns[0].id}`}>
                                Open design
                            </NavLink>
                        </Button>
                    </div>
                </Stack>
            </div>
        </Stack>
    )
}
