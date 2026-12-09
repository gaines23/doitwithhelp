import { Text } from '../../ui/ui';
import { PART_LABELS } from '../../ui/options';
import { ZONE_DIMENSIONS, partChanges } from '../../engine';

// What the newest change of size did to the parts, or null when the parts last changed
// some other way. past is the undo history: the design as it was before each step.
function lastRefit(past, design) {
    // The step that made the parts what they are now.
    const i = past.findLastIndex((doc) => doc.parts !== design.parts);
    if (i === -1) return null;
    const before = past[i];
    const after = past[i + 1] ?? design;
    const resized = ZONE_DIMENSIONS.some((dim) => before.zone[dim]?.value !== after.zone[dim]?.value);
    return resized ? partChanges(before.parts, design.parts) : null;
}

// "Shelf × 3, Rod × 1" for a list of parts.
function counted(parts) {
    const counts = {};
    for (const part of parts) counts[part.type] = (counts[part.type] ?? 0) + 1;
    return Object.entries(counts).map(([type, n]) => `${PART_LABELS[type]} × ${n}`).join(", ");
}

export default function Changes({ past, design }) {
    const changes = lastRefit(past, design);
    if (!changes) return null;
    const lines = [
        ["Removed", changes.removed],
        ["Moved or resized", changes.changed.map((change) => change.after)],
    ].filter(([, parts]) => parts.length > 0);
    if (lines.length === 0) return null;

    return (
        <section aria-label="What the new size changed" className="max-w-sm mx-auto px-6 pt-6">
            <div className="rounded-md bg-accent-soft p-3">
                <Text small role="status" className="font-medium">The new size changed your design</Text>
                {lines.map(([label, parts]) => (
                    <Text small key={label}>{label}: {counted(parts)}</Text>
                ))}
            </div>
        </section>
    );
}