import { useEffect, useState } from 'react';
import { Text } from '../../ui/ui';
import { shoppingList } from '../../engine';
import { tapeText } from './tapeText';

// A size with its unit. A no-break space keeps it on one line.
const inches = (units) => `${tapeText(units)} in`.replaceAll(" ", "\u00a0");

// One line of the shopping list as a sentence.
function lineText(line) {
    if (line.what === "sheets") {
        const sheets = line.count === 1 ? "sheet" : "sheets";
        return `${line.count} ${sheets} of ${inches(line.thickness)} board, ${tapeText(line.width)} x ${inches(line.length)}, ${line.color}`;
    }
    if (line.what === "edge_banding") {
        return `${inches(line.length)} of edge banding for ${inches(line.thickness)} board, ${line.color}`;
    }
    if (line.what === "rods") {
        const each = line.lengths.map(inches);
        const rods = `${line.count} ${line.count === 1 ? "rod" : "rods"}, ${inches(line.diameter)} across, ${line.material}`;
        if (line.count === 1) return `${rods}: ${each[0]}`;
        return `${rods}: ${each.slice(0, -1).join(", ")} and ${each[each.length - 1]} (${inches(line.length)} in all)`;
    }
    // Two for each rod, so never one.
    return `${line.count} rod sockets for a ${inches(line.diameter)} rod`;
}

// What to buy for the cut list: the sheets, the edge banding, the rods and their sockets.
export default function ShoppingList({ list, finish }) {
    const [shop, setShop] = useState(null);

    // shoppingList is async. `current` drops an answer that arrives after the list changed again.
    useEffect(() => {
        let current = true;
        shoppingList(list, finish).then((result) => {
            if (current) setShop(result);
        });
        return () => { current = false };
    }, [list, finish]);

    if (!shop?.ready || shop.lines.length === 0) return null;

    return (
        <div>
            <Text small className="font-medium">Shopping list</Text>
            <ul className="list-disc pl-5">
                {shop.lines.map((line) => (
                    <Text small as="li" key={line.id}>{lineText(line)}</Text>
                ))}
            </ul>
        </div>
    );
}