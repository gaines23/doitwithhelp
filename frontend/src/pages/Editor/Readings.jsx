import { SectionLabel, Text } from '../../ui/ui';
import { READINGS, withReading } from '../../engine';
import InchesInput from './InchesInput';

// The tape readings for one size of the space: "width", "height" or "depth".
export default function Readings({ dim, dimension, updateIn, onCommit }) {
    return (
        <>
            <SectionLabel className="font-bold h-auto">Measure the {dim}</SectionLabel>
            <div className="flex flex-row">
                {READINGS[dim].map((key) => (
                    <InchesInput
                        key={key}
                        label={key}
                        dimension={{ value: dimension?.readings?.[key] ?? null, source: "entered" }}
                        onChange={(reading) => updateIn(
                            "zone",
                            dim,
                            withReading(dim, dimension, key, reading.value),
                            `zone.${dim}`,
                        )}
                        onCommit={onCommit}
                        className="mx-1"
                    />
                ))}
            </div>
            <Text muted small>The {dim} is {dimension?.source === "measured" ? "measured" : "estimated"}</Text>
        </>
    );
}
