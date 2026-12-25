import { useEffect, useRef, useState } from 'react';
import * as api from '../api';

const LOAD_FAILED = "Couldn't load the boxes you ticked before. Check your connection and reload.";
const SAVE_FAILED = "Couldn't save that. Check your connection and try again.";

// The requests for each design, by its id, as one promise that ends when the last of them
// has. They are sent one at a time: the load first, then each change in the order made.
// The line is kept here, outside any page, so a page opened again while the changes of the
// page before are still on their way loads the ticks after those changes, not before.
const lines = new Map();
// Puts a request at the end of the line of a design. `send` is called when the ones before
// it are done, whether they failed or not, and what it gives is given back.
function inLine(id, send) {
    const sent = (lines.get(id) ?? Promise.resolve()).then(send);
    lines.set(id, sent.catch(() => {}));
    return sent;
}

// The list a server answer holds. Anything that is not a list of keys is no answer.
function listOf(answer) {
    if (!Array.isArray(answer)) throw new Error("Not a list of ticks.");
    return answer.filter((key) => typeof key === "string");
}

// The keys after one change, as the server works it out: the whole list when the change
// has one, or the list without the keys to remove and with the keys to add at its end.
// Each key is there once.
function changed(keys, change) {
    if (change.ticks) return [...new Set(change.ticks)];
    const kept = keys.filter((key) => !change.remove.includes(key));
    return [...new Set([...kept, ...change.add])];
}

// The boxes a user has ticked on the instructions of the design with this id, kept on the
// server so the build can be picked up again on any device: { ticks, change, message }.
//
// - ticks    the keys that are ticked, as a list. Empty until they have loaded.
// - change   ticks and unticks: change({ add, remove }) with the keys to add and to
//            remove, or change({ ticks }) with the whole list, as to untick everything.
//            The box changes at once, and the change is then sent. Changes are sent one
//            at a time, in the order made, and only the keys that change are sent, so a
//            tick made on another device since is kept. If a change cannot be saved, the
//            box goes back to what is saved and `message` says so.
// - message  what to tell the user when the ticks could not be loaded or a change could
//            not be saved, or "" when there is nothing to tell.
//
// When the id changes, it starts again for the other design.
export function useTicks(id) {
    // What the server has, the changes still on their way to it, and the message.
    const [state, setState] = useState({ id, saved: [], waiting: [], message: "" });
    if (state.id !== id) setState({ id, saved: [], waiting: [], message: "" });
    const now = state.id === id ? state : { saved: [], waiting: [], message: "" };

    // The changes made here are numbered, to tell them apart while they wait.
    const made = useRef(0);

    // The load. An answer for a design that is no longer the one on the page is dropped.
    useEffect(() => {
        const controller = new AbortController();
        inLine(id, () => api.getProgress(id, controller.signal))
            .then(listOf)
            .then(
                (saved) => setState((was) => (was.id === id ? { ...was, saved } : was)),
                (err) => {
                    if (err.name !== "AbortError") setState((was) => (was.id === id ? { ...was, message: LOAD_FAILED } : was));
                },
            );
        return () => controller.abort();
    }, [id]);

    const change = (asked) => {
        made.current += 1;
        const one = { n: made.current, ticks: asked.ticks, add: asked.add ?? [], remove: asked.remove ?? [] };
        setState((was) => ({ ...was, waiting: [...was.waiting, one], message: "" }));
        const done = (was) => was.waiting.filter((each) => each.n !== one.n);
        const forThis = (next) => setState((was) => (was.id === id ? next(was) : was));
        inLine(id, () => api.updateProgress(id, one.ticks ? { ticks: one.ticks } : { add: one.add, remove: one.remove }))
            .then(listOf)
            .then(
                (saved) => forThis((was) => ({ ...was, saved, waiting: done(was) })),
                () => forThis((was) => ({ ...was, waiting: done(was), message: SAVE_FAILED })),
            );
    };

    return { ticks: now.waiting.reduce(changed, now.saved), change, message: now.message };
}