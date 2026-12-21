// useAutosave with fake timers and a mocked api.updateDesign: the 1s debounce, one request
// at a time, version handling, 409, and saving when the editor closes.
import { StrictMode } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, cleanup } from '@testing-library/react'

import * as api from '../../api'
import { saveAll, useAutosave, whenSaved } from './autosave'

vi.mock('../../api', () => ({ updateDesign: vi.fn() }));

const DESIGN = { id: 7, version: 3, name: "a", zone: { width: 10 } };

// Answers like the PUT view: the saved design with version + 1.
const saveOk = (id, version, design) => Promise.resolve({ ...design, version: version + 1 });

function deferred() {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
}

function conflict() {
    return Object.assign(new Error("Conflict"), { status: 409 });
}

function setup() {
    return renderHook(({ design }) => useAutosave(design), { initialProps: { design: DESIGN } });
}

const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("useAutosave", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        api.updateDesign.mockReset();
    });
    afterEach(() => {
        // Unmount each test's hook, so one that stops early can't leave an unsaved edit
        // (and its beforeunload listener) behind for the next test.
        cleanup();
        vi.useRealTimers();
    });

    it("does not save the design it just loaded", async () => {
        setup();
        await wait(5000);
        expect(api.updateDesign).not.toHaveBeenCalled();
    });

    it("saves one second after the last change, and each change restarts the timer", async () => {
        api.updateDesign.mockImplementation(saveOk);
        const { result, rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(600);
        rerender({ design: { ...DESIGN, name: "bc" } });
        await wait(600);
        expect(api.updateDesign).not.toHaveBeenCalled();

        await wait(400);
        expect(api.updateDesign).toHaveBeenCalledTimes(1);
        expect(api.updateDesign).toHaveBeenLastCalledWith(7, 3, { ...DESIGN, name: "bc" });
        expect(result.current).toBe("saved");
    });

    it("sends the version the last save returned, without saving again on its own", async () => {
        api.updateDesign.mockImplementation(saveOk);
        const { rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        rerender({ design: { ...DESIGN, name: "c" } });
        await wait(1000);
        expect(api.updateDesign).toHaveBeenLastCalledWith(7, 4, { ...DESIGN, name: "c" });

        await wait(10000);
        expect(api.updateDesign).toHaveBeenCalledTimes(2);
    });

    it("sends one request at a time and saves the latest edit when it finishes", async () => {
        const first = deferred();
        api.updateDesign.mockImplementationOnce(() => first.promise).mockImplementation(saveOk);
        const { result, rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        expect(result.current).toBe("saving");

        rerender({ design: { ...DESIGN, name: "c" } });
        await wait(1000);
        expect(api.updateDesign).toHaveBeenCalledTimes(1);

        await act(async () => first.resolve({ ...DESIGN, name: "b", version: 4 }));
        await wait(0);
        expect(api.updateDesign).toHaveBeenCalledTimes(2);
        expect(api.updateDesign).toHaveBeenLastCalledWith(7, 4, { ...DESIGN, name: "c" });
        expect(result.current).toBe("saved");
    });

    it("saves an edit made during a save that puts the design back to the last saved value", async () => {
        const first = deferred();
        api.updateDesign.mockImplementationOnce(() => first.promise).mockImplementation(saveOk);
        const { result, rerender } = setup();

        // "b" is on its way to the server when the name is put back to "a", the last saved value.
        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        expect(api.updateDesign).toHaveBeenCalledTimes(1);
        rerender({ design: DESIGN });
        await wait(1000);
        // Still one request: the second waits for the first to finish.
        expect(api.updateDesign).toHaveBeenCalledTimes(1);

        await act(async () => { first.resolve({ ...DESIGN, name: "b", version: 4 }); });
        await wait(0);
        // The server now holds "b", so "a" has to be sent, with the version the first save returned.
        expect(api.updateDesign).toHaveBeenCalledTimes(2);
        expect(api.updateDesign).toHaveBeenLastCalledWith(7, 4, DESIGN);
        expect(result.current).toBe("saved");

        // And nothing more goes out once the two agree.
        await wait(10000);
        expect(api.updateDesign).toHaveBeenCalledTimes(2);
    });

    it("saves that edit when the running save answers before the edit's own wait is over", async () => {
        const first = deferred();
        api.updateDesign.mockImplementationOnce(() => first.promise).mockImplementation(saveOk);
        const { result, rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        rerender({ design: DESIGN });
        // The usual order with a real server: the answer is back well inside the second.
        await wait(200);
        await act(async () => { first.resolve({ ...DESIGN, name: "b", version: 4 }); });
        await wait(0);
        expect(api.updateDesign).toHaveBeenCalledTimes(1);

        // The edit's own wait ends, and "a" goes out with the version the first save returned.
        await wait(800);
        expect(api.updateDesign).toHaveBeenCalledTimes(2);
        expect(api.updateDesign).toHaveBeenLastCalledWith(7, 4, DESIGN);
        expect(result.current).toBe("saved");
    });

    it("does not save again when an edit during a save leaves the design as the save sent it", async () => {
        const first = deferred();
        api.updateDesign.mockImplementationOnce(() => first.promise).mockImplementation(saveOk);
        const { rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        // A new object with the same content as the one being saved.
        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        await act(async () => { first.resolve({ ...DESIGN, name: "b", version: 4 }); });
        await wait(10000);
        expect(api.updateDesign).toHaveBeenCalledTimes(1);
    });

    it("stops autosaving after a 409", async () => {
        api.updateDesign.mockRejectedValue(conflict());
        const { result, rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        expect(result.current).toBe("conflict");

        rerender({ design: { ...DESIGN, name: "c" } });
        await wait(5000);
        expect(api.updateDesign).toHaveBeenCalledTimes(1);
    });

    it("shows an error and tries again on the next edit", async () => {
        api.updateDesign
            .mockRejectedValueOnce(Object.assign(new Error("Server Error"), { status: 500 }))
            .mockImplementation(saveOk);
        const { result, rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        expect(result.current).toBe("error");

        rerender({ design: { ...DESIGN, name: "c" } });
        await wait(1000);
        expect(api.updateDesign).toHaveBeenLastCalledWith(7, 3, { ...DESIGN, name: "c" });
        expect(result.current).toBe("saved");
    });

    it("says when the server rejects a value, and tries again on the next edit", async () => {
        api.updateDesign
            .mockRejectedValueOnce(Object.assign(new Error("Bad Request"), { status: 400 }))
            .mockImplementation(saveOk);
        const { result, rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        expect(result.current).toBe("invalid");

        rerender({ design: { ...DESIGN, name: "c" } });
        await wait(1000);
        expect(api.updateDesign).toHaveBeenLastCalledWith(7, 3, { ...DESIGN, name: "c" });
        expect(result.current).toBe("saved");
    });

    it("saves right away when the editor unmounts with a change waiting", async () => {
        api.updateDesign.mockImplementation(saveOk);
        const { rerender, unmount } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(300);
        unmount();
        expect(api.updateDesign).toHaveBeenCalledTimes(1);
        expect(api.updateDesign).toHaveBeenLastCalledWith(7, 3, { ...DESIGN, name: "b" });

        await wait(5000);
        expect(api.updateDesign).toHaveBeenCalledTimes(1);
    });

    it("does not save on unmount when nothing changed", async () => {
        const { unmount } = setup();
        unmount();
        await wait(5000);
        expect(api.updateDesign).not.toHaveBeenCalled();
    });

    it("on tab close with a change waiting, saves and asks the browser to confirm", async () => {
        api.updateDesign.mockImplementation(saveOk);
        const { rerender } = setup();

        const clean = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(clean);
        expect(clean.defaultPrevented).toBe(false);

        rerender({ design: { ...DESIGN, name: "b" } });
        const dirty = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(dirty);
        expect(dirty.defaultPrevented).toBe(true);
        expect(api.updateDesign).toHaveBeenCalledTimes(1);
    });

    it("asks to confirm on tab close while a closed editor's save is still on its way", async () => {
        const pending = deferred();
        api.updateDesign.mockImplementation(() => pending.promise);
        const { rerender, unmount } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        unmount();  // the save starts now, and the editor's own listener is gone
        const whileSaving = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(whileSaving);
        expect(whileSaving.defaultPrevented).toBe(true);

        await act(async () => pending.resolve({ ...DESIGN, name: "b", version: 4 }));
        await wait(0);
        const afterSaving = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(afterSaving);
        expect(afterSaving.defaultPrevented).toBe(false);
    });

    it("passes what the server returned to onSaved after each save", async () => {
        api.updateDesign.mockImplementation(saveOk);
        const onSaved = vi.fn();
        const { rerender } = renderHook(({ design }) => useAutosave(design, onSaved), {
            initialProps: { design: DESIGN },
        });

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        expect(onSaved).toHaveBeenCalledTimes(1);
        expect(onSaved).toHaveBeenLastCalledWith({ ...DESIGN, name: "b", version: 4 });
    });

    it("calls onSaved for a save that finishes after the editor closes", async () => {
        const pending = deferred();
        api.updateDesign.mockImplementation(() => pending.promise);
        const onSaved = vi.fn();
        const { rerender, unmount } = renderHook(({ design }) => useAutosave(design, onSaved), {
            initialProps: { design: DESIGN },
        });

        rerender({ design: { ...DESIGN, name: "b" } });
        unmount();
        expect(onSaved).not.toHaveBeenCalled();

        await act(async () => pending.resolve({ ...DESIGN, name: "b", version: 4 }));
        expect(onSaved).toHaveBeenCalledTimes(1);
        expect(onSaved).toHaveBeenLastCalledWith({ ...DESIGN, name: "b", version: 4 });
    });

    it("lets whenSaved wait for a save still running after the editor closes, even one that fails", async () => {
        const pending = deferred();
        api.updateDesign.mockImplementation(() => pending.promise);
        const { rerender, unmount } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        unmount();
        let settled = false;
        whenSaved(7).then(() => { settled = true; });
        await wait(0);
        expect(settled).toBe(false);

        // A failed save settles it too, so opening the design again still loads.
        await act(async () => pending.reject(Object.assign(new Error("Server Error"), { status: 500 })));
        await wait(0);
        expect(settled).toBe(true);
    });

    it("stops whenSaved waiting after 10s for a save that never answers", async () => {
        // Doesn't settle on its own, like a request lost when the network dropped.
        const stalled = deferred();
        api.updateDesign.mockImplementation(() => stalled.promise);
        const { rerender, unmount } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        unmount();
        let settled = false;
        whenSaved(7).then(() => { settled = true; });
        await wait(9999);
        expect(settled).toBe(false);

        await wait(1);
        expect(settled).toBe(true);

        // End it, so it isn't still running in the tests after this one.
        await act(async () => stalled.reject(new TypeError("Failed to fetch")));
    });

    it("saveAll saves an open editor's waiting change now, waits for it, and says it saved", async () => {
        const pending = deferred();
        api.updateDesign.mockImplementation(() => pending.promise);
        const { rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        let result;
        saveAll().then((saved) => { result = saved; });
        await wait(0);
        // Sent at once, not after autosave's 1s wait.
        expect(api.updateDesign).toHaveBeenCalledTimes(1);
        expect(result).toBeUndefined();

        await act(async () => pending.resolve({ ...DESIGN, name: "b", version: 4 }));
        await wait(0);
        expect(result).toBe(true);
    });

    it("saveAll says false when that save fails", async () => {
        api.updateDesign.mockRejectedValue(Object.assign(new Error("Server Error"), { status: 500 }));
        const { rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        let result;
        await act(async () => { result = await saveAll(); });

        expect(result).toBe(false);
    });

    it("saveAll says false when a change comes in while it waits", async () => {
        const pending = deferred();
        api.updateDesign.mockImplementationOnce(() => pending.promise).mockImplementation(saveOk);
        const { rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        let result;
        saveAll().then((saved) => { result = saved; });
        rerender({ design: { ...DESIGN, name: "c" } });
        await act(async () => pending.resolve({ ...DESIGN, name: "b", version: 4 }));
        await wait(0);

        expect(result).toBe(false);
    });

    it("calls the newest onSaved, not the one from the first render", async () => {
        api.updateDesign.mockImplementation(saveOk);
        const first = vi.fn();
        const second = vi.fn();
        const { rerender } = renderHook(({ design, onSaved }) => useAutosave(design, onSaved), {
            initialProps: { design: DESIGN, onSaved: first },
        });

        rerender({ design: { ...DESIGN, name: "b" }, onSaved: second });
        await wait(1000);
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });

    it("does not call onSaved when a save fails", async () => {
        api.updateDesign
            .mockRejectedValueOnce(Object.assign(new Error("Server Error"), { status: 500 }))
            .mockRejectedValueOnce(conflict());
        const onSaved = vi.fn();
        const { rerender } = renderHook(({ design }) => useAutosave(design, onSaved), {
            initialProps: { design: DESIGN },
        });

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        rerender({ design: { ...DESIGN, name: "c" } });
        await wait(1000);
        expect(api.updateDesign).toHaveBeenCalledTimes(2);
        expect(onSaved).not.toHaveBeenCalled();
    });

    it("calls onLost with the design as last saved when the change the editor closed with can't be saved", async () => {
        api.updateDesign
            .mockImplementationOnce(saveOk)
            .mockRejectedValue(Object.assign(new Error("Server Error"), { status: 500 }));
        const onLost = vi.fn();
        const { result, rerender, unmount } = renderHook(({ design }) => useAutosave(design, undefined, onLost), {
            initialProps: { design: DESIGN },
        });

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);  // saves
        rerender({ design: { ...DESIGN, name: "c" } });
        await wait(1000);  // fails
        // While the editor is open, its own status says so.
        expect(result.current).toBe("error");
        expect(onLost).not.toHaveBeenCalled();

        unmount();  // tries once more, and that fails too
        await wait(0);
        expect(api.updateDesign).toHaveBeenCalledTimes(3);
        expect(onLost).toHaveBeenCalledTimes(1);
        expect(onLost).toHaveBeenLastCalledWith({ ...DESIGN, name: "b" });
    });

    it("does not call onLost when the change the editor closed with saves after a failed try", async () => {
        const first = deferred();
        api.updateDesign.mockImplementationOnce(() => first.promise).mockImplementation(saveOk);
        const onLost = vi.fn();
        const { rerender, unmount } = renderHook(({ design }) => useAutosave(design, undefined, onLost), {
            initialProps: { design: DESIGN },
        });

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);  // "b" is on its way
        rerender({ design: { ...DESIGN, name: "c" } });
        unmount();  // "c" waits behind it
        await act(async () => first.reject(Object.assign(new Error("Server Error"), { status: 500 })));
        await wait(0);

        expect(api.updateDesign).toHaveBeenLastCalledWith(7, 3, { ...DESIGN, name: "c" });
        expect(onLost).not.toHaveBeenCalled();
    });

    it("does not call onLost for a failed save while the editor is open, under StrictMode", async () => {
        // In development, StrictMode runs the unmount cleanup once right after mounting.
        api.updateDesign.mockRejectedValue(Object.assign(new Error("Server Error"), { status: 500 }));
        const onLost = vi.fn();
        const { result, rerender } = renderHook(({ design }) => useAutosave(design, undefined, onLost), {
            initialProps: { design: DESIGN },
            wrapper: StrictMode,
        });

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);

        expect(result.current).toBe("error");
        expect(onLost).not.toHaveBeenCalled();
    });

    it("does not ask to confirm on tab close after a 409", async () => {
        api.updateDesign.mockRejectedValue(conflict());
        const { rerender } = setup();

        rerender({ design: { ...DESIGN, name: "b" } });
        await wait(1000);
        rerender({ design: { ...DESIGN, name: "c" } });

        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
    });
});
