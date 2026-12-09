import { SectionLabel, Text } from '../../ui/ui';
import { asMeasured } from '../../engine';
import InchesInput from './InchesInput';

// A group of sizes that take one tape reading each, stored together in the zone under
// `name`, such as the door opening or the baseboard. fields is a list of { key, label, min }.
export default function TapeFields({ name, title, hint, fields, value, updateIn, onCommit }) {
    return (
        <>
            <SectionLabel className="font-bold h-auto">{title}</SectionLabel>
            <Text muted small>{hint}</Text>
            <div className="grid grid-cols-2 gap-2">
                {fields.map(({ key, label, min }) => (
                    <InchesInput
                        key={key}
                        label={label}
                        min={min}
                        dimension={value?.[key]}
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