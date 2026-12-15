import { useId, useMemo } from 'react';
import { Checkbox, Dropdown, SectionLabel, Segmented, Stack, Text } from '../../ui/ui';
import { CUTTING_OPTIONS, EXPERIENCE_OPTIONS, GRADE_WORDS, NO_TOOLS_OPTIONS, TOOL_OPTIONS, WALL_OPTIONS } from '../../ui/options';
import { TOOLS, grade, toolUnlocks } from '../../engine';
import { SAVE_MESSAGES } from './saveMessages';

// The Tools & Materials step: questions about the tools the user has and who cuts the wood.
// The answers decide what the cut list can include. profile is the design's tool_profile;
// a question with no answer yet has no key in it. Every answer is stored at once.
export default function Tools({ saveStatus, profile, wall, updateIn }) {
    // What more tools would change. It reads every answer, so it follows each one.
    const unlocks = useMemo(() => toolUnlocks(profile), [profile]);
    const skill = useMemo(() => grade(profile), [profile]);
    const basics = TOOL_OPTIONS.filter((tool) => skill.needs.includes(tool.value)).map((tool) => tool.label).join(", ");
    const cutsKey = skill.cuts === "store" && profile?.cutting !== "store" ? "storeForNow" : skill.cuts;
    const cutting = CUTTING_OPTIONS.find((option) => option.value === profile?.cutting);
    const experience = EXPERIENCE_OPTIONS.find((option) => option.value === profile?.experience);
    const wallType = WALL_OPTIONS.find((option) => option.value === wall?.type);

    // The tools question. Its answer is a list; no answer yet, or "unknown", shows no ticks.
    const toolsId = useId();
    const listed = Array.isArray(profile?.tools);
    const owned = listed ? profile.tools : [];
    // Which answer without a tool is chosen: "none", "unknown", or "" for neither.
    let noTools = "";
    if (listed && owned.length === 0) noTools = "none";
    if (profile?.tools === "unknown") noTools = "unknown";
    let toolsLine = "Not answered yet. Counted as no tools for now.";
    if (owned.length > 0) toolsLine = owned.length === 1 ? "1 tool ticked." : `${owned.length} tools ticked.`;
    if (noTools === "none") toolsLine = "You have none of these tools.";
    if (noTools === "unknown") toolsLine = "Counted as no tools for now.";

    // Stores the whole list in the engine's order, with one tool added or taken out.
    // Unticking the last one stores an empty list, which is an answer: none of these.
    function setTool(tool, has) {
        updateIn("tool_profile", "tools", TOOLS.filter((each) => (each === tool ? has : owned.includes(each))));
    }

    return (
        <section aria-label="Your tools" className="max-w-sm mx-auto mt-6 p-6 bg-page rounded-md">
            <Stack gap="sm">
                <SectionLabel className="font-bold h-auto">Your tools</SectionLabel>
                {/* min-h-5 is one line of this text, so the panel is the same height with "Saving…" or
                    "Saved" as without. The two long failure messages take a second line. */}
                <Text small muted role="status" className="min-h-5">{SAVE_MESSAGES[saveStatus] ?? ""}</Text>
                <Text small>
                    A few questions about your tools and who cuts the wood. Every question has an "I don't know yet" answer.
                </Text>

                {/* The hint is always there, so answering does not add a line under the field. In a
                    window narrower than 384px the two longest hints take a second line. The list
                    below grows and shrinks with the answers. */}
                <Dropdown
                    label="Who will cut the wood?"
                    placeholder="Choose an answer"
                    options={CUTTING_OPTIONS}
                    value={profile?.cutting ?? ""}
                    onChange={(value) => updateIn("tool_profile", "cutting", value)}
                    hint={cutting?.hint ?? "Not answered yet. Counted as store cuts for now."}
                />

                <Dropdown
                    label="Have you built furniture or shelves before?"
                    placeholder="Choose an answer"
                    options={EXPERIENCE_OPTIONS}
                    value={profile?.experience ?? ""}
                    onChange={(value) => updateIn("tool_profile", "experience", value)}
                    hint={experience?.hint ?? "Not answered yet. Counted as a first build."}
                />

                <div role="group" aria-labelledby={toolsId}>
                    <Stack gap="sm">
                        <Text small className="font-medium" id={toolsId}>Which tools do you have, or can borrow?</Text>
                        {TOOL_OPTIONS.map((tool) => (
                            <Checkbox
                                key={tool.value}
                                label={tool.label}
                                hint={tool.hint}
                                checked={owned.includes(tool.value)}
                                onChange={(has) => setTool(tool.value, has)}
                            />
                        ))}
                         <Segmented
                            label="No tools to tick"
                            size="small"
                            fullWidth
                            options={NO_TOOLS_OPTIONS}
                            value={noTools}
                            onChange={(value) => updateIn("tool_profile", "tools", value === "none" ? [] : "unknown")}
                        />
                        <Text small muted>{toolsLine}</Text>
                    </Stack>
                </div>

                <Dropdown
                    label="What are the walls made of?"
                    placeholder="Choose an answer"
                    options={WALL_OPTIONS}
                    value={wall?.type ?? ""}
                    onChange={(value) => updateIn("zone", "wall", { ...wall, type: value })}
                    hint={wallType?.hint ?? "Not answered yet."}
                />

                <div>
                    <Text small className="font-medium">Your level: {skill.name}</Text>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3">
                        <Text small muted as="dt">Cuts</Text>
                        <Text small as="dd">{GRADE_WORDS.cuts[cutsKey]}</Text>
                        <Text small muted as="dt">Joints</Text>
                        <Text small as="dd">{GRADE_WORDS.joinery[skill.joinery]}</Text>
                        <Text small muted as="dt">Drawer boxes</Text>
                        <Text small as="dd">{GRADE_WORDS.drawers[skill.drawers ? "yes" : "no"]}</Text>
                        <Text small muted as="dt">Basics to get</Text>
                        <Text small as="dd">{basics || "None"}</Text>
                    </dl>
                </div>

                {unlocks.length > 0 && (
                    <div>
                        <Text small className="font-medium">With more tools</Text>
                        <ul className="list-disc pl-5">
                            {unlocks.map((unlock) => (
                                <Text small as="li" key={unlock.tools.join()}>{unlock.message}</Text>
                            ))}
                        </ul>
                    </div>
                )}
            </Stack>
        </section>
    );
}