import { useCallback, useEffect, useRef, useState } from 'react'
import * as api from '../../api'

const DELAY_MS = 1000;
const MAX_WAIT_MS = 10000;

// Saves still running in this tab, by design id. A save can outlive its editor (see the
// unmount below), and a design opened again before that save finishes would load the
// version from before it, then get a 409 on its next save. whenSaved(id) lets it wait.
const running = new Map();

// Each open editor, for saveAll(): { flush, unsaved }.
const openEditors = new Set();

// Settles once no save of this design is running: true if the change ended up saved, false
// if it didn't or the wait ran out. Waits at most MAX_WAIT_MS, so a save that never answers
// (say, after the network dropped) can't keep the design from opening.
export function whenSaved(id) {
    const save = running.get(String(id));
    if (!save) return Promise.resolve(true);
    let timer;
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(false), MAX_WAIT_MS); });
    return Promise.race([save, timeout]).finally(() => clearTimeout(timer));
}

// Saves every open editor's waiting change now, then waits for every save still running,
// each at most MAX_WAIT_MS. True if everything ended up saved, including changes made while
// it waited. Logout calls it first: once the session ends, a save gets a 403.
export async function saveAll() {
    for (const editor of openEditors) editor.flush();
    const results = await Promise.all([...running.keys()].map(whenSaved));
    return results.every(Boolean) && ![...openEditors].some((editor) => editor.unsaved());
}

// Closing or reloading the tab while a save is still running, including one from an editor
// that has closed: ask the browser to confirm, so the request has time to finish.
window.addEventListener("beforeunload", (e) => {
    if (running.size === 0) return;
    e.preventDefault();
    e.returnValue = "";  // older browsers show the prompt only when this is set
});

// Saves `design` about one second after the last change, one request at a time.
// Returns a status: "idle" | "saving" | "saved" | "error" | "invalid" | "conflict".
// On a 409 it stops saving until the page is reloaded. "invalid" means the server
// rejected a value (a 400), not the connection; like "error", the next edit tries again.
// onSaved(saved) runs after every successful save with the design the server returned,
// including saves that finish after the editor has closed.
// onLost(saved) runs when the editor has closed and the save of its last change failed, so
// that change may be lost. saved is the design as it was last saved, so a message can name
// it as the side menu does.
export function useAutosave(design, onSaved, onLost) {
    const [status, setStatus] = useState("idle");

    // Refs so save() keeps calling the newest callbacks without being recreated.
    const onSavedRef = useRef(onSaved);
    const onLostRef = useRef(onLost);
    useEffect(() => {
        onSavedRef.current = onSaved;
        onLostRef.current = onLost;
    });

    // Refs, not state: changing them must not start another save.
    const idRef = useRef(null);         // which design the refs below belong to
    const versionRef = useRef(null);    // version to send with the next PUT
    const lastSavedRef = useRef(null);  // JSON of what the server has, to skip no-op saves
    const latestRef = useRef(design);   // newest design, read when the timer fires
    const timerRef = useRef(null);
    const inFlightRef = useRef(false);
    const pendingRef = useRef(false);   // an edit came in while a save was running
    const stoppedRef = useRef(false);   // set on 409
    const closedRef = useRef(false);    // set when the editor unmounts

    const save = useCallback(async () => {
        if (inFlightRef.current) {
            pendingRef.current = true;
            return;
        }

        inFlightRef.current = true;
        const id = String(latestRef.current.id);
        let finished;
        const done = new Promise((resolve) => { finished = resolve; });
        running.set(id, done);
        try {
            // Loop so edits made during a save go out as soon as it finishes.
            do {
                pendingRef.current = false;
                if (stoppedRef.current) return;

                const current = latestRef.current;
                const snapshot = JSON.stringify(current);
                if (snapshot === lastSavedRef.current) return;

                setStatus("saving");
                try {
                    const saved = await api.updateDesign(current.id, versionRef.current, current);
                    onSavedRef.current?.(saved);  // before the check below: the server saved it either way
                    if (idRef.current !== current.id) return;  // switched designs mid-save
                    versionRef.current = saved.version;
                    lastSavedRef.current = snapshot;
                    setStatus("saved");
                } catch (err) {
                    if (idRef.current !== current.id) return;
                    if (err.status === 409) {
                        stoppedRef.current = true;
                        setStatus("conflict");
                    } else if (err.status === 400) {
                        setStatus("invalid");
                    } else {
                        setStatus("error");  // the next edit tries again
                    }
                }
            } while (pendingRef.current);
        } finally {
            inFlightRef.current = false;
            const saved = JSON.stringify(latestRef.current) === lastSavedRef.current;
            // Once the editor has closed nothing tries again, so a change still unsaved is lost.
            if (closedRef.current && !saved) {
                onLostRef.current?.(JSON.parse(lastSavedRef.current));
            }
            if (running.get(id) === done) running.delete(id);
            finished(saved);
        }
    }, []);

    useEffect(() => {
        if (!design) return;
        latestRef.current = design;

        // First load of this design: remember what the server sent, don't save it back.
        if (design.id !== idRef.current) {
            clearTimeout(timerRef.current);
            idRef.current = design.id;
            versionRef.current = design.version;
            lastSavedRef.current = JSON.stringify(design);
            pendingRef.current = false;
            stoppedRef.current = false;
            setStatus("idle");
            return;
        }

        clearTimeout(timerRef.current);
        if (stoppedRef.current) return;
        // Nothing to save when the design is what the server has. That is only known while no
        // save is running: a running save is about to make the server hold something else, so
        // an edit that puts the design back to the last saved value still has to go out.
        if (!inFlightRef.current && JSON.stringify(design) === lastSavedRef.current) return;
        timerRef.current = setTimeout(save, DELAY_MS);
    }, [design, save]);

    // Leaving the editor: save now instead of waiting for the timer.
    useEffect(() => {
        // In development, StrictMode runs the cleanup below once while the editor stays open.
        closedRef.current = false;

        function hasUnsaved() {
            if (!latestRef.current || stoppedRef.current) return false;
            return inFlightRef.current || JSON.stringify(latestRef.current) !== lastSavedRef.current;
        }

        // Closing or reloading the tab: start the save and ask the browser to confirm,
        // so the request has time to finish if the user stays.
        function onBeforeUnload(e) {
            if (!hasUnsaved()) return;
            clearTimeout(timerRef.current);
            save();
            e.preventDefault();
            e.returnValue = "";  // older browsers show the prompt only when this is set
        }

        // For saveAll(): flush saves a waiting change now instead of when the timer fires;
        // unsaved says whether a change is still unsaved (after a failed save or a 409, say).
        const editor = {
            flush() {
                if (!hasUnsaved()) return;
                clearTimeout(timerRef.current);
                save();
            },
            unsaved: () => Boolean(latestRef.current) && JSON.stringify(latestRef.current) !== lastSavedRef.current,
        };

        openEditors.add(editor);
        window.addEventListener("beforeunload", onBeforeUnload);
        return () => {
            // Navigating away inside the app: the request keeps going after unmount.
            closedRef.current = true;
            openEditors.delete(editor);
            window.removeEventListener("beforeunload", onBeforeUnload);
            clearTimeout(timerRef.current);
            if (hasUnsaved()) save();
        };
    }, [save]);

    return status;
}
