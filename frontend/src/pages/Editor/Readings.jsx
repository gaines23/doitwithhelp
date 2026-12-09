import { SectionLabel, Text } from '../../ui/ui';
import { READINGS, toInches, withReading } from '../../engine';
import InchesInput from './InchesInput';

// The tape readings for one size of the space: "width", "height" or "depth".
export default function Readings({ dim, dimension, updateIn, onCommit, onMeasure }) {
    return (
        <>
            <SectionLabel className="font-bold h-auto">Measure the {dim}</SectionLabel>
            <Text muted small>Walls are rarely square, so measure in each place. The design uses the smallest.</Text>

            <div className="flex flex-row" onFocus={(e) => onMeasure?.(e.target.name)} onBlur={() => onMeasure?.(null)}>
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
                        name={`${dim}.${key}`}
                    />
                ))}
            </div>
            
            {dimension?.source === "measured" && (
                <Text muted small>Using {toInches(dimension.value)} in, the smallest reading</Text>
            )}
        </>
    );
}
