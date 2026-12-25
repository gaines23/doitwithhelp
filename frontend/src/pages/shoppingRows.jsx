import { lengthText } from '../engine';
import { TOOL_OPTIONS } from '../ui/options';

// "48 in" without its unit, for a size written as "48 x 96 in".
const bare = (units) => lengthText(units).replace(" in", "");

// The stores a row's search links open. A link carries the item's words and nothing else:
// nothing about the design or the person.
const STORES = [
    { store: "Home Depot", url: (words) => `https://www.homedepot.com/s/${encodeURIComponent(words)}` },
    { store: "Lowe's", url: (words) => `https://www.lowes.com/search?searchTerm=${encodeURIComponent(words)}` },
];

// The words to search a store for, for one shopping line.
function searchWords(line) {
    if (line.what === "sheets") return `${lengthText(line.thickness)} ${line.color} board ${bare(line.width)} x ${lengthText(line.length)}`;
    if (line.what === "edge_banding") return `${line.color} edge banding ${lengthText(line.thickness)}`;
    if (line.what === "rods") return `closet rod ${line.material} ${lengthText(line.diameter)}`;
    if (line.what === "wall_screws" || line.what === "pocket_screws") return line.name;
    return `closet rod socket ${lengthText(line.diameter)}`;
}

// The engine's shopping lines as the rows the sheet shows:
//   { id, qty, unit, name, spec, lengths, total_length, unverified }
// `qty` and `unit` are the big figure and the small word under it. `spec` is a second line
// of text, or null. `lengths` and `total_length` are stored lengths, for a line bought as
// several cut pieces, or null. `unverified` marks a line whose numbers are not checked yet.
// No engine line is one today.
export function materialRows(lines) {
    return lines.map((line) => {
        const links = STORES.map(({ store, url }) => ({ store, url: url(searchWords(line)) }));
        const row = { id: line.id, spec: null, lengths: null, total_length: null, unverified: false, links };
        if (line.what === "sheets") {
            return {
                ...row,
                qty: line.count,
                unit: line.count === 1 ? "sheet" : "sheets",
                name: `${lengthText(line.thickness)} board, ${line.color}`,
                spec: `${bare(line.width)} x ${lengthText(line.length)} each`,
            };
        }
        if (line.what === "edge_banding") {
            return {
                ...row,
                qty: bare(line.length),
                unit: "inches",
                name: `Edge banding, ${line.color}`,
                spec: `For ${lengthText(line.thickness)} board`,
            };
        }
        if (line.what === "rods") {
            return {
                ...row,
                qty: line.count,
                unit: line.count === 1 ? "rod" : "rods",
                name: `Closet rod, ${line.material}, ${lengthText(line.diameter)} across`,
                lengths: line.lengths,
                total_length: line.length,
            };
        }
        if (line.what === "wall_screws") {
            return {
                ...row,
                qty: line.count,
                unit: line.count === 1 ? "screw" : "screws",
                name: line.name,
                spec: "To fix the rails to the wall studs",
            };
        }

        // Two for each rod, so never one.
        if (line.what === "pocket_screws") {
            return {
                ...row,
                qty: line.count,
                unit: line.count === 1 ? "screw" : "screws",
                name: line.name,
                spec: "To join the boards to each other",
            };
        }

        // Two for each rod, so never one: a closed one for one end and an open one for the other.
        return { ...row, qty: line.count, unit: "sockets", name: "Rod sockets", spec: `For a ${lengthText(line.diameter)} rod, one closed and one open for each rod` };
    });
}

// What a tool is called on the sheet: the tool questions' own labels. A tape measure is not
// one of the questions, so it is named here.
const TOOL_LABELS = { tape_measure: "Tape measure", ...Object.fromEntries(TOOL_OPTIONS.map((option) => [option.value, option.label])) };

// What the sheet and the PDF say for each tool status.
export const STATUS_WORDS = { have: "You have it", get: "Buy or borrow", unknown: "Not sure yet, check" };

// The engine's tool list as the rows the sheet shows: { id, name, status }, where status
// is "have", "get" or "unknown".
export function toolRows(list) {
    return list.map(({ tool, status }) => ({ id: tool, name: TOOL_LABELS[tool], status }));
}

// A PDF's file name: "closet-test-shopping-list-rev194.pdf". Lower case, and anything that
// is not a letter or a digit becomes a hyphen. `kind` says which list: "shopping-list" or
// "cut-list".
export function pdfName(sheet, kind = "shopping-list") {
    const name = sheet.design_name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return `${name || "design"}-${kind}-rev${sheet.revision}.pdf`;
}