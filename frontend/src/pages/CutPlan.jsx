import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button, Spinner, Text, TextLink } from '../ui/ui';
import { theme } from '../ui/theme';
import { SPACES } from '../spaces';
import { cutList, sheetPlan, wallMount } from '../engine';
import NotFound from './NotFound';
import { requiredToMeasure } from './Editor/tapeGroups';
import CutPlanSheet from './CutPlanSheet';
import { pdfName } from './shoppingRows';
import { fixingRows } from './fixingRows';
import { useDesign } from './useDesign';
import { today } from './today';

// The cut list for one design, on a page of its own: every board and rod at the size to cut
// it, to read at the saw or to download.
export default function CutPlan() {
    const { id } = useParams();
    const { design, notFound, error } = useDesign(id);
    // The clock is read once, when the page opens. The sheet is given its date and never
    // reads the clock itself.
    const [generatedOn] = useState(today);
    // The download button: "idle", "working" while the PDF is made, or "failed".
    const [pdfState, setPdfState] = useState("idle");

    // The cut list and its sheet plan, worked out from the design once it has loaded. Both
    // engine calls are async. `current` drops an answer that arrives after another design
    // has loaded.
    const [found, setFound] = useState(null);
    useEffect(() => {
        if (!design) return;
        let current = true;
        cutList(design, { required: requiredToMeasure(design.space) })
            .then(async (list) => ({ list, layout: await sheetPlan(list.rows), mount: await wallMount(design) }))
            .then((result) => {
                if (current) setFound(result);
            });
        return () => { current = false };
    }, [design]);

    // Inside Layout's <main>, so NotFound renders as a div: a page has one main landmark.
    if (notFound) return <NotFound as="div" />;
    if (error) return <p>{error}</p>;
    if (!design || !found) return <Spinner />;
    const { list, layout, mount } = found;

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
        // Which studs each rail is screwed into, and what the engine has to say about them.
        // None for a design with no list: its rails are no rows either. And no notes for a
        // design with no parts, which has no sections to speak of.
        fixing: list.ready ? fixingRows(mount) : [],
        fixing_notes: list.ready && design.parts.length > 0 ? mount.notes.map((note) => note.message) : [],
        // The sheet plan as the engine gives it: each sheet with its boards, cuts and offcuts.
        sheets: layout.sheets,
        kerf: layout.kerf,
        // What the plan says beside its sheets. With no sheet to cut up, the note that rods are
        // not cut from one says nothing, so it is left out, as it is in the editor.
        sheet_notes: [...layout.leftOut, ...layout.notes]
            .filter((entry) => layout.sheets.length > 0 || entry.what !== "rods")
            .map((entry) => entry.message),
    };

    // Makes the PDF and hands it to the browser. The PDF code is big, so it is loaded only
    // now, when the button is pressed.
    async function download() {
        setPdfState("working");
        try {
            const { downloadPdf } = await import('./CutPlanPdf');
            const { text, primary, background, diwh } = theme.palette;
            const colors = { ink: text.primary, muted: text.secondary, accent: primary.main, rule: diwh.borderStrong, canvas: diwh.canvas, paper: background.paper };
            await downloadPdf(plan, colors, pdfName(plan, "cut-list"));
            setPdfState("idle");
        } catch (problem) {
            console.error(problem);
            setPdfState("failed");
        }
    }

    return (
        // No wider than a Letter page.
        <div className="mx-auto w-full max-w-204 sm:p-5">
            <div className="flex">
                <span className="w-max h-max my-auto mr-auto">
                    <TextLink component={Link} to={`/designs/${id}`}>Back to the design</TextLink>
                </span>
                {/* Outside the sheet, so it is not part of the PDF. */}
                {plan.not_ready.length === 0 ? (
                    <div className="my-3">
                        <Button onClick={download} disabled={pdfState === "working"}>
                            {pdfState === "working" ? "Making the PDF…" : "Download PDF"}
                        </Button>
                        {pdfState === "failed" && <Text small role="alert">The PDF could not be made. Try again.</Text>}
                    </div>
                ) : <div className="mb-3" />}
            </div>
            <CutPlanSheet plan={plan} />
        </div>
    );
}