const DOC_KEYS = ["zone", "parts", "doors", "finish"];
import { addShelf, flip, moveY, removePart } from "./edits";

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
            const same = JSON.stringify(last) === JSON.stringify(pick(state.design));
            return {...state, past: same ? state.past.slice(0, -1) : state.past, group: null};
        }
        case "undo": {
            if (state.past.length === 0) return state;
            return {
                ...state,
                design: {...state.design, ...state.past[state.past.length - 1]},
                past: state.past.slice(0, -1),
                future: [pick(state.design), ...state.future],
                group: null,
            }
        }
        case "redo": {
            if (state.future.length === 0) return state;
            const [next, ...future] = state.future;
            return {
                ...state,
                design: {...state.design, ...next},
                past: [...state.past, pick(state.design)],
                future,
                group: null,
            }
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
        case "addShelf": {
            const height = state.design.zone.height?.value;
            if (!height) return state;
            const { parts, id } = addShelf(state.design.parts, action.section, height);
            return { ...edit(state, { ...state.design, parts }), selection: { kind: "part", id } };
        }
        default:
            return state;
    }
}