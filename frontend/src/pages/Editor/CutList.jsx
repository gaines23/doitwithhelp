import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, Stack, Text, TextLink } from '../../ui/ui';
import { cutList } from '../../engine';
import { requiredToMeasure } from './tapeGroups';
import { tapeText } from './tapeText';
import SheetPlan from './SheetPlan';
import ShoppingList from './ShoppingList';

// The cut list for the design, or what stands in its way.
export default function CutList({ design, selection, onSelect }) {
    const [list, setList] = useState(null);
    const { zone, parts, doors, tool_profile, space } = design;

    // cutList is async. `current` drops an answer that arrives after the design changed again.
    useEffect(() => {
        let current = true;
        cutList({ zone, parts, doors, tool_profile }, { required: requiredToMeasure(space) }).then((result) => {
            if (current) setList(result);
        });
        return () => { current = false };
    }, [zone, parts, doors, tool_profile, space]);

    if (!list) return null;

    const selectedRow = selection?.kind === "part" ? list.rows.find((row) => row.parts.includes(selection.id)) : null;

    return (
        <section aria-label="Cut list" className="max-w-sm mx-auto px-6 pt-6">
            <Stack gap="sm">
                <Text small className="font-medium">Cut list</Text>
                                {list.ready && 
                    <Button component={Link} to={`/designs/${design.id}/shopping-list`}>
                        Shopping list
                    </Button>
                }
                {list.ready && (
                    <Button variant="secondary" component={Link} to={`/designs/${design.id}/cut-list`}>
                        Printable cut list
                    </Button>
                )}
                {!list.ready && list.blockers.map((blocker) => <Text small key={blocker.reason}>{blocker.message}</Text>)}
                {list.ready && (
                    <table className="w-full text-left text-sm">
                        <caption className="pb-2 text-left">{list.rows.length} boards and rods to cut. Sizes are in inches.</caption>
                        <thead>
                            <tr>
                                <th scope="col" className="py-1 font-medium">Part</th>
                                <th scope="col" className="py-1 font-medium">Length</th>
                                <th scope="col" className="py-1 font-medium">Width</th>
                                <th scope="col" className="py-1 font-medium">Thick</th>
                            </tr>
                        </thead>
                        <tbody>
                            {list.rows.map((row) => (
                                <tr 
                                    key={row.id}
                                    className={row === selectedRow ? "bg-accent-soft" : undefined}
                                >
                                    <th scope="row" className="py-1 font-normal">
                                        <TextLink component="button" type="button" className="align-baseline" aria-current={row === selectedRow ? "true" : undefined} onClick={() => onSelect(row.id)}>
                                            {row.label}
                                        </TextLink>
                                    </th>
                                    <td>{tapeText(row.length)}</td>
                                    <td>{row.width === null ? "" : tapeText(row.width)}</td>
                                    <td>{row.thickness === null ? "" : tapeText(row.thickness)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {list.ready && list.leftOut.length > 0 && (
                    <div>
                        <Text small className="font-medium">Also needed</Text>
                        <ul className="list-disc pl-5">
                            {list.leftOut.map((entry) => (
                                <li key={entry.what}><Text small as="span">{entry.message}</Text></li>
                            ))}
                        </ul>
                    </div>
                )}
                {list.ready && <SheetPlan rows={list.rows} onSelect={onSelect} selected={selectedRow?.id} />}
                {list.ready && <ShoppingList list={list} finish={design.finish} />}
            </Stack>
        </section>
    );
}