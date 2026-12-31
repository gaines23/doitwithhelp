import { useState } from 'react'
import { Button, Segmented, Text } from '../../ui/ui'
import CornerMarks from './CornerMarks'
import { isWall, startCorners } from './photoCorners'

const VIEWS = [
    { value: "design", label: "3D design" },
    { value: "photo", label: "Photo" },
];

const HOW_TO_MARK = "Drag each mark onto a corner of the back wall. The arrow keys move a mark too.";
const NOT_A_WALL = "The marks don't make the shape of a wall yet. Put one on each corner of the back wall.";
const SAVE_FAILED = "Couldn't save the marks. Check your connection and try again.";

// Wraps the design view, and adds a way to look at the photo the design was started from
// and to mark the back wall's corners on it.
//   photo          the design's photo, { url, px_width, px_height, corners, created_on }, or null
//   onSaveCorners  saves where the back wall is on the photo. Called with four corners, or
//                  with null to remove them, and gives a promise. Without it the photo can
//                  be looked at but not marked.
//   children       the design view itself: the 3D scene
// With no photo there is nothing to switch to, so no switch is shown.
export default function PhotoView({ photo, onSaveCorners, children }) {
    const [view, setView] = useState("design");
    // The address of a photo that didn't load. A new photo has a new address, so it gets
    // its own try.
    const [failedUrl, setFailedUrl] = useState(null);
    // The marks while they are being moved, and the address of the photo they are on:
    // { url, corners }. null while the photo is only being looked at. Marks being moved on
    // a photo that has since been replaced are for the old address, so they are not shown.
    const [draft, setDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const showPhoto = Boolean(photo) && view === "photo";
    const failed = showPhoto && failedUrl === photo.url;
    const marks = showPhoto && !failed && draft?.url === photo.url ? draft.corners : null;

    function startMarking() {
        setError("");
        setDraft({ url: photo.url, corners: photo.corners ?? startCorners(photo) });
    }

    function stopMarking() {
        setDraft(null);
    }

    // corners is the marks as they are now, or null to remove the ones that were saved.
    async function save(corners) {
        setSaving(true);
        setError("");
        try {
            await onSaveCorners(corners);
            setDraft(null);
        } catch (err) {
            // The server's own words when it refused the corners, as it does for a shape
            // that is not a wall.
            setError(typeof err.body?.corners === "string" ? err.body.corners : SAVE_FAILED);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="flex h-full flex-col">
            {photo && (
                <div className="flex flex-wrap items-center gap-2 px-2 pt-2">
                    <Segmented label="View" size="small" className="bg-page whitespace-nowrap" value={view} onChange={setView} options={VIEWS} />
                    {showPhoto && !failed && !marks && onSaveCorners && (
                        <Button variant="secondary" size="small" onClick={startMarking}>
                            {photo.corners ? "Change the back wall marks" : "Mark the back wall"}
                        </Button>
                    )}
                    {marks && (
                        <>
                            <Button size="small" onClick={() => save(marks)} disabled={saving || !isWall(marks)}>Save marks</Button>
                            <Button variant="text" size="small" onClick={stopMarking} disabled={saving}>Cancel</Button>
                            {photo.corners && (
                                <Button variant="text" size="small" onClick={() => save(null)} disabled={saving}>Remove marks</Button>
                            )}
                        </>
                    )}
                </div>
            )}
            {marks && (
                <div className="px-2 pt-1">
                    <Text small muted role="status">{isWall(marks) ? HOW_TO_MARK : NOT_A_WALL}</Text>
                    {error && <Text small role="alert">{error}</Text>}
                </div>
            )}
            <div className="relative min-h-0 flex-1">
                {/* The 3D scene stays in place under the photo, so the camera, the doors and
                    the wall choice are as they were on coming back. inert keeps the keyboard
                    and screen readers out of it while it is covered. */}
                <div className="absolute inset-0" inert={showPhoto}>
                    {children}
                </div>
                {showPhoto && (
                    // More room round the photo while it is being marked: a mark on the very
                    // edge of the photo sticks out past it.
                    <div className={`absolute inset-0 flex bg-canvas ${marks ? "p-6" : "p-2"}`}>
                        {failed && (
                            <Text role="alert" className="m-auto">The photo couldn't be loaded. Check your connection and reload.</Text>
                        )}
                        {!failed && marks && (
                            <CornerMarks
                                photo={photo}
                                corners={marks}
                                onChange={(corners) => setDraft({ url: photo.url, corners })}
                                onError={() => setFailedUrl(photo.url)}
                            />
                        )}
                        {!failed && !marks && (
                            <img
                                src={photo.url}
                                alt="The photo this design was started from"
                                className="h-full w-full object-contain"
                                onError={() => setFailedUrl(photo.url)}
                            />
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}