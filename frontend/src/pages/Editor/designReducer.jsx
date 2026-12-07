const DOC_KEYS = ["zone", "parts", "doors", "finish"];
import { BOARD_T, addDrawer, addRod, addShelf, duplicate, flip, movePanel, moveY, refitWidth, removePart, split } from "./edits";
import { sections } from "../../engine";

export const initialState = {design: null, past: [], future: [], group: null, selection: null};

function pick(design) {
    return Object.fromEntries(DOC_KEYS.map((x) => [x, design[x]]));
}

function edit(state, design, group = null) {
    const changed = DOC_KEYS.some((x) => design[x] !== state.design[x]);
    if (!changed) return { ...state, design };
    if (group && group === state.group) return { ...state, design };
    return { ...state, design, past: [...state.past, pick(state.design)], future: [], group };
}

// A selected section is stored by its edges, and an undo or a redo can move the panels
// under it. Selects the section that is now where its middle was, or nothing.
function reselect(state) {
    const s = state.selection;
    if (s?.kind !== "section") return state;
    const width = state.design.zone.width?.value;
    const middle = (s.x0 + s.x1) / 2;
    const now = width
        ? sections(state.design.parts, width, BOARD_T).find((bay) => bay.x0 <= middle && middle <= bay.x1)
        : null;
    if (now && now.x0 === s.x0 && now.x1 === s.x1) return state;
    return { ...state, selection: now ? { kind: "section", x0: now.x0, x1: now.x1 } : null };
}

export function designReducer(state, action) {
    switch (action.type) {
        case "loaded":
            return {...initialState, design: action.design};
        case "set":
            return edit(state, {...state.design, [action.name]: action.value}, action.group);
        case "setIn": {
            const section = {...state.design[action.section], [action.key]: action.value};
            return edit(state, {...state.design, [action.section]: section}, action.group);
        }
        case "commit": {
            if (!state.group) return state;
            const last = state.past[state.past.length - 1];
            let design = state.design;
            if (state.group === "zone.width") {
                // The width the parts were last fitted to: the newest one in the history. A field
                // that was emptied and left has no width, so look further back.
                const from = state.past.findLast((doc) => doc.zone.width?.value)?.zone.width.value;
                const to = design.zone.width?.value;
                if (from && to && from !== to) design = { ...design, parts: refitWidth(design.parts, from, to) };
            }
            const same = JSON.stringify(last) === JSON.stringify(pick(design));
            return { ...state, design, past: same ? state.past.slice(0, -1) : state.past, group: null };
        }
        case "undo": {
            if (state.past.length === 0) return state;
            return reselect({
                ...state,
                design: {...state.design, ...state.past[state.past.length - 1]},
                past: state.past.slice(0, -1),
                future: [pick(state.design), ...state.future],
                group: null,
            });
        }
        case "redo": {
            if (state.future.length === 0) return state;
            const [next, ...future] = state.future;
            return reselect({
                ...state,
                design: {...state.design, ...next},
                past: [...state.past, pick(state.design)],
                future,
                group: null,
            });
        }
        case "flip": {
            const width = state.design.zone.width?.value;
            // Nothing to mirror: without this, an empty design would get an undo step that does nothing.
            if (!width || state.design.parts.length === 0) return state;
            return edit(state, { ...state.design, parts: flip(state.design.parts, width) });
        }
        case "select":
             return { ...designReducer(state, { type: "commit" }), selection: action.selection };
        case "updatePart": {
            // No such part: without this, a stale id would add an undo step that does nothing.
            if (!state.design.parts.some((part) => part.id === action.id)) return state;
            const parts = state.design.parts.map((part) => (
                part.id === action.id ? { ...part, ...action.changes } : part
            ));
            return edit(state, { ...state.design, parts }, action.group);
        }
        case "moveY": {
            const height = state.design.zone.height?.value;
            if (!height) return state;
            const parts = moveY(state.design.parts, action.id, action.y, height);
            return edit(state, { ...state.design, parts }, action.group);
        }
        case "removePart": {
            const parts = removePart(state.design.parts, action.id);
            if (parts === state.design.parts) return state;
            // Nothing is selected afterwards, so the panel goes back to the design.
            return { ...edit(state, { ...state.design, parts }), selection: null };
        }
        case "addShelf":
        case "addRod":
        case "addDrawer": {
            const height = state.design.zone.height?.value;
            if (!height) return state;
            const add = { addShelf, addRod, addDrawer }[action.type];
            const { parts, id } = add(state.design.parts, action.section, height);
            if (parts === state.design.parts) return state;   // there was no room for it
            return { ...edit(state, { ...state.design, parts }), selection: { kind: "part", id } };
        }
        case "duplicate": {
            const height = state.design.zone.height?.value;
            if (!height) return state;
            const { parts, id } = duplicate(state.design.parts, action.id, height);
            if (parts === state.design.parts) return state;
            return { ...edit(state, { ...state.design, parts }), selection: { kind: "part", id } };
        }
        case "movePanel": {
            const width = state.design.zone.width?.value;
            if (!width) return state;
            const s = state.selection;
            const isSection = s?.kind === "section";
            const list = isSection ? [...state.design.parts, s] : state.design.parts;
            const moved = movePanel(list, action.id, action.x, width);
            if (moved === list) return state;
            const parts = isSection ? moved.slice(0, -1) : moved;
            const selection = isSection ? moved.at(-1) : s;
            return { ...edit(state, { ...state.design, parts }, action.group), selection };
        }
        case "split": {
            const height = state.design.zone.height?.value;
            if (!height) return state;
            const parts = split(state.design.parts, action.id, action.way, height);
            return edit(state, { ...state.design, parts });
        }
        case "restore": {
            const {zone, doors, finish, parts} = action.snapshot;
            return { ...edit(state, { ...state.design, zone, doors, finish, parts }), selection: null };
        }
        default:
            return state;
    }
}