import { useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'
import { Button, Callout, Card, H2, H3, H4, SectionLabel, Stack, Text } from '../ui/ui'
import * as api from '../api.jsx'

const default_designs = [
    { name: "Bathroom", img: "/defaults/space-bathroom.svg", desc: "Linen towers and over-toilet shelves" },
    { name: "Bedroom", img: "/defaults/space-bedroom.svg", desc: "Wardrobes and built-ins" },
    { name: "Closet", img: "/defaults/space-closet.svg", desc: "Hanging, shelves and drawers" },
    { name: "Entryway", img: "/defaults/space-entryway.svg", desc: "Benches, cubbies and hooks" },
    { name: "Garage", img: "/defaults/space-garage.svg", desc: "Shelving, bins and pegboards" },
    { name: "Kitchen", img: "/defaults/space-kitchen.svg", desc: "Cabinets, pantry and open shelves" },
    { name: "Laundry", img: "/defaults/space-laundry.svg", desc: "Shelves and cabinets around machines" },
    { name: "Wall Shelving", img: "/defaults/space-wall-shelving.svg", desc: "Shelves and storage on any wall" },
];

function DesignCard({ design, selected, onSelect }) {
    // Buttons centre their content, so a card stretched to its row's height would push its
    // image down. flex-col and the two flex-1s keep the image on top and let the text fill the rest.
    return (
        <Card
            component="button"
            type="button"
            aria-pressed={selected}
            onClick={onSelect}
            className={`flex flex-col h-full w-full text-left cursor-pointer bg-canvas ${selected ? "border-accent" : ""}`}
            padded={false}
        >
            <Stack gap="sm" className="flex-1">
                <section className="flex items-center justify-center min-w-0 bg-canvas rounded-md">
                    <div className="flex p-2">
                        <img width={320} height={240} src={design.img} alt="" />
                    </div>
                </section>
                <Stack className="flex-1 bg-page w-full p-2 rounded-b-lg">
                    <H3 className="font-bold">{design.name}</H3>
                    <Text small muted>{design.desc}</Text>
                </Stack>
            </Stack>
        </Card>
    );
};

export default function NewDesign() {
    const navigate = useNavigate();
    const { setDesigns } = useOutletContext();
    const [isCreating, setIsCreating] = useState(false);
    const [createError, setCreateError] = useState("");

    const [spaceType, setSpaceType] = useState("");

    // Creates the design, adds it to the side menu, and opens it in the editor.
    async function handleCreate() {
        if (isCreating) return;
        setCreateError("");
        setIsCreating(true);
        try {
            const design = await api.createDesign({ name: "Untitled Design" });
            setDesigns((prev) => [design, ...prev]);
            // Replace this page in history, so Back from the editor doesn't reopen the create form.
            navigate(`/designs/${design.id}`, { replace: true });
        } catch {
            setCreateError("Couldn't create a design. Check your connection and try again.");
        } finally {
            setIsCreating(false);
        }
    }

    // Same outer padding as Home.jsx, so this page lines up with the home page when switching.
    return (
        <div className="px-2 py-8">
            <div className="flex flex-col flex-wrap max-w-4xl w-full mx-auto gap-5">
                <div className="w-full flex flex-wrap flex-row gap-5 mb-8">
                    <Stack className="flex flex-col gap-2">
                        <H2>Start a new design</H2>
                        <Text muted>Tell us what you're working on, then add a photo of the space.</Text>
                    </Stack>

                    <div className="flex flex-col w-max h-max ml-auto my-auto">
                        <Button onClick={handleCreate}>Continue</Button>
                        {createError && (
                            <Callout tone="danger" role="alert">
                                <Text small className="text-danger">{createError}</Text>
                            </Callout>
                        )}
                    </div>
                </div>

                <div className="flex flex-row">
                    <div className="flex flex-col flex-1 gap-4">
                        <Stack>
                            <span className="flex w-full">
                                <span className="flex h-6 w-6 mr-2 border border-solid border-line rounded-xl bg-accent/15">
                                    <Text small muted className="w-max h-max m-auto font-bold">
                                        1
                                    </Text>
                                </span>
                                <H4>What are you working on?</H4>
                            </span>
                            <Text muted>This sets the layouts, parts and suggestions you'll see.</Text>
                        </Stack>

                        <section className="grid grid-cols-2 gap-2.5">
                            {default_designs.map((x) => (
                                <DesignCard
                                    key={x.name}
                                    design={x}
                                    selected={spaceType === x.name}
                                    onSelect={() => setSpaceType(x.name)}
                                />
                            ))}
                        </section>
                    </div>

                    <div className="flex flex-col flex-1 pl-12">
                        <Stack>
                            <span className="flex w-full">
                                <span className="flex h-6 w-6 mr-2 border border-solid border-line rounded-xl bg-accent/15">
                                    <Text small muted className="w-max h-max m-auto font-bold">
                                        2
                                    </Text>
                                </span>
                                <H4>Add a photo</H4>
                            </span>
                            <Text muted>Next you'll outline the area you want to redesign.</Text>
                        </Stack>

                        <Stack className="mt-5">
                            <section className="flex py-10 px-6 flex-col gap-4 bg-page border border-solid border-accent rounded-lg">
                                <Stack>
                                    <span className="flex w-max h-max mx-auto">
                                        <img src="/upload-photo.svg" width={40} height={40} alt="" />
                                    </span>
                                    <H4 className="flex w-max h-max mx-auto">Upload a photo</H4>
                                    <Text small className="flex w-max h-max mx-auto">Drag a photo here, or choose one from your device</Text>
                                    <span className="flex w-max h-max mx-auto">
                                        <Button>Choose a photo</Button>
                                    </span>
                                </Stack>
                            </section>

                            <section className="p-2">
                                <SectionLabel>For the best quality photo</SectionLabel>
                                <ul className="list-disc pl-5">
                                    <li><Text>Stand straight in front of the area, at about chest height</Text></li>
                                    <li><Text>Open or remove doors so the back wall is visible</Text></li>
                                    <li><Text>Include the floor and all corners of openings</Text></li>
                                </ul>
                            </section>
                        </Stack>

                        <Stack className="mt-5">
                            <section>
                                <SectionLabel>No photo yet?</SectionLabel>
                                <span className="bg-page w-full block rounded-md p-4 border border-solid border-line my-2">
                                    <Text>Try a sample</Text>
                                    <Text small muted>Explore layouts in a standard reach-in closet.</Text>
                                </span>
                                <span className="bg-page w-full block rounded-md p-4 border border-solid border-line">
                                    <Text>Enter measurements</Text>
                                    <Text small muted>Type in the width, height and depth yourself.</Text>
                                </span>
                            </section>
                        </Stack>
                    </div>
                </div>
            </div>
        </div>
    )
}
