import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Spinner, TextLink } from '../ui/ui';
import { SPACES } from '../spaces';
import { cutList, sheetPlan } from '../engine';
import NotFound from './NotFound';
import { requiredToMeasure } from './Editor/tapeGroups';
import CutPlanSheet from './CutPlanSheet';
import { useDesign } from './useDesign';
import { today } from './today';

// The cut list for one design, on a page of its own: every board and rod at the size to cut
// it, to read at the saw or to print.
export default function CutPlan() {
    const { id } = useParams();
    const { design, notFound, error } = useDesign(id);
    // The clock is read once, when the page opens. The sheet is given its date and never
    // reads the clock itself.
    const [generatedOn] = useState(today);

    // The cut list and its sheet plan, worked out from the design once it has loaded. Both
    // engine calls are async. `current` drops an answer that arrives after another design
    // has loaded.
    const [found, setFound] = useState(null);
    useEffect(() => {
        if (!design) return;
        let current = true;
        cutList(design, { required: requiredToMeasure(design.space) })
            .then(async (list) => ({ list, layout: await sheetPlan(list.rows) }))
            .then((result) => {
                if (current) setFound(result);
            });
        return () => { current = false };
    }, [design]);

    // Inside Layout's <main>, so NotFound renders as a div: a page has one main landmark.
    if (notFound) return <NotFound as="div" />;
    if (error) return <p>{error}</p>;
    if (!design || !found) return <Spinner />;
    const { list, layout } = found;

    // Everything the sheet shows, as one plain object.
    const plan = {
        design_name: design.name,
        design_kind: SPACES[design.space]?.label ?? "",
        revision: design.version,
        generated_on: generatedOn,
        all_measured: !list.blockers.some((blocker) => blocker.reason === "measure"),
        not_ready: list.blockers.map((blocker) => blocker.message),
        rows: list.rows.map((row) => ({ id: row.id, label: row.label, length: row.length, width: row.width, thickness: row.thickness })),
        notes: list.leftOut.map((entry) => entry.message),
        sheets: layout.sheets,
        kerf: layout.kerf,
        sheet_notes: [...layout.leftOut, ...layout.notes].map((entry) => entry.message),
    };

    return (
        // No wider than a Letter page.
        <div className="mx-auto w-full max-w-204 sm:p-5">
            <div className="mb-3">
                <TextLink component={Link} to={`/designs/${id}`}>Back to the design</TextLink>
            </div>
            <CutPlanSheet plan={plan} />
        </div>
    );
}