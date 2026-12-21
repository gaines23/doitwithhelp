import { Document, Page, Path, StyleSheet, Svg, Text, View, pdf } from '@react-pdf/renderer';
import { lengthText } from '../engine';
import { STATUS_WORDS } from './shoppingRows';

// The design is drawn 816 px wide for a Letter page, which is 612 points: each size here is
// the design's in px times 0.75.
const SIDE = 42;      // left and right margin
const TOP = 39;
const BOTTOM = 33;
const FOOTER = 36;    // the room kept for the footer: its rule and two lines of text

// The looks of the PDF. This renderer can't read the app's CSS variables, so the page
// passes the theme's own values in as `colors`: { ink, muted, accent, rule }.
function sheetStyles(colors) {
    return StyleSheet.create({
        // Room at the bottom for the footer. No lineHeight here: one set on the page throws
        // the page number off the paper (a fault in the renderer, seen on 4.9.2).
        page: { paddingTop: TOP, paddingHorizontal: SIDE, paddingBottom: BOTTOM + FOOTER + 12, fontFamily: "Helvetica", fontSize: 11.25, color: colors.ink },
        small: { fontSize: 9.75, color: colors.muted },

        header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingBottom: 13.5, borderBottomWidth: 1.5, borderBottomColor: colors.ink },
        label: { fontFamily: "Helvetica-Bold", fontSize: 9, letterSpacing: 1.08, textTransform: "uppercase", color: colors.accent },
        title: { fontFamily: "Helvetica-Bold", fontSize: 30, lineHeight: 1.1, letterSpacing: -0.6, marginTop: 4 },
        subtitle: { marginTop: 4, color: colors.muted },
        headerRight: { alignItems: "flex-end" },
        mark: { flexDirection: "row", alignItems: "center", marginBottom: 4.5, paddingVertical: 3.75, paddingHorizontal: 7.5, borderWidth: 1.1, borderColor: colors.accent, borderRadius: 3 },
        markText: { marginLeft: 4.5, fontFamily: "Helvetica-Bold", fontSize: 9.75, lineHeight: 1, color: colors.accent },

        sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 18, paddingBottom: 3 },
        h2: { fontFamily: "Helvetica-Bold", fontSize: 15, lineHeight: 1.2 },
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

        // On every page, at the bottom: the note at the left, the page number at the right.
        footer: { position: "absolute", left: SIDE, right: SIDE, bottom: BOTTOM, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingTop: 10.5, borderTopWidth: 0.75, borderTopColor: colors.ink },
        note: { width: 352, fontSize: 9, color: colors.muted },
        pageNumber: { fontFamily: "Helvetica-Bold", fontSize: 9, color: colors.ink },
    });
}

// The shopping list as a Letter page: the same `sheet` object the screen shows, in the
// same order. Layout only. It works nothing out, and sizes are written by the same
// lengthText the screen uses.
function shoppingDocument(sheet, colors) {
    const styles = sheetStyles(colors);
    const count = sheet.materials.length;

    return (
        <Document title={`Shopping list, ${sheet.design_name}`}>
            <Page size="LETTER" style={styles.page}>
                <View style={styles.header}>
                    <View>
                        <Text style={styles.label}>Do It With Help</Text>
                        <Text style={styles.title}>Shopping list</Text>
                        <Text style={styles.subtitle}>{sheet.design_name} · {sheet.design_kind}</Text>
                    </View>
                    <View style={styles.headerRight}>
                        {sheet.all_measured && (
                            <View style={styles.mark}>
                                {/* The built-in font has no tick, so it is drawn. */}
                                <Svg width={10.5} height={10.5} viewBox="0 0 14 14">
                                    <Path d="M2.5 7.5 L5.5 10.5 L11.5 3.5" stroke={colors.accent} strokeWidth={2} fill="none" />
                                </Svg>
                                <Text style={styles.markText}>All dimensions measured</Text>
                            </View>
                        )}
                        <Text style={styles.small}>Revision {sheet.revision} · {sheet.generated_on}</Text>
                    </View>
                </View>

                <View style={styles.sectionHead}>
                    <Text style={styles.h2}>Materials</Text>
                    <Text style={styles.small}>{count} {count === 1 ? "thing" : "things"} to buy · tick each one off</Text>
                </View>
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
                                    <Text style={styles.small}>{lengthText(row.total_length)} in all</Text>
                                </>
                            )}
                        </View>
                    </View>
                ))}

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

                {/* fixed: on every page. */}
                <View style={styles.footer} fixed>
                    <Text style={styles.note}>
                        This list matches revision {sheet.revision} of your design. If you change the design, download a new list before you shop.
                    </Text>
                    <Text style={styles.pageNumber} render={({ pageNumber }) => `Shopping list · page ${pageNumber}`} />
                </View>
            </Page>
        </Document>
    );
}

// Makes the PDF. Resolves to it as a Blob.
export function shoppingPdf(sheet, colors) {
    return pdf(shoppingDocument(sheet, colors)).toBlob();
}

// Makes the PDF and hands it to the browser to save under `name`.
export async function downloadPdf(sheet, colors, name) {
    const url = URL.createObjectURL(await shoppingPdf(sheet, colors));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    // The browser has the file by now. Give the memory back a little later.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}