import { useEffect, useMemo, useReducer, useState } from 'react'
import { useOutletContext, useParams } from 'react-router'
import * as api from '../../api'
import { Spinner } from '../../ui/ui';
import NotFound from '../NotFound';
import { useAutosave, whenSaved } from './autosave';
import Editor from './Editor';
import SelectedPart from './Panels/SelectedPart';
import Scene from '../../scene/Scene';
import { designReducer, initialState } from './designReducer';
import { buildProblems, canBuild, sections, unmeasured } from '../../engine';
import { BOARD_T } from './edits';
import Snapshots from './Snapshots';
import Problems from './Problems';
import Changes from './Changes';
import CutList from './CutList';
import StepBar from './StepBar';
import { pathLabel, requiredToMeasure } from './tapeGroups';
import Tools from './Tools';
import WallFixing from './WallFixing';
import PhotoView from './PhotoView';

// The editor page. Loads one design, autosaves it, and shares it between the
// editor panel and the design view, so both always read the same design.
export default function EditorLayout() {
    const { id } = useParams();
    const [error, setError] = useState("");
    const [notFound, setNotFound] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const { setDesigns, addNotice } = useOutletContext();
    const [state, dispatch] = useReducer(designReducer, initialState);
    const { design } = state;
    const [measuring, setMeasuring] = useState(null);

    // The buildability check. zone and parts are new objects after every edit, so this runs
    // once per edit. It sits above the early returns below: a hook can't come after a return.
    const zone = design?.zone;
    const parts = design?.parts;
    const doors = design?.doors;
    // The tool answers too: once all three questions are answered, drawers the answers do
    // not cover get a warning.
    const profile = design?.tool_profile;
    const problems = useMemo(
        () => (zone && parts ? buildProblems({ zone, parts, doors, tool_profile: profile }) : []),
        [zone, parts, doors, profile],
    );

    // The parts the check has something to say about: id -> "error" or "warning". An error wins.
    const flagged = useMemo(() => {
        const map = new Map();
        for (const problem of problems) {
            for (const id of problem.parts) {
                if (map.get(id) !== "error") map.set(id, problem.severity);
            }
        }
        return map;
    }, [problems]);

    // Keep Layout's list in step with the server: swap in the saved copy and move it to
    // the top, matching the list endpoint's newest-first (-updated_on) order.
    // A save that fails after the editor has closed gets a message from Layout, at the top of
    // whichever page is open by then. "May not": a request can fail on its way back after
    // the server has saved it.
    const saveStatus = useAutosave(
        design,
        (saved) => {
            setDesigns((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
        },
        // trim(): the server trims names, so this matches the name in the side menu.
        (saved) => addNotice(`Your last change to ${saved.name.trim()} may not have saved. Open it to check.`),
    );

    useEffect(() => {
        const controller = new AbortController();
        // Leaving a design saves its last edit, and that save can still be running when the
        // design opens again. Load after it, or the editor gets the version from before it.
        whenSaved(id)
            .then(() => api.getDesign(id, controller.signal))
            .then((list) => {
                dispatch({type: "loaded", design: list || null});
                setIsLoading(false);
            })
            .catch((err) => {
                if (err.name === "AbortError") return;
                // No such design for this user, or it was deleted. Reloading won't help.
                if (err.status === 404) {
                    setNotFound(true);
                    return;
                }
                setError("Couldn't load your designs. Check your connection and reload");
            });
        return () => controller.abort();
    }, [id]);

    // update singular values
    function handleChange(e) {
        const { name, value } = e.target;
        dispatch({type: "set", name, value});
    }

    async function saveCorners(corners) {
        const designId = design.id;
        const photo = await api.savePhotoCorners(designId, corners);
        dispatch({ type: "photo", id: designId, photo });
    }

    // update nested JSON values
    function updateIn(section, key, value, group) {
        dispatch({type: "setIn", section, key, value, group});
    }

    // Inside Layout's <main>, so NotFound renders as a div: a page has one main landmark.
    if (notFound) return <NotFound as="div" />;
    if (error) return <p>{error}</p>;
    if (!design || isLoading) return <Spinner />;

    const { width, height, depth } = design.zone;
    const hasSize = Boolean(width?.value && height?.value && depth?.value);

    // What is still to do before the design can go on to Tools & Materials: everything
    // measured with a tape, and no errors from the check. "" when nothing is.
    const toMeasure = unmeasured(design.zone, requiredToMeasure(design.space))
        .map((path) => pathLabel(path, design.zone.obstacles));
    // The bar's line has room for two lines of text: every name when they fit in that, or
    // the first name and how many more.
    const left = toMeasure.length < 2 || toMeasure.join(", ").length <= 45
        ? toMeasure.join(", ")
        : `${toMeasure[0]} and ${toMeasure.length - 1} more`;
    const buildable = canBuild(problems);
    let blocked = "";
    if (toMeasure.length > 0 && !buildable) blocked = "Still to do: measure the space with a tape and fix the problems.";
    else if (toMeasure.length > 0) blocked = `Still to measure: ${left}.`;
    else if (!buildable) blocked = "Still to do: fix the problems in the design.";

    const { selection } = state;
    const part = selection?.kind === "part" ? design.parts.find((p) => p.id === selection.id) : null;
    // A selected part that no longer exists (after an undo, say) shows the editor panel.
    const showSelected = selection?.kind === "section" || Boolean(part);

    const bays = sections(design.parts, width?.value, BOARD_T);
    const section = selection?.kind === "section" ? selection
        : part && "x0" in part ? bays.find((s) => part.x0 >= s.x0 && part.x1 <= s.x1)
        : null;

    return (
        // Fills the viewport minus Layout's p-4 (1rem top and bottom), and under md also minus
        // Layout's 3.5rem top bar, so the design view has a fixed height for the 3D canvas and
        // the panel scrolls on its own. Under lg the panel sits below the design view and takes
        // up to about half the screen, like the prototype on a phone.
        <div className="flex h-[calc(100dvh-5.5rem)] flex-col bg-canvas md:h-[calc(100dvh-2rem)] lg:flex-row">
            {/* Design view: the 3D scene mounts here and reads the same design. */}
            <section aria-label="Design view" className="flex-1 min-w-0 min-h-0">
                <PhotoView photo={design.photo} onSaveCorners={saveCorners}>
                    {hasSize
                        ? <Scene 
                            zone={design.zone}
                            parts={design.parts}
                            doors={design.doors}
                            selection={state.selection}
                            onSelect={(selection) => dispatch({type: "select", selection })}
                            dispatch={dispatch}
                            finish={design.finish}
                            flagged={flagged}
                            measuring={measuring}
                            onMeasure={setMeasuring}
                        />
                        : <p className="p-6">Enter width, height, and depth to see the design</p>
                    }
                </PhotoView>
            </section>

            <div className="w-full max-h-[48dvh] shrink-0 overflow-y-auto lg:max-w-sm lg:max-h-none">
                <div className="w-full max-h-[48dvh] shrink-0 overflow-y-auto lg:max-w-sm lg:max-h-none">
                    
                    <StepBar
                        step={design.step}
                        blocked={blocked}
                        onStep={(step) => dispatch({type: "set", name: "step", value: step})}
                        instructionsTo={`/designs/${id}/instructions`}
                    />

                    {design.step === "tools" && (
                        <Tools saveStatus={saveStatus} profile={design.tool_profile} wall={design.zone.wall} updateIn={updateIn} />
                    )}

                    <Problems 
                        problems={problems}
                        onSelect={(id) => dispatch({type: "select", selection: {kind: "part", id}})}
                    />

                    <Changes past={state.past} design={design} />

                    {showSelected && (
                        <SelectedPart
                            part={part}
                            selection={selection}
                            dispatch={dispatch}
                            section={section}
                            notice={state.notice}
                            canUndo={state.past.length > 0}
                            canRedo={state.future.length > 0}
                        />
                    )}
                </div>
                
                <div hidden={showSelected || design.step !== "design"}>
                    <Editor
                        design={design}
                        saveStatus={saveStatus}
                        onChange={handleChange}
                        updateIn={updateIn}
                        dispatch={dispatch}
                        canUndo={state.past.length > 0}
                        canRedo={state.future.length > 0}
                        measuring={measuring}
                        onMeasure={setMeasuring}
                    />
                    <Snapshots design={design} dispatch={dispatch} />
                </div>

                {/* The lists come after the controls that change the design, so those stay near
                    the top of the panel however long the lists grow. */}
                <CutList
                    design={design}
                    selection={selection}
                    onSelect={(id) => dispatch({type: "select", selection: {kind: "part", id}})}
                />
                <WallFixing design={design} />
            </div>
        </div>
    )
}
