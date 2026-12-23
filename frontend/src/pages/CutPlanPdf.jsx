import { Document, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import { lengthText } from '../engine';
import { cutTexts, offcutTexts } from './Editor/cutText';
import { CONTENT, baseStyles, pdfFooter, pdfHeader, savePdf } from './pdfParts';

// A sheet with this many cuts or fewer is kept whole on one page. Most layouts the app makes
// are within it. A small closet's one sheet can go past it now that it has rails, and so can
// a hand-built design: then the cuts run on to the next page.
const WHOLE_CUTS = 14;

// The looks only the cut list's PDF has. `colors` also holds `canvas` and `paper`, for the
// sheet and the boards in a drawing.
function planStyles(colors) {
    return StyleSheet.create({
        tableHead: { flexDirection: "row", paddingVertical: 5, borderBottomWidth: 0.75, borderBottomColor: colors.ink, fontSize: 9.75, color: colors.muted },
        tableRow: { flexDirection: "row", alignItems: "center", paddingVertical: 6, borderBottomWidth: 0.75, borderBottomColor: colors.rule },
        boxCell: { width: 27 },
        box: { width: 13.5, height: 13.5, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 2.25 },
        partCell: { width: 162, fontFamily: "Helvetica-Bold" },
        sizeCell: { width: 113 },

        text: { marginTop: 3 },
        bullet: { marginTop: 3, paddingLeft: 9 },
        sheetBlock: { paddingVertical: 12, borderBottomWidth: 0.75, borderBottomColor: colors.rule },
        sheetTitle: { fontFamily: "Helvetica-Bold" },
        sheetSize: { fontFamily: "Helvetica", color: colors.muted },
        drawing: { position: "relative", marginTop: 5, marginBottom: 6, backgroundColor: colors.canvas, borderWidth: 0.75, borderColor: colors.muted },
        board: { position: "absolute", alignItems: "center", justifyContent: "center", backgroundColor: colors.paper, borderWidth: 0.75, borderColor: colors.muted },
        boardName: { fontSize: 10 },
        cut: { fontSize: 9.75, marginTop: 1.5 },
    });
}

// One sheet drawn to scale across the page's width: the sheet, and each board where it is
// cut from. A board's name shows when the board is big enough to hold it.
function sheetDrawing(sheet, styles) {
    const scale = CONTENT / sheet.length;
    const fits = (board) => board.width * scale >= 13 && board.length * scale >= board.label.length * 5.5;

    return (
        <View style={[styles.drawing, { width: CONTENT, height: sheet.width * scale }]}>
            {sheet.boards.map((board) => (
                <View key={board.row} style={[styles.board, { left: board.x * scale, top: board.y * scale, width: board.length * scale, height: board.width * scale }]}>
                    {fits(board) && <Text style={styles.boardName}>{board.label}</Text>}
                </View>
            ))}
        </View>
    );
}

// The cut list as Letter pages: the same `plan` object the screen shows, in the same order.
// Layout only. It works nothing out, and the cuts are worded by the same code as the screen.
function cutPlanDocument(plan, colors) {
    const styles = { ...baseStyles(colors), ...planStyles(colors) };
    const count = plan.rows.length;

    return (
        <Document title={`Cut list, ${plan.design_name}`}>
            <Page size="LETTER" style={styles.page}>
                {pdfHeader("Cut list", plan, styles, colors)}

                <View style={styles.sectionHead}>
                    <Text style={styles.h2}>Boards and rods</Text>
                    <Text style={styles.small}>{count} to cut · tick each one off</Text>
                </View>
                {count === 0 && <Text style={styles.text}>Nothing to cut yet: this design has no parts.</Text>}
                <View style={[styles.tableHead, count === 0 && { display: "none" }]}>
                    <Text style={styles.boxCell} />
                    <Text style={[styles.partCell, { fontFamily: "Helvetica" }]}>Part</Text>
                    <Text style={styles.sizeCell}>Length</Text>
                    <Text style={styles.sizeCell}>Width</Text>
                    <Text style={styles.sizeCell}>Thickness</Text>
                </View>
                {plan.rows.map((row) => (
                    // wrap={false}: a row is never split across two pages.
                    <View key={row.id} style={styles.tableRow} wrap={false}>
                        <View style={styles.boxCell}><View style={styles.box} /></View>
                        <Text style={styles.partCell}>{row.label}</Text>
                        <Text style={styles.sizeCell}>{lengthText(row.length)}</Text>
                        <Text style={styles.sizeCell}>{row.width === null ? "" : lengthText(row.width)}</Text>
                        <Text style={styles.sizeCell}>{row.thickness === null ? "" : lengthText(row.thickness)}</Text>
                    </View>
                ))}

                {/* A plan with no sheet can still have something to say: a board too big for one. */}
                {plan.sheets.length === 0 && plan.sheet_notes.length > 0 && (
                    <View wrap={false}>
                        <View style={styles.sectionHead}>
                            <Text style={styles.h2}>Sheets</Text>
                            <Text style={styles.small}>0 to cut up</Text>
                        </View>
                        {plan.sheet_notes.map((note) => <Text key={note} style={styles.bullet}>· {note}</Text>)}
                    </View>
                )}
                {plan.sheets.map((sheet, index) => {
                    const texts = cutTexts(sheet);
                    // A sheet with few cuts stays whole on one page. One with more keeps its drawing
                    // whole and lets its cuts run on to the next page: kept whole it would be taller
                    // than a page, and its last cuts would be lost off the paper.
                    const whole = texts.length <= WHOLE_CUTS;

                    return (
                        <View key={sheet.n} style={styles.sheetBlock} wrap={!whole}>
                            {/* The section's heading and how to measure go with the first drawing, so
                                the heading is never left alone at the foot of a page. */}
                            <View wrap={false}>
                                {index === 0 && (
                                    <>
                                        <View style={styles.sectionHead}>
                                            <Text style={styles.h2}>Sheets</Text>
                                            <Text style={styles.small}>{plan.sheets.length} to cut up</Text>
                                        </View>
                                        <Text style={styles.text}>
                                            Measure each rip from the top edge of its piece in the drawing, and each crosscut from the left end. Keep the saw cut past the mark, so the piece you measured keeps its full size. The plan allows {lengthText(plan.kerf)} for each saw cut.
                                        </Text>
                                        {plan.sheet_notes.map((note) => <Text key={note} style={styles.bullet}>· {note}</Text>)}
                                    </>
                                )}
                                <Text style={[styles.sheetTitle, index === 0 && { marginTop: 12 }]}>
                                    Sheet {sheet.n}
                                    <Text style={styles.sheetSize}> · {lengthText(sheet.thickness)} board, {lengthText(sheet.width).replace(" in", "")} x {lengthText(sheet.length)}</Text>
                                </Text>
                                {sheetDrawing(sheet, styles)}
                                {texts.length === 0 && <Text style={styles.cut}>No cuts: the whole sheet is {sheet.boards.map((board) => board.label).join(", ")}.</Text>}
                            </View>
                            {texts.map((text, cut) => <Text key={cut} style={styles.cut} wrap={false}>{cut + 1}. {text}</Text>)}
                            {sheet.offcuts.length > 0 && <Text style={[styles.small, { marginTop: 4 }]}>Left over: {offcutTexts(sheet).join(", ")}</Text>}
                        </View>
                    );
                })}

                {/* With no rail there is still something to say: why a section has none. */}
                {(plan.fixing?.length > 0 || plan.fixing_notes?.length > 0) && (
                    <View wrap={false}>
                        <View style={styles.sectionHead}>
                            <Text style={styles.h2}>Fixing to the wall</Text>
                        </View>
                        {plan.fixing?.length > 0 && (
                            <>
                                <Text style={styles.text}>
                                    Screw each rail into the studs you found. The places are measured from the left wall. The rails keep the unit from tipping.
                                </Text>
                                <View style={styles.tableHead}>
                                    <Text style={[styles.partCell, { fontFamily: "Helvetica" }]}>Rail</Text>
                                    <Text>Screw into the stud at</Text>
                                </View>
                                {plan.fixing.map((row) => (
                                    <View key={row.id} style={styles.tableRow}>
                                        <Text style={styles.partCell}>{row.label}</Text>
                                        <Text>{row.studs.map(lengthText).join(", ") || "No stud found yet"}</Text>
                                    </View>
                                ))}
                            </>
                        )}
                        {(plan.fixing_notes ?? []).map((note) => <Text key={note} style={styles.bullet}>· {note}</Text>)}
                    </View>
                )}

                {plan.notes.length > 0 && (
                    <View wrap={false}>
                        <View style={styles.sectionHead}>
                            <Text style={styles.h2}>Also needed</Text>
                        </View>
                        {plan.notes.map((note) => <Text key={note} style={styles.bullet}>· {note}</Text>)}
                    </View>
                )}

                {pdfFooter("Cut list", `This list matches revision ${plan.revision} of your design. If you change the design, download a new list before you cut.`, styles)}
            </Page>
        </Document>
    );
}

// Makes the PDF. Resolves to it as a Blob.
export function cutPlanPdf(plan, colors) {
    return pdf(cutPlanDocument(plan, colors)).toBlob();
}

// Makes the PDF and hands it to the browser to save under `name`.
export function downloadPdf(plan, colors, name) {
    return savePdf(cutPlanDocument(plan, colors), name);
}