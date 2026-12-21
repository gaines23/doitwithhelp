import { Path, StyleSheet, Svg, Text, View, pdf } from '@react-pdf/renderer';

// The parts every sheet's PDF shares. The design is drawn 816 px wide for a Letter page,
// which is 612 points: each size here is the design's in px times 0.75.
export const SIDE = 42;       // left and right margin
// The width between the side margins.
export const CONTENT = 612 - 2 * SIDE;
const TOP = 39;
const BOTTOM = 33;
const FOOTER = 36;            // the room kept for the footer: its rule and two lines of text

// The styles the shared parts use. This renderer can't read the app's CSS variables, so a
// page passes the theme's own values in as `colors`: { ink, muted, accent, rule, ... }.
export function baseStyles(colors) {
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

        // On every page, at the bottom: the note at the left, the page number at the right.
        footer: { position: "absolute", left: SIDE, right: SIDE, bottom: BOTTOM, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingTop: 10.5, borderTopWidth: 0.75, borderTopColor: colors.ink },
        note: { width: 352, fontSize: 9, color: colors.muted },
        pageNumber: { fontFamily: "Helvetica-Bold", fontSize: 9, color: colors.ink },
    });
}

// The top of a sheet: the app's name, the title, the design, the measured mark and the
// revision. `sheet` holds design_name, design_kind, revision, generated_on and all_measured.
export function pdfHeader(title, sheet, styles, colors) {
    return (
        <View style={styles.header}>
            <View>
                <Text style={styles.label}>Do It With Help</Text>
                <Text style={styles.title}>{title}</Text>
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
    );
}

// The bottom of every page: `note` at the left and "<title> · page N" at the right.
export function pdfFooter(title, note, styles) {
    return (
        // fixed: on every page.
        <View style={styles.footer} fixed>
            <Text style={styles.note}>{note}</Text>
            <Text style={styles.pageNumber} render={({ pageNumber }) => `${title} · page ${pageNumber}`} />
        </View>
    );
}

// Makes the PDF of a document and hands it to the browser to save under `name`.
export async function savePdf(document, name) {
    const url = URL.createObjectURL(await pdf(document).toBlob());
    const link = window.document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    // The browser has the file by now. Give the memory back a little later.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}