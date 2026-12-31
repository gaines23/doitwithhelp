const DOC_KEYS = ["zone", "parts", "doors", "finish"];
import {
    BOARD_T, addDrawer, addRod, addShelf, dropUnbuildable, duplicate, flip, movePanel, moveY, newErrors,
    refitDepth, refitHeight, refitWidth, removePart, split,
} from "./edits";
import { obstacleBox, sections } from "../../engine";

// notice is { id, key, message } after a typed part field was put back or corrected: the
// part, the field and what to tell the user. It is cleared by the next change.
export const initialState = {design: null, past: [], future: [], group: null, selection: null, notice: null};

function pick(design) {
    return Object.fromEntries(DOC_KEYS.map((x) => [x, design[x]]));
}

// JSON text with every object's keys in order, so two documents with the same values
// compare equal however their keys were written. A reading cleared and typed again comes
// back at the end of its object, and the database reorders keys too.
function sorted(doc) {
    const inOrder = (v) => Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]));
    return JSON.stringify(doc, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? inOrder(v) : v));
}

function edit(state, design, group = null) {
    const changed = DOC_KEYS.some((x) => design[x] !== state.design[x]);
    if (!changed) return { ...state, design };
    if (group && group === state.group) return { ...state, design };
    return { ...state, design, past: [...state.past, pick(state.design)], future: [], group };
}

