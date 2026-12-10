import { useState } from 'react';
import { Button, SectionLabel, Text } from '../../ui/ui';
import { READINGS, toInches, withReading } from '../../engine';
import InchesInput from './InchesInput';

// The tape readings for one size of the space: "width", "height" or "depth".
export default function Readings({ dim, dimension, updateIn, onCommit, onMeasure }) {
    // The reading being typed, { key, value }, kept here until its field is left. Stored a key
    // at a time, the last reading would make the size 9 in on the way to 96.
    const [typing, setTyping] = useState(null);

    // Stores the typed reading, then closes the undo step, which refits the parts once.
    function commit() {
        if (typing) {
            const next = withReading(dim, dimension, typing.key, typing.value);
            if (next !== dimension) updateIn("zone", dim, next, `zone.${dim}`);
            setTyping(null);
        }
        onCommit?.();
    }

    // The stored readings, in the order of the fields.
    const stored = READINGS[dim].map((key) => dimension?.readings?.[key] ?? null);
    const taken = stored.filter((reading) => reading !== null);
    // The number to offer for the places still empty: only when every reading so far is the
    // same, and not while a reading is being typed.
    const same = typing === null && taken.length > 0 && taken.length < stored.length
        && taken.every((reading) => reading === taken[0])
        ? taken[0]
        : null;

    // Fills the empty readings with that number, then closes the undo step, which refits the parts once.
    function fillRest() {
        let next = dimension;
        for (const key of READINGS[dim]) {
            if ((next?.readings?.[key] ?? null) === null) next = withReading(dim, next, key, same);
        }
        updateIn("zone", dim, next, `zone.${dim}`);
        onCommit?.();
    }

    return (
        <>
            <SectionLabel className="font-bold h-auto">Measure the {dim}</SectionLabel>
            <Text muted small>Walls are rarely square, so measure in each place. The design uses the smallest.</Text>

            <div className="flex flex-row" onFocus={(e) => onMeasure?.(e.target.name)} onBlur={() => onMeasure?.(null)}>
                {READINGS[dim].map((key) => (
                    <InchesInput
                        key={key}
                        label={key}
                        dimension={{
                            value: typing?.key === key ? typing.value : dimension?.readings?.[key] ?? null,
                            source: "entered",
                        }}
                        onChange={(reading) => setTyping({ key, value: reading.value })}
                        onCommit={commit}
                        className="mx-1"
                        name={`${dim}.${key}`}
                        placeholder={dimension?.value != null ? `~${toInches(dimension.value)}` : undefined}
                    />
                ))}
            </div>

            {same !== null && (
                <Button variant="text" size="small" className="self-start -ml-3" onClick={fillRest}>
                    Use {toInches(same)} in for the rest
                </Button>
            )}

            {same === null && dimension?.value != null && (
                <Text muted small className="min-h-9 content-center">
                    Using {toInches(dimension.value)} in, {dimension.source === "measured"
                        ? "the smallest reading"
                        : "your estimate, until every reading is in"}
                </Text>
            )}

        </>
    );
}
