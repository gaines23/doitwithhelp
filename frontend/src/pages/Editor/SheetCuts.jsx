import { Text } from '../../ui/ui';
import { cutTexts } from './cutText';

// The saw cuts for one sheet of the plan, in the order to make them.
export default function SheetCuts({ sheet }) {
    // A sheet that is one board has no cuts.
    if (sheet.cuts.length === 0) return null;

    return (
        <ol aria-label={`Cuts for sheet ${sheet.n}`} className="mt-1 list-decimal pl-7">
            {cutTexts(sheet).map((text, index) => (
                <Text small as="li" key={index}>{text}</Text>
            ))}
        </ol>
    );
}