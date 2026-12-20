import { useEffect, useState } from 'react';
import { Text } from '../../ui/ui';
import { sheetPlan } from '../../engine';
import { tapeText } from './tapeText';
import SheetDrawing from './SheetDrawing';

// The sheet plan for the rows of a cut list: the sheets to buy, what is not cut from a
// sheet, and which boards come from each sheet.
export default function SheetPlan({ rows, onSelect }) {
    const [plan, setPlan] = useState(null);

    // sheetPlan is async. `current` drops an answer that arrives after the rows changed again.
    useEffect(() => {
        let current = true;
        sheetPlan(rows).then((result) => {
            if (current) setPlan(result);
        });
        return () => { current = false };
    }, [rows]);

    if (!plan?.ready) return null;

    // What the plan has to say beside the sheets: what is on no sheet, then its notes. The
    // plan puts a board too big for a sheet first, so the count is never read without it.
    const messages = [...plan.leftOut, ...plan.notes];
    // No sheet to buy and nothing to say but that rods are not cut from one: no block.
    if (plan.buy.length === 0 && messages.every((entry) => entry.what === "rods")) return null;

    return (
        <div>
            <Text small className="font-medium">Sheets to buy</Text>
            {plan.buy.map((line) => (
                <Text small key={line.thickness}>
                    {line.count} {line.count === 1 ? "sheet" : "sheets"} of {tapeText(line.thickness)} in board, {tapeText(line.width)} x {tapeText(line.length)} in
                </Text>
            ))}
            {/* Straight under the count. */}
            {messages.length > 0 && (
                <ul className="list-disc pl-5">
                    {messages.map((entry) => (
                        <Text small as="li" key={entry.what}>{entry.message}</Text>
                    ))}
                </ul>
            )}
            {/* A no-break space inside each name, so a narrow screen breaks a line after a comma
                and never between "Shelf" and its number. */}
            {plan.sheets.map((sheet) => (
                <div key={sheet.n} className="my-2">
                    <Text small>
                        Sheet {sheet.n}: {sheet.boards.map((board) => board.label.replaceAll(" ", "\u00a0")).join(", ")}
                    </Text>
                    <SheetDrawing sheet={sheet} onSelect={onSelect} />
                </div>
            ))}
        </div>
    );
}