import { useState } from 'react'
import { Segmented, Text } from '../../ui/ui'

const VIEWS = [
    { value: "design", label: "3D design" },
    { value: "photo", label: "Photo" },
];

// Wraps the design view, and adds a way to look at the photo the design was started from.
//   photo     the design's photo, { url, px_width, px_height, created_on }, or null
//   children  the design view itself: the 3D scene
// With no photo there is nothing to switch to, so no switch is shown.
export default function PhotoView({ photo, children }) {
    const [view, setView] = useState("design");
    // The address of a photo that didn't load. A new photo has a new address, so it gets
    // its own try.
    const [failedUrl, setFailedUrl] = useState(null);
    const showPhoto = Boolean(photo) && view === "photo";

    return (
        <div className="flex h-full flex-col">
            {photo && (
                <div className="px-2 pt-2">
                    <Segmented label="View" size="small" className="bg-page whitespace-nowrap" value={view} onChange={setView} options={VIEWS} />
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
                    <div className="absolute inset-0 flex bg-canvas p-2">
                        {failedUrl === photo.url
                            ? <Text role="alert" className="m-auto">The photo couldn't be loaded. Check your connection and reload.</Text>
                            : <img
                                src={photo.url}
                                alt="The photo this design was started from"
                                className="h-full w-full object-contain"
                                onError={() => setFailedUrl(photo.url)}
                            />
                        }
                    </div>
                )}
            </div>
        </div>
    );
}