// A document from the history, or a saved copy, with the wall answer the design has now.
// What the walls are made of is one of the tool questions, stored with the space: it is an
// answer, not a change to the design. So it adds no undo step, and an undo, a redo or a
// restored copy leaves it as it is.
function withWall(doc, design) {
    if (doc.zone.wall === design.zone.wall) return doc;
    const zone = { ...doc.zone };
    if ("wall" in design.zone) zone.wall = design.zone.wall;
    else delete zone.wall;
    return { ...doc, zone };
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

// Whether these parts would leave the design with an error it does not have now. An edit
// that would is not made: the edit functions stop short of other parts themselves, and
// this catches what they miss.
const breaks = (state, parts) => newErrors(state.design, { ...state.design, parts }).length > 0;

// The space each obstacle keeps clear, so a new part is put beside an obstacle and not in
// it. None until the space has all three sizes.
function keepOut(zone) {
    const [W, H, D] = [zone.width?.value, zone.height?.value, zone.depth?.value];
    if (!(W && H && D)) return [];
    return (zone.obstacles ?? []).map((obstacle) => obstacleBox(obstacle, { W, H, D }));
}

// Closes a typed change to one field of a part. `last` is the design from before the typing.
// The height of a shelf or rod and the position of a panel go through the same moves as a
// drag, so they stop at the same places and take the same parts along. Any other field
// keeps what was typed unless that leaves the design with an error it did not have: then
// the part goes back to how it was.
// Returns { design, notice }: notice says why the field no longer shows what was typed,
// and is null when it does.
function typedPart(last, design, id, key) {
    const part = design.parts.find((p) => p.id === id);
    const old = last.parts.find((p) => p.id === id);
    if (!part || !old || part[key] === old[key]) return { design, notice: null };
    const height = design.zone.height?.value;
    const width = design.zone.width?.value;
    let parts = design.parts;
    if (key === "y" && height) parts = moveY(last.parts, id, part.y, height);
    else if (key === "x" && part.type === "panel" && width) parts = movePanel(last.parts, id, part.x, width);

    const [error] = newErrors({ ...design, ...last }, { ...design, parts });
    if (error) {
        const why = error.message[0].toLowerCase() + error.message.slice(1);
        return { design: { ...design, parts: last.parts }, notice: { id, key, message: `Put back. With that value, ${why}` } };
    }
    const stopped = parts.find((p) => p.id === id)[key] !== part[key];
    return { design: { ...design, parts }, notice: stopped ? { id, key, message: "Stopped where it still fits." } : null };
}

export function designReducer(state, action) {
    const next = reduce(state, action);
    // A notice about a typed value stays until the next change of any kind.
    return state.notice && next !== state && next.notice === state.notice ? { ...next, notice: null } : next;
}

function reduce(state, action) {
    switch (action.type) {
        case "loaded":
            return {...initialState, design: action.design};
        case "set":
            return edit(state, {...state.design, [action.name]: action.value}, action.group);
        case "setIn": {
            const section = {...state.design[action.section], [action.key]: action.value};
            const design = {...state.design, [action.section]: section};
            // The wall answer: saved like any change, but not an undo step. See withWall.
            if (action.section === "zone" && action.key === "wall") return { ...state, design };
            return edit(state, design, action.group);
        }
        case "commit": {
            if (!state.group) return state;
            const last = state.past[state.past.length - 1];
            let design = state.design;
            let notice = null;
            if (state.group === "zone.width") {
                // The width the parts were last fitted to: the newest one in the history. A field
                // that was emptied and left has no width, so look further back.
                const from = state.past.findLast((doc) => doc.zone.width?.value)?.zone.width.value;
                const to = design.zone.width?.value;
                if (from && to && from !== to) design = { ...design, parts: refitWidth(design.parts, from, to) };
            } else if (state.group === "zone.height" || state.group === "zone.depth") {
                // As for the width: refit from the size the parts were last fitted to. Parts
                // that can't be made to fit the new size are removed.
                const dim = state.group.slice("zone.".length);
                const fitted = state.past.findLast((doc) => doc.zone[dim]?.value);
                const from = fitted?.zone[dim].value;
                const to = design.zone[dim]?.value;
                if (from && to && from !== to) {
                    const parts = dim === "height" ? refitHeight(design.parts, from, to) : refitDepth(design.parts, to);
                    design = { ...design, parts: dropUnbuildable(fitted, { ...design, parts }) };
                }
            } else if (last) {
                const [id, key] = state.group.split(".");
                if (key) ({ design, notice } = typedPart(last, design, id, key));
            }
            // The wall answer is no part of a step, so one given while this step was open does
            // not make the step a change.
            const same = Boolean(last) && sorted(withWall(last, design)) === sorted(pick(design));
            return { ...state, design, past: same ? state.past.slice(0, -1) : state.past, group: null, notice };
        }
        case "undo": {
            if (state.past.length === 0) return state;
            return reselect({
                ...state,
                design: {...state.design, ...withWall(state.past[state.past.length - 1], state.design)},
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
                design: {...state.design, ...withWall(next, state.design)},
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
            if (parts === state.design.parts || breaks(state, parts)) return state;
            return edit(state, { ...state.design, parts }, action.group);
        }
        case "removePart": {
            const removed = removePart(state.design.parts, action.id);
            if (removed === state.design.parts) return state;
            // What the removed part held up goes with it, such as a drawer that sat on a shelf.
            const parts = dropUnbuildable(state.design, { ...state.design, parts: removed });
            // Nothing is selected afterwards, so the panel goes back to the design.
            return { ...edit(state, { ...state.design, parts }), selection: null };
        }
        case "addShelf":
        case "addRod":
        case "addDrawer": {
            const height = state.design.zone.height?.value;
            if (!height) return state;
            const add = { addShelf, addRod, addDrawer }[action.type];
            const { parts, id } = add(state.design.parts, action.section, height, keepOut(state.design.zone));
            if (parts === state.design.parts || breaks(state, parts)) return state;   // there was no room for it
            return { ...edit(state, { ...state.design, parts }), selection: { kind: "part", id } };
        }
        case "duplicate": {
            const height = state.design.zone.height?.value;
            if (!height) return state;
            const { parts, id } = duplicate(state.design.parts, action.id, height, keepOut(state.design.zone));
            if (parts === state.design.parts || breaks(state, parts)) return state;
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
            if (breaks(state, parts)) return state;
            const selection = isSection ? moved.at(-1) : s;
            return { ...edit(state, { ...state.design, parts }, action.group), selection };
        }
        case "split": {
            const height = state.design.zone.height?.value;
            if (!height) return state;
            const parts = split(state.design.parts, action.id, action.way, height);
            if (parts === state.design.parts || breaks(state, parts)) return state;
            return edit(state, { ...state.design, parts });
        }
        case "restore": {
            // The copy's wall answer is the one from when it was saved. See withWall.
            const {zone, doors, finish, parts} = withWall(action.snapshot, state.design);
            return { ...edit(state, { ...state.design, zone, doors, finish, parts }), selection: null };
        }
        case "photo":
            if (state.design?.id !== action.id) return state;
            return { ...state, design: { ...state.design, photo: action.photo } };
        default:
            return state;
    }
}