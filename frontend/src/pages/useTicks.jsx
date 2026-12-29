import { useEffect, useRef, useState } from 'react';
import * as api from '../api';

const LOAD_FAILED = "Couldn't load the boxes you ticked before. Check your connection and reload.";
const SAVE_FAILED = "Couldn't save that. Check your connection and try again.";
// A long build can outlast a sign-in. Trying again then never works: signing in does.
const SIGNED_OUT = "You have been signed out, so the boxes can't be saved. Reload the page and sign in again.";
// What to say for a request the server turned down, by its answer.
const said = (err, otherwise) => (err?.status === 401 || err?.status === 403 ? SIGNED_OUT : otherwise);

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

// The longest that logging out waits for the requests still on their way, in milliseconds:
// as long as it waits for a save of the editor. See whenSaved in Editor/autosave.
const MAX_WAIT_MS = 10000;

// Ends once every request in line has ended, for every design, saved or not. A change made
// while it waits joins its line and is waited for too. Logout waits for this first: once
// the session ends, a change gets a 403. It waits at most MAX_WAIT_MS, so a request that
// never answers (say, after the network dropped) can't keep the user from logging out.
export function whenTicksSaved() {
    const ended = async () => {
        let waited;
        do {
            waited = [...lines.values()];
            await Promise.all(waited);
        } while ([...lines.values()].some((line) => !waited.includes(line)));
    };
    let timer;
    const timeout = new Promise((resolve) => { timer = setTimeout(resolve, MAX_WAIT_MS); });
    return Promise.race([ended(), timeout]).finally(() => clearTimeout(timer));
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
// While a change is on its way, closing or reloading the tab asks the browser to confirm.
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
                    if (err.name !== "AbortError") setState((was) => (was.id === id ? { ...was, message: said(err, LOAD_FAILED) } : was));
                },
            );
        return () => controller.abort();
    }, [id]);

    // Closing or reloading the tab while a change of this design is still on its way: ask
    // the browser to confirm, so the request has time to finish if the user stays. Nothing
    // is asked once every change has been answered, or once the page has gone.
    const unsent = now.waiting.length > 0;
    useEffect(() => {
        if (!unsent) return;
        const ask = (event) => {
            event.preventDefault();
            event.returnValue = "";  // older browsers show the prompt only when this is set
        };
        window.addEventListener("beforeunload", ask);
        return () => window.removeEventListener("beforeunload", ask);
    }, [unsent]);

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
                (err) => forThis((was) => ({ ...was, waiting: done(was), message: said(err, SAVE_FAILED) })),
            );
    };

    return { ticks: now.waiting.reduce(changed, now.saved), change, message: now.message };
}