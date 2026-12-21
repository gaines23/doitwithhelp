import { Button, SectionLabel, Text } from '../../ui/ui';
import { asMeasured, toInches } from '../../engine';
import InchesInput from './InchesInput';

// A group of sizes that take one tape reading each, stored together in the zone under
// `name`, such as the door opening or the baseboard. fields is a list of { key, label, min }.
// hints and quick are the group's own, from tapeGroups: the grey number in an empty field,
// and a button beside the title that fills fields in with one click.
export default function TapeFields({ name, title, hint, fields, hints, quick, zone, value, updateIn, onCommit }) {
    const shown = hints?.(zone) ?? {};
    const offer = quick?.(value) ?? null;

    // Fills in the fields the offer names, as one undo step.
    function fill() {
        updateIn("zone", name, { ...value, ...offer.fill }, `zone.${name}`);
        onCommit?.();
    }

    return (
        <>
            {/* min-h-9 is the button's height, so the row is as tall with the button as without.
                -my-2.5 gives those extra 20px back, so the title sits where the other titles do. */}
            <div className="-my-2.5 flex min-h-9 items-center justify-between">
                <SectionLabel className="font-bold h-auto">{title}</SectionLabel>
                {offer && (
                    <Button variant="text" size="small" className="-mr-3 shrink-0" onClick={fill}>{offer.label}</Button>
                )}
            </div>
            <Text muted small>{hint}</Text>
            <div className="grid grid-cols-2 gap-2">
                {fields.map(({ key, label, min }) => (
                    <InchesInput
                        key={key}
                        label={label}
                        min={min}
                        dimension={value?.[key]}
                        placeholder={shown[key] != null ? `~${toInches(shown[key])}` : undefined}
                        onChange={(size) => updateIn(
                            "zone",
                            name,
                            { ...value, [key]: asMeasured(size) },
                            `zone.${name}.${key}`,
                        )}
                        onCommit={onCommit}
                    />
                ))}
            </div>
        </>
    );
}