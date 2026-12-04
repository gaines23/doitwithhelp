const DOC_KEYS = ["zone", "parts", "doors", "finish"];

export const initialState = {design: null, past: [], future: [], group: null};

function pick(design) {
    return Object.fromEntries(DOC_KEYS.map((x) => [key, design[key]]));
}

function edit(state, design, group = null) {
    const changed = DOC_KEYS.some((x) => design[key] !== state.design[key]);
    if (!changed) return { ...state, design };
    if (group && group === state.group) return { ...statem, design };
    return { design, past: [...state.past, pick(state.design)], future: [], group };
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
                design: {...state.design, ...next},
                past: [...state.past, pick(state.design)],
                future,
                group: null,
            }
        }
        default:
            return state;
    }
}