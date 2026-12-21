import { useEffect, useState } from 'react';
import * as api from '../api';
import { whenSaved } from './Editor/autosave';

// Loads one design for a page that only reads it. Gives { design, notFound, error }:
// `design` is null until it has loaded, `notFound` is true when this user has no such
// design, and `error` is a message to show when loading failed, or "".
export function useDesign(id) {
    const [design, setDesign] = useState(null);
    const [notFound, setNotFound] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        // The editor saves its last change as it closes. Load after that save, or the page
        // shows the design as it was before it.
        whenSaved(id)
            .then(() => api.getDesign(id, controller.signal))
            .then((loaded) => setDesign(loaded))
            .catch((err) => {
                if (err.name === "AbortError") return;
                // No such design for this user, or it was deleted. Reloading won't help.
                if (err.status === 404) {
                    setNotFound(true);
                    return;
                }
                setError("Couldn't load the design. Check your connection and reload.");
            });
        return () => controller.abort();
    }, [id]);

    return { design, notFound, error };
}