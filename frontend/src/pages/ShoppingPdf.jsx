import { Document, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import { lengthText } from '../engine';
import { STATUS_WORDS } from './shoppingRows';
import { baseStyles, pdfFooter, pdfHeader, savePdf } from './pdfParts';

// The looks only the shopping list's PDF has. The page, the header, the section headings
// and the footer are the shared ones in pdfParts. Each size is the design's in px times 0.75.
function sheetStyles(colors) {
    return StyleSheet.create({
        row: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 12, borderBottomWidth: 0.75, borderBottomColor: colors.rule },
        box: { width: 18, height: 18, marginTop: 3, marginRight: 13.5, borderWidth: 1.5, borderColor: colors.ink, borderRadius: 2.25 },
        qty: { width: 81 + 13.5 },
        qtyText: { fontFamily: "Helvetica-Bold", fontSize: 22.5, lineHeight: 1 },
        unit: { marginTop: 1.5, fontSize: 9.75, color: colors.muted },
        main: { flex: 1 },
        nameLine: { flexDirection: "row", alignItems: "center" },
        name: { fontFamily: "Helvetica-Bold", fontSize: 14.25, lineHeight: 1.25 },
        spec: { marginTop: 3.75 },
        tags: { flexDirection: "row", flexWrap: "wrap", marginTop: 6 },
        tag: { marginRight: 6, marginBottom: 4.5, paddingVertical: 3, paddingHorizontal: 7.5, borderWidth: 1.1, borderColor: colors.ink, borderRadius: 3, fontFamily: "Helvetica-Bold", fontSize: 11.25, lineHeight: 1.2 },
        unverified: { marginLeft: 6, paddingHorizontal: 4, borderWidth: 1.1, borderColor: colors.ink, borderRadius: 3, fontSize: 9, lineHeight: 1.3 },

        // Two columns: each tool's row is a little under half the width.
        toolGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
        toolRow: { width: "48%", flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6.75, borderBottomWidth: 0.75, borderBottomColor: colors.rule },
        toolName: { fontSize: 12 },
        toolNameBold: { fontFamily: "Helvetica-Bold", fontSize: 12 },
        have: { fontSize: 9.75, color: colors.muted },
        get: { paddingVertical: 2.25, paddingHorizontal: 6, borderWidth: 1.1, borderColor: colors.ink, borderRadius: 3, fontFamily: "Helvetica-Bold", fontSize: 9.75 },
        unknown: { paddingVertical: 2.25, paddingHorizontal: 6, borderWidth: 1.1, borderStyle: "dashed", borderColor: colors.ink, borderRadius: 3, fontFamily: "Helvetica-Bold", fontSize: 9.75 },
    });
}

// The shopping list as a Letter page: the same `sheet` object the screen shows, in the
// same order. Layout only. It works nothing out, and sizes are written by the same
// lengthText the screen uses.
function shoppingDocument(sheet, colors) {
    const styles = { ...baseStyles(colors), ...sheetStyles(colors) };
    const count = sheet.materials.length;

    return (
        <Document title={`Shopping list, ${sheet.design_name}`}>
            <Page size="LETTER" style={styles.page}>
                {pdfHeader("Shopping list", sheet, styles, colors)}

                <View style={styles.sectionHead}>
                    <Text style={styles.h2}>Materials</Text>
                    <Text style={styles.small}>{count} {count === 1 ? "thing" : "things"} to buy · tick each one off</Text>
                </View>
                {count === 0 && <Text style={{ marginTop: 3 }}>Nothing to buy yet.</Text>}
                {sheet.materials.map((row) => (
                    // wrap={false}: a row moves to the next page whole and is never split.
                    <View key={row.id} style={styles.row} wrap={false}>
                        <View style={styles.box} />
                        <View style={styles.qty}>
                            <Text style={styles.qtyText}>{String(row.qty)}</Text>
                            <Text style={styles.unit}>{row.unit}</Text>
                        </View>
                        <View style={styles.main}>
                            <View style={styles.nameLine}>
                                <Text style={styles.name}>{row.name}</Text>
                                {row.unverified && <Text style={styles.unverified}>Unverified</Text>}
                            </View>
                            {row.spec && <Text style={styles.spec}>{row.spec}</Text>}
                            {row.lengths && (
                                <>
                                    <View style={styles.tags}>
                                        {row.lengths.map((length, index) => (
                                            <Text key={index} style={styles.tag}>{lengthText(length)}</Text>
                                        ))}
                                    </View>
                                    <Text style={styles.small}>{lengthText(row.total_length)} altogether</Text>
                                </>
                            )}
                        </View>
                    </View>
                ))}

                {sheet.notes?.length > 0 && (
                    // wrap={false}: the heading and its lines stay on one page.
                    <View wrap={false}>
                        <View style={styles.sectionHead}>
                            <Text style={styles.h2}>Not in this list</Text>
                        </View>
                        {sheet.notes.map((note) => <Text key={note} style={{ marginTop: 3, paddingLeft: 9 }}>· {note}</Text>)}
                    </View>
                )}

                {sheet.tools?.length > 0 && (
                    // wrap={false}: the heading and its tools stay on one page.
                    <View wrap={false}>
                        <View style={styles.sectionHead}>
                            <Text style={styles.h2}>Tools for this build</Text>
                            <Text style={styles.small}>From your tool answers</Text>
                        </View>
                        <View style={styles.toolGrid}>
                            {sheet.tools.map((tool) => (
                                <View key={tool.id} style={styles.toolRow}>
                                    <Text style={tool.status === "have" ? styles.toolName : styles.toolNameBold}>{tool.name}</Text>
                                    <Text style={styles[tool.status]}>{STATUS_WORDS[tool.status]}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {pdfFooter("Shopping list", `This list matches revision ${sheet.revision} of your design. If you change the design, download a new list before you shop.`, styles)}
            </Page>
        </Document>
    );
}

// Makes the PDF. Resolves to it as a Blob.
export function shoppingPdf(sheet, colors) {
    return pdf(shoppingDocument(sheet, colors)).toBlob();
}

// Makes the PDF and hands it to the browser to save under `name`.
export function downloadPdf(sheet, colors, name) {
    return savePdf(shoppingDocument(sheet, colors), name);
}
