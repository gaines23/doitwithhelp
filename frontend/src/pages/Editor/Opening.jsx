import { SectionLabel, Text } from '../../ui/ui';
import { asMeasured } from '../../engine';
import InchesInput from './InchesInput';

// min 0 for a return wall: 0 means the opening starts flush with the side wall.
const FIELDS = [
    { key: "left", label: "Left return wall", min: 0 },
    { key: "right", label: "Right return wall", min: 0 },
    { key: "width", label: "Opening width", min: 1 },
    { key: "height", label: "Opening height", min: 1 },
];

// The door opening, measured: its clear width and height, and the wall on each side of it.
export default function Opening({ opening, updateIn, onCommit }) {
    return (
        <>
            <SectionLabel className="font-bold h-auto">Measure the door opening</SectionLabel>
            <Text muted small>
                Width and height are inside the door frame. A return wall is measured on the inside,
                from the side wall to the edge of the opening. Enter 0 if there is none.
            </Text>
            <div className="grid grid-cols-2 gap-2">
                {FIELDS.map(({ key, label, min }) => (
                    <InchesInput
                        key={key}
                        label={label}
                        min={min}
                        dimension={opening?.[key]}
                        onChange={(size) => updateIn(
                            "zone",
                            "opening",
                            { ...opening, [key]: asMeasured(size) },
                            `zone.opening.${key}`,
                        )}
                        onCommit={onCommit}
                    />
                ))}
            </div>
        </>
    );
}