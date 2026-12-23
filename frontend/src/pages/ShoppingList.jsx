import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button, Spinner, Text, TextLink } from '../ui/ui';
import { theme } from '../ui/theme';
import { SPACES } from '../spaces';
import { cutList, shoppingList, toolList } from '../engine';
import NotFound from './NotFound';
import { requiredToMeasure } from './Editor/tapeGroups';
import ShoppingSheet from './ShoppingSheet';
import { materialRows, pdfName, toolRows } from './shoppingRows';
import { useDesign } from './useDesign';
import { today } from './today';

// The shopping list for one design, on a page of its own: what to buy, to read in the
// store or to download.
export default function ShoppingList() {
    const { id } = useParams();
    const { design, notFound, error } = useDesign(id);
    // The clock is read once, when the page opens. The sheet is given its date and never
    // reads the clock itself.
    const [generatedOn] = useState(today);

    const [pdfState, setPdfState] = useState("idle");

    const [shop, setShop] = useState(null);
    useEffect(() => {
        if (!design) return;
        let current = true;
        cutList(design, { required: requiredToMeasure(design.space) })
            .then((list) => shoppingList(list, design.finish))
            .then((result) => {
                if (current) setShop(result);
            });
        return () => { current = false };
    }, [design]);

    // Inside Layout's <main>, so NotFound renders as a div: a page has one main landmark.
    if (notFound) return <NotFound as="div" />;
    if (error) return <p>{error}</p>;
    if (!design || !shop) return <Spinner />;

    // Everything the sheet shows, as one plain object.
    const sheet = {
        design_name: design.name,
        design_kind: SPACES[design.space]?.label ?? "",
        revision: design.version,
        generated_on: generatedOn,
        all_measured: !shop.blockers.some((blocker) => blocker.reason === "measure"),
        not_ready: shop.blockers.map((blocker) => blocker.message),
        materials: materialRows(shop.lines),
        // What has to be bought that no row covers, in the engine's words.
        notes: shop.leftOut.map((entry) => entry.message),
        tools: toolRows(toolList(design.tool_profile)),
    };

    // Makes the PDF and hands it to the browser. The PDF code is big, so it is loaded only
    // now, when the button is pressed.
    async function download() {
        setPdfState("working");
        try {
            const { downloadPdf } = await import('./ShoppingPdf');
            const { text, primary, diwh } = theme.palette;
            const colors = { ink: text.primary, muted: text.secondary, accent: primary.main, rule: diwh.borderStrong };
            await downloadPdf(sheet, colors, pdfName(sheet));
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
                {sheet.not_ready.length === 0 && (
                    <div className="my-3">
                        <Button onClick={download} disabled={pdfState === "working"}>
                            {pdfState === "working" ? "Making the PDF…" : "Download PDF"}
                        </Button>
                        {pdfState === "failed" && <Text small role="alert">The PDF could not be made. Try again.</Text>}
                    </div>
                )}
            </div>
            <ShoppingSheet sheet={sheet} />
        </div>
    );
}