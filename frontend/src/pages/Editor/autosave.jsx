import { useCallback, useEffect, useRef, useState } from 'react'
import * as api from '../../api'

const DELAY_MS = 1000;

// Saves `design` about one second after the last change, one request at a time.
// Returns a status: "idle" | "saving" | "saved" | "error" | "invalid" | "conflict".
// On a 409 it stops saving until the page is reloaded. "invalid" means the server
// rejected a value (a 400), not the connection; like "error", the next edit tries again.
// onSaved(saved) runs after every successful save with the design the server returned,
// including saves that finish after the editor has closed.
export function useAutosave(design, onSaved) {
    const [status, setStatus] = useState("idle");

    // A ref so save() keeps calling the newest callback without being recreated.
    const onSavedRef = useRef(onSaved);
    useEffect(() => {
        onSavedRef.current = onSaved;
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

    const save = useCallback(async () => {
        if (inFlightRef.current) {
            pendingRef.current = true;
            return;
        }

        inFlightRef.current = true;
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
        if (JSON.stringify(design) === lastSavedRef.current) return;
        timerRef.current = setTimeout(save, DELAY_MS);
    }, [design, save]);

    // Leaving the editor: save now instead of waiting for the timer.
    useEffect(() => {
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

        window.addEventListener("beforeunload", onBeforeUnload);
        return () => {
            // Navigating away inside the app: the request keeps going after unmount.
            window.removeEventListener("beforeunload", onBeforeUnload);
            clearTimeout(timerRef.current);
            if (hasUnsaved()) save();
        };
    }, [save]);

    return status;
}
