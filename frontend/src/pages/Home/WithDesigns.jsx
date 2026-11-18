import { useState } from 'react'
import { Button, Callout, Card, H1, H2, H3, H4, SectionLabel, Stack, Text } from '../../ui/ui'
import { NavLink, useNavigate, useOutletContext } from 'react-router'
import * as api from '../../api.jsx'
import { NEXT_STEP, StepPills } from '../../steps.jsx'
import { spaceImage } from '../../spaces'
import { timeAgo } from '../../time'

function DesignCard({ design }) {
  return (
    <Card className="h-full bg-canvas" padded={false}>
        <Stack gap="sm">
            <section className="flex items-center justify-center flex-1 min-w-0 bg-canvas rounded-md">
                <div className="flex p-2">
                    <img className="w-full h-auto"  src={design.snapshot || spaceImage(design.space)} alt="" />
                </div>
            </section>
            <Stack className="bg-page w-full p-2 rounded-b-lg">
                <H3 className="font-bold">{design.name}</H3>
                <Text small muted>Edited {timeAgo(design.updated_on)}</Text>
                <span className="flex">
                    <StepPills step={design.step} />
                </span>
            </Stack>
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
        <Stack className="flex flex-col flex-wrap max-w-4xl w-full mx-auto gap-5">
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

            <div className="flex flex-wrap w-full items-center gap-8 bg-page border-solid border border-line rounded-lg">
                <section className="flex h-full items-center justify-center flex-1 bg-canvas rounded-md">
                    <div className="flex p-5">
                        <img src={recentDesigns[0].snapshot || spaceImage(recentDesigns[0].space)} alt="" />
                    </div>
                </section>

                <Stack gap="md" className="flex-1 min-w-0 py-6 pr-6">
                    <Stack gap="xs">
                        <SectionLabel className="font-semibold">Continue where you left off</SectionLabel>
                        <H2 className="font-bold">{recentDesigns[0].name}</H2>
                    </Stack>

                    <Stack gap="xs">
                        <Text small muted>{recentDesigns[0].description}</Text>
                        <Text small>{NEXT_STEP[recentDesigns[0].step]?.desc}</Text>
                    </Stack>

                    <StepPills step={recentDesigns[0].step} />

                    <div>
                        <Button component={NavLink} to={`/designs/${recentDesigns[0].id}`}>
                            Open design
                        </Button>
                    </div>
                </Stack>

            </div>

            <div className="flex flex-col gap-4 mt-10">
                <SectionLabel>Recent Designs</SectionLabel>
                <section className="grid grid-cols-3 gap-2.5">
                    {recentDesigns.map((x) => (
                        <NavLink key={x.id} to={`/designs/${x.id}`} className="min-w-0">
                            <DesignCard design={x} />
                        </NavLink>
                    ))}
                </section>
            </div>
        </Stack>
    )
}
