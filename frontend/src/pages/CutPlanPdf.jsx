import { Document, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import { lengthText } from '../engine';
import { cutTexts, offcutTexts } from './Editor/cutText';
import { CONTENT, baseStyles, pdfFooter, pdfHeader, savePdf } from './pdfParts';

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
                <View style={styles.tableHead}>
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

                {plan.sheets.length > 0 && (
                    <>
                        <View style={styles.sectionHead} wrap={false}>
                            <Text style={styles.h2}>Sheets</Text>
                            <Text style={styles.small}>{plan.sheets.length} to cut up</Text>
                        </View>
                        <Text style={styles.text}>
                            Measure each rip from the top edge of its piece in the drawing, and each crosscut from the left end. Keep the saw cut past the mark, so the piece you measured keeps its full size. The plan allows {lengthText(plan.kerf)} for each saw cut.
                        </Text>
                        {plan.sheet_notes.map((note) => <Text key={note} style={styles.bullet}>· {note}</Text>)}
                        {plan.sheets.map((sheet) => (
                            // wrap={false}: a sheet's drawing, cuts and leftovers stay on one page.
                            <View key={sheet.n} style={styles.sheetBlock} wrap={false}>
                                <Text style={styles.sheetTitle}>
                                    Sheet {sheet.n}
                                    <Text style={styles.sheetSize}> · {lengthText(sheet.thickness)} board, {lengthText(sheet.width).replace(" in", "")} x {lengthText(sheet.length)}</Text>
                                </Text>
                                {sheetDrawing(sheet, styles)}
                                {cutTexts(sheet).map((text, index) => <Text key={index} style={styles.cut}>{index + 1}. {text}</Text>)}
                                {sheet.offcuts.length > 0 && <Text style={[styles.small, { marginTop: 4 }]}>Left over: {offcutTexts(sheet).join(", ")}</Text>}
                            </View>
                        ))}
                    </>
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