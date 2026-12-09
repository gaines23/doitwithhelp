export const NEXT_STEP = {
    design: {"name": "Design", "desc": "Next: tell us your tools and get your cut list and shopping list."},
    tools: {"name": "Tools & Materials", "desc": "Next: follow the step-by-step 3D build."},
    instructions: {"name": "Instructions", "desc": ""},  // last step: nothing comes next
};

export const STEP_ORDER = Object.keys(NEXT_STEP);

export function nextStep(step) {
    const i = STEP_ORDER.indexOf(step);
    return i === -1 ? null : STEP_ORDER[i + 1] ?? null;  // null on the last step or an unknown value
}
