import { useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'
import { Button, Callout, Card, Checkbox, H2, H3, H4, SectionLabel, Stack, Text } from '../ui/ui'
import * as api from '../api.jsx'
import { SPACES } from '../spaces'
import { ZONE_DIMENSIONS } from '../engine'
import InchesInput from './Editor/InchesInput'
import PhotoPicker from './PhotoPicker'
import PhotoReadingReview from './PhotoReadingReview'
import { useAuth } from '../auth/useAuth.js'

const CREATE_FAILED = "Couldn't create a design. Check your connection and try again.";
const READ_FAILED = "We couldn't read your photo. Type the sizes in instead.";
const APPLY_FAILED = "Couldn't save these sizes. Check your connection and try again, or skip and type them in.";

// What to say when the design was made but its photo didn't upload. error is what
// api.uploadPhoto failed with: the server's own words when it gave any.
function photoFailed(error) {
    const why = error.body?.photo ?? "The photo couldn't be uploaded.";
    return `${why} Your design is saved. Press Continue to try the photo again, or remove the photo to go on without it.`;
}

// design is one SPACES entry: { label, image, desc }.
function DesignCard({ design, selected, onSelect }) {
    const ready = Boolean(design.layouts);
    // Buttons centre their content, so a card stretched to its row's height would push its
    // image down. flex-col and the two flex-1s keep the image on top and let the text fill the rest.
    return (
        <Card
            component="button"
            type="button"
            aria-pressed={selected}
            disabled={!ready}
            onClick={onSelect}
            className={`flex flex-col h-full w-full text-left bg-canvas ${ready ? "cursor-pointer" : "cursor-not-allowed opacity-60"} ${selected ? "border-accent" : ""}`}
            padded={false}
        >
            <Stack gap="sm" className="flex-1">
                <section className="flex items-center justify-center min-w-0 bg-canvas rounded-md">
                    <div className="flex p-2">
                        <img width={320} height={240} src={design.image} alt="" />
                    </div>
                </section>
                <Stack className="flex-1 bg-page w-full p-2 rounded-b-lg">
                    <H3 className="font-bold">{design.label}</H3>
                    <Text small muted>{design.desc}</Text>
                    {!ready && <Text small className="font-bold">Coming soon</Text>}
                </Stack>
            </Stack>
        </Card>
    );
};

// The zone a new design starts with: only the sizes that were typed in. With none typed it
// is undefined, which leaves zone out of the JSON, so the backend's empty zone applies.
function typedZone(sizes) {
    const zone = {};
    for (const dim of ZONE_DIMENSIONS) {
        if (sizes[dim]?.value != null) zone[dim] = sizes[dim];
    }
    return Object.keys(zone).length > 0 ? zone : undefined;
}

// The sizes a reading would add to a zone, in 1/32": the reader's guess for each size the
// zone does not have yet. A size the person typed is never replaced by a guess.
function guessedSizes(reading, zone) {
    const guesses = {};
    for (const dim of ZONE_DIMENSIONS) {
        if (zone[dim]?.value == null && reading.sizes?.[dim] != null) guesses[dim] = reading.sizes[dim];
    }
    return guesses;
}

// The zone "Try a sample" starts with: a space's sample sizes, as estimates.
function sampleZone(sample) {
    const zone = {};
    for (const dim of ZONE_DIMENSIONS) zone[dim] = { value: sample[dim], source: "estimated" };
    return zone;
}

export default function NewDesign() {
    const navigate = useNavigate();
    const { setDesigns, addNotice } = useOutletContext();
    // Whether this server reads photos. See AuthProvider.
    const { photoReading } = useAuth();
    const [isCreating, setIsCreating] = useState(false);
    const [createError, setCreateError] = useState("");

    const [spaceType, setSpaceType] = useState("");
    const [sizes, setSizes] = useState({});
    const setSize = (dim) => (size) => setSizes((prev) => ({ ...prev, [dim]: size }));

    // The photo chosen in the upload box: { blob, url }, or null. See PhotoPicker.
    const [photo, setPhoto] = useState(null);
    // The design Continue made when its photo then failed to upload. Continue again uses
    // it, so a second try sends only the photo and never makes a second design.
    const [created, setCreated] = useState(null);

    // The tick box under the photo: send it to be read, or keep it here.
    const [readIt, setReadIt] = useState(true);
    // What is happening while Continue works, when it may take a while. "" when nothing is.
    const [status, setStatus] = useState("");
    // What was read from the photo, waiting for the person to take or leave:
    // { design, guesses, obstacles, description, photoUrl }. null when there is nothing to review.
    const [review, setReview] = useState(null);
    // A reading only fills in sizes that were not typed, so with all three typed there is
    // nothing to read for.
    const needsSizes = ZONE_DIMENSIONS.some((dim) => sizes[dim]?.value == null);

    // Creates the design and adds it to the side menu.
    async function create(start) {
        const design = await api.createDesign(start);
        setDesigns((prev) => [design, ...prev]);
        return design;
    }

    // Replace this page in history, so Back from the editor doesn't reopen the create form.
    const open = (design) => navigate(`/designs/${design.id}`, { replace: true });

    // Asks for a reading of the design's photo. null when there is none to show: a refusal
    // or a failure is told to the person in a notice, and the design goes on without it.
    async function read(design) {
        setStatus("Reading your photo. This can take a few seconds.");
        try {
            return await api.readPhoto(design.id);
        } catch (error) {
            // 503 is "reading is off on this server", which is not news to the person.
            if (error.status !== 503) addNotice(error.body?.detail ?? READ_FAILED);
            return null;
        } finally {
            setStatus("");
        }
    }

    // Continue: the design from what was picked and typed, then its photo, then a reading
    // of the photo to review, then the editor.
    async function createTyped() {
        if (isCreating) return;
        setCreateError("");
        setIsCreating(true);
        let design = created;
        try {
            if (!design) {
                // With no card picked, space is undefined and left out of the JSON, so the
                // backend's default (closet) applies.
                design = await create({ name: "Untitled Design", space: spaceType || undefined, zone: typedZone(sizes) });
                setCreated(design);
            }
            if (!photo) {
                open(design);
                return;
            }
            const stored = await api.uploadPhoto(design.id, photo.blob);
            const reading = photoReading && readIt && needsSizes ? await read(design) : null;
            const guesses = reading ? guessedSizes(reading, design.zone ?? {}) : {};
            // Nothing to take or leave: straight to the editor.
            if (Object.keys(guesses).length === 0) {
                open(design);
                return;
            }
            setReview({
                design,
                guesses,
                obstacles: reading.obstacles ?? [],
                description: reading.description ?? "",
                photoUrl: stored.url,
            });
        } catch (error) {
            setCreateError(design ? photoFailed(error) : CREATE_FAILED);
        } finally {
            setIsCreating(false);
        }
    }

    // "Use these sizes" on the review: the guesses go into the design as estimates, with the
    // description when the design has none, and the editor opens.
    async function acceptReading() {
        if (isCreating) return;
        setCreateError("");
        setIsCreating(true);
        const { design, guesses, description } = review;
        const zone = { ...design.zone };
        for (const [dim, value] of Object.entries(guesses)) zone[dim] = { value, source: "estimated" };
        const changes = { zone };
        if (description && !design.description) changes.description = description;
        try {
            const saved = await api.updateDesign(design.id, design.version, changes);
            setDesigns((prev) => prev.map((d) => (d.id === saved.id ? saved : d)));
            open(saved);
        } catch {
            setCreateError(APPLY_FAILED);
        } finally {
            setIsCreating(false);
        }
    }

    // Try a sample: a closet of the sample's size. A chosen photo shows some other room,
    // so it is not sent with it.
    async function createSample() {
        if (isCreating) return;
        setCreateError("");
        setIsCreating(true);
        try {
            open(await create({ name: "Sample closet", space: "closet", zone: sampleZone(SPACES.closet.sample) }));
        } catch {
            setCreateError(CREATE_FAILED);
        } finally {
            setIsCreating(false);
        }
    }

    if (review) {
        return (
            <PhotoReadingReview
                guesses={review.guesses}
                obstacles={review.obstacles}
                description={review.description}
                photoUrl={review.photoUrl}
                busy={isCreating}
                error={createError}
                onUse={acceptReading}
                onSkip={() => open(review.design)}
            />
        );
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
                        <Button onClick={createTyped}>Continue</Button>
                        {status && <Text small muted role="status" className="mt-2">{status}</Text>}
                        {createError && (
                            <Callout tone="danger" role="alert">
                                <Text small className="text-danger">{createError}</Text>
                            </Callout>
                        )}
                    </div>
                </div>

                {/* Two columns from lg; below that, the photo step goes under the space cards. */}
                <div className="flex flex-col gap-10 lg:flex-row lg:gap-0">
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

                        {/* spaceType is a SPACES key, the value Design.space takes. */}
                        <section className="grid grid-cols-2 gap-2.5">
                            {Object.entries(SPACES).map(([key, space]) => (
                                <DesignCard
                                    key={key}
                                    design={space}
                                    selected={spaceType === key}
                                    onSelect={() => setSpaceType(key)}
                                />
                            ))}
                        </section>
                    </div>

                    <div className="flex flex-col flex-1 lg:pl-12">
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
                            <PhotoPicker photo={photo} onChange={setPhoto} />

                            {photo && photoReading && needsSizes && (
                                <Checkbox
                                    label="Estimate the sizes from this photo"
                                    hint="This sends the photo to Claude, an AI model made by Anthropic, to guess the width, height and depth. Untick it and the photo stays on this site only."
                                    checked={readIt}
                                    onChange={setReadIt}
                                />
                            )}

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
                                <button type="button" onClick={createSample} className="bg-page w-full block rounded-md p-4 border border-solid border-line my-2 text-left cursor-pointer">
                                    <Text>Try a sample</Text>
                                    <Text small muted>Explore layouts in a standard reach-in closet.</Text>
                                </button>
                                <span className="bg-page w-full block rounded-md p-4 border border-solid border-line">
                                    <Text>Enter measurements</Text>
                                    <Text small muted>Type in the width, height and depth yourself, in inches. A rough size is fine for now.</Text>
                                    <span className="flex flex-row mt-3">
                                        <InchesInput dimension={sizes.width} onChange={setSize("width")} label="Width" className="mr-1" />
                                        <InchesInput dimension={sizes.height} onChange={setSize("height")} label="Height" className="mx-1" />
                                        <InchesInput dimension={sizes.depth} onChange={setSize("depth")} label="Depth" className="ml-1" />
                                    </span>
                                    <Text small muted className="mt-2">{(SPACES[spaceType] ?? SPACES.closet).sizeHint}</Text>
                                </span>
                            </section>
                        </Stack>
                    </div>
                </div>
            </div>
        </div>
    )
}