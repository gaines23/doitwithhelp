import { Text } from '../../ui/ui';
import { tapeText } from './tapeText';

// What is left of one sheet of the plan when every cut is made, in the order the cuts leave
// it. A size is width x length, the way the sheet to buy is written.
export default function SheetOffcuts({ sheet }) {
    // A sheet its boards fill has nothing left.
    if (sheet.offcuts.length === 0) return null;

    // A no-break space inside each size, so a narrow screen breaks a line after a comma.
    const sizes = sheet.offcuts.map((offcut) => `${tapeText(offcut.width)} x ${tapeText(offcut.length)} in`.replaceAll(" ", "\u00a0"));

    return <Text small className="pt-1">Left over: {sizes.join(", ")}</Text>;
}