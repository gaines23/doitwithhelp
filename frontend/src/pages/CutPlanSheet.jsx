import { H1, H2, Text } from '../ui/ui';
import { lengthText } from '../engine';
import SheetHeader from './SheetHeader';
import SheetDrawing from './Editor/SheetDrawing';
import SheetCuts from './Editor/SheetCuts';
import SheetOffcuts from './Editor/SheetOffCuts';

// The cut list as a sheet of paper. Everything on it comes from `plan`, a plain object the
// page builds. The sheet works nothing out, so a PDF can show the same object.
export default function CutPlanSheet({ plan }) {
    // A design that can't have a list yet: say why, and show nothing else.
    if (plan.not_ready.length > 0) {
        return (
            <article className="bg-surface p-5">
                <H1>Cut list</H1>
                <Text>The cut list for {plan.design_name} is not ready yet.</Text>
                <ul className="list-disc pl-5">
                    {plan.not_ready.map((message) => <Text as="li" key={message}>{message}</Text>)}
                </ul>
            </article>
        );
    }

    const count = plan.rows.length;

    return (
        <article className="flex flex-col gap-6 bg-surface px-5 pt-7 pb-6 sm:px-14 sm:pt-13 sm:pb-11">
            <SheetHeader title="Cut list" sheet={plan} />

            <section aria-label="Boards and rods">
                <div className="flex items-baseline justify-between pb-1">
                    <H2 className="text-xl font-bold">Boards and rods</H2>
                    <Text small className="text-muted">
                        {count} to cut
                        <span className="hidden sm:inline"> · tick each one off</span>
                    </Text>
                </div>
                {count === 0 && <Text>Nothing to cut yet: this design has no parts.</Text>}
                {count > 0 && (
                <table className="w-full text-left">
                    <thead>
                        <tr className="border-b border-ink text-[13px] text-muted">
                            <th scope="col" className="w-9 py-2"><span className="sr-only">Cut</span></th>
                            <th scope="col" className="py-2 font-medium">Part</th>
                            <th scope="col" className="py-2 font-medium">Length</th>
                            <th scope="col" className="py-2 font-medium">Width</th>
                            {/* Every board is the same thickness today, so a phone leaves the column out. */}
                            <th scope="col" className="hidden py-2 font-medium sm:table-cell">Thickness</th>
                        </tr>
                    </thead>
                    <tbody>
                        {plan.rows.map((row) => (
                            <tr key={row.id} className="border-b border-line-strong">
                                {/* A box to tick when the piece is cut. Decoration, not a form control. */}
                                <td className="py-2.5"><span aria-hidden="true" className="block size-5 rounded-[3px] border-2 border-ink" /></td>
                                <th scope="row" className="py-2.5 font-semibold">{row.label}</th>
                                <td className="py-2.5">{lengthText(row.length)}</td>
                                <td className="py-2.5">{row.width === null ? "" : lengthText(row.width)}</td>
                                <td className="hidden py-2.5 sm:table-cell">{row.thickness === null ? "" : lengthText(row.thickness)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                )}
            </section>

            {/* A plan with no sheet can still have something to say: a board too big for one. */}
            {(plan.sheets.length > 0 || plan.sheet_notes.length > 0) && (
                <section aria-label="Sheets">
                    <div className="flex items-baseline justify-between pb-1">
                        <H2 className="text-xl font-bold">Sheets</H2>
                        <Text small className="text-muted">{plan.sheets.length} to cut up</Text>
                    </div>
                    {plan.sheets.length > 0 && (
                        <Text>
                            Measure each rip from the top edge of its piece in the drawing, and each crosscut from
                            the left end. Keep the saw cut past the mark, so the piece you measured keeps its full
                            size. The plan allows {lengthText(plan.kerf)} for each saw cut.
                        </Text>
                    )}
                    {plan.sheet_notes.length > 0 && (
                        <ul className="list-disc pt-2 pl-5">
                            {plan.sheet_notes.map((note) => <Text as="li" key={note}>{note}</Text>)}
                        </ul>
                    )}
                    {plan.sheets.map((sheet) => (
                        // break-inside-avoid: a printed page does not split one sheet's drawing from its cuts.
                        <div key={sheet.n} className="break-inside-avoid border-b border-line-strong py-4">
                            <Text className="font-semibold">
                                Sheet {sheet.n}
                                <span className="font-normal text-muted"> · {lengthText(sheet.thickness)} board, {lengthText(sheet.width).replace(" in", "")} x {lengthText(sheet.length)}</span>
                            </Text>
                            <SheetDrawing sheet={sheet} />
                            {/* No cut names this board, and the drawing is one picture to a screen reader. */}
                            {sheet.cuts.length === 0 && (
                                <Text small>No cuts: the whole sheet is {sheet.boards.map((board) => board.label).join(", ")}.</Text>
                            )}
                            <SheetCuts sheet={sheet} />
                            <SheetOffcuts sheet={sheet} />
                        </div>
                    ))}
                </section>
            )}

            {/* With no rail there is still something to say: why a section has none. */}
            {(plan.fixing?.length > 0 || plan.fixing_notes?.length > 0) && (
                <section aria-label="Fixing to the wall" className="break-inside-avoid">
                    <H2 className="pb-1 text-xl font-bold">Fixing to the wall</H2>
                    {plan.fixing?.length > 0 && (
                    <>
                    <Text>
                        Screw each rail into the studs you found. The places are measured from the left
                        wall. The rails keep the unit from tipping.
                    </Text>
                    <table className="mt-2 w-full text-left">
                        <thead>
                            <tr className="border-b border-ink text-[13px] text-muted">
                                <th scope="col" className="py-2 font-medium">Rail</th>
                                <th scope="col" className="py-2 font-medium">Screw into the stud at</th>
                            </tr>
                        </thead>
                        <tbody>
                            {plan.fixing.map((row) => (
                                <tr key={row.id} className="border-b border-line-strong">
                                    <th scope="row" className="py-2.5 font-semibold">{row.label}</th>
                                    <td className="py-2.5">{row.studs.map(lengthText).join(", ") || "No stud found yet"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </>
                    )}
                    {plan.fixing_notes?.length > 0 && (
                        <ul className="list-disc pt-2 pl-5">
                            {plan.fixing_notes.map((note) => <Text as="li" key={note}>{note}</Text>)}
                        </ul>
                    )}
                </section>
            )}

            {plan.notes.length > 0 && (
                <section aria-label="Also needed">
                    <H2 className="pb-1 text-xl font-bold">Also needed</H2>
                    <ul className="list-disc pl-5">
                        {plan.notes.map((note) => <Text as="li" key={note}>{note}</Text>)}
                    </ul>
                </section>
            )}

            <footer className="border-t border-ink pt-3">
                <Text className="max-w-118 text-xs leading-[1.45] text-muted">
                    This list matches revision {plan.revision} of your design. If you change the design, open the list again before you cut.
                </Text>
            </footer>
        </article>
    );
}