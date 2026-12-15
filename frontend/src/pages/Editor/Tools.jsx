import { useMemo } from 'react';
import { Dropdown, SectionLabel, Stack, Text } from '../../ui/ui';
import { CUTTING_OPTIONS, EXPERIENCE_OPTIONS } from '../../ui/options';
import { toolUnlocks } from '../../engine';
import { SAVE_MESSAGES } from './saveMessages';

// The Tools & Materials step: questions about the tools the user has and who cuts the wood.
// The answers decide what the cut list can include. profile is the design's tool_profile;
// a question with no answer yet has no key in it. Every answer is stored at once.
export default function Tools({ saveStatus, profile, updateIn }) {
    // What more tools would change. It reads every answer, so it follows each one.
    const unlocks = useMemo(() => toolUnlocks(profile), [profile]);
    const cutting = CUTTING_OPTIONS.find((option) => option.value === profile?.cutting);
    const experience = EXPERIENCE_OPTIONS.find((option) => option.value === profile?.experience);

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