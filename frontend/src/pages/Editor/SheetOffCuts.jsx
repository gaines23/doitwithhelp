import { Text } from '../../ui/ui';
import { offcutTexts } from './cutText';

// What is left of one sheet of the plan when every cut is made.
export default function SheetOffcuts({ sheet }) {
    // A sheet its boards fill has nothing left.
    if (sheet.offcuts.length === 0) return null;

    return <Text small className="pt-1">Left over: {offcutTexts(sheet).join(", ")}</Text>;
}