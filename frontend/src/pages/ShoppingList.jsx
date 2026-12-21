import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import * as api from '../api';
import { Button, Spinner, Text, TextLink } from '../ui/ui';
import { theme } from '../ui/theme';
import { SPACES } from '../spaces';
import { cutList, shoppingList } from '../engine';
import NotFound from './NotFound';
import { whenSaved } from './Editor/autosave';
import { requiredToMeasure } from './Editor/tapeGroups';
import ShoppingSheet from './ShoppingSheet';
import {materialRows, pdfName} from './shoppingRows';

// Today's date the US way, 12/21/2026, in the reader's own time zone.
function today() {
    const now = new Date();
    const two = (number) => String(number).padStart(2, "0");
    return `${two(now.getMonth() + 1)}/${two(now.getDate())}/${now.getFullYear()}`;
}

// The shopping list for one design, on a page of its own: what to buy, to read in the
// store or to download.
export default function ShoppingList() {
    const { id } = useParams();
    const [design, setDesign] = useState(null);
    const [notFound, setNotFound] = useState(false);
    const [error, setError] = useState("");
    // The clock is read once, when the page opens. The sheet is given its date and never
    // reads the clock itself.
    const [generatedOn] = useState(today);

    const [pdfState, setPdfState] = useState("idle");

    useEffect(() => {
        const controller = new AbortController();
        // The editor saves its last change as it closes. Load after that save, or the list
        // is made from the design as it was before it.
        whenSaved(id)
            .then(() => api.getDesign(id, controller.signal))
            .then((loaded) => setDesign(loaded))
            .catch((err) => {
                if (err.name === "AbortError") return;
                // No such design for this user, or it was deleted. Reloading won't help.
                if (err.status === 404) {
                    setNotFound(true);
                    return;
                }
                setError("Couldn't load the design. Check your connection and reload.");
            });
        return () => controller.abort();
    }, [id]);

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
            <TextLink component={Link} to={`/designs/${id}`}>Back to the design</TextLink>
            {/* Outside the sheet, so it is not part of the PDF. */}
            {sheet.not_ready.length === 0 && (
                <div className="my-3">
                    <Button onClick={download} disabled={pdfState === "working"}>
                        {pdfState === "working" ? "Making the PDF…" : "Download PDF"}
                    </Button>
                    {pdfState === "failed" && <Text small role="alert">The PDF could not be made. Try again.</Text>}
                </div>
            )}
            <ShoppingSheet sheet={sheet} />
        </div>
    );
}