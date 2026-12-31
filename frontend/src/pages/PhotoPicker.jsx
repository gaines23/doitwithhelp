import { useEffect, useRef, useState } from 'react'
import { Button, H4, Stack, Text } from '../ui/ui'
import { shrinkPhoto } from './photoFile'

// The kinds of picture the server takes (PHOTO_FORMATS in backend/designs/photo.py).
const ACCEPT = "image/jpeg,image/png,image/webp";
const CANT_OPEN = "That file isn't a photo this browser can open. Use a JPEG, PNG or WebP picture.";

// The "Upload a photo" box on the New design page. Nothing is sent from here: it gets the
// chosen picture ready (photoFile.jsx) and hands it to the page, which uploads it once
// the design exists.
//   photo     { blob, url } or null. blob is the JPEG to upload; url shows it on this page.
//   onChange  gets the new photo, or null when the photo is removed.
export default function PhotoPicker({ photo, onChange }) {
    const input = useRef(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    // A preview address keeps its picture in memory until it is let go: when the photo is
    // replaced or removed, and when the page is left.
    useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

    async function take(file) {
        if (!file) return;
        setError("");
        setBusy(true);
        try {
            const blob = await shrinkPhoto(file);
            onChange({ blob, url: URL.createObjectURL(blob) });
        } catch {
            setError(CANT_OPEN);
        } finally {
            setBusy(false);
        }
    }

    const choose = () => input.current.click();

    function handleInput(e) {
        take(e.target.files[0]);
        // Emptied, so choosing the same file again still counts as a change.
        e.target.value = "";
    }

    function handleDrop(e) {
        e.preventDefault();
        take(e.dataTransfer.files[0]);
    }

    return (
        // Without preventDefault on dragover, the browser opens a dropped file instead.
        <section
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className="flex py-10 px-6 flex-col gap-4 bg-page border border-solid border-accent rounded-lg"
        >
            <input ref={input} type="file" accept={ACCEPT} onChange={handleInput} aria-label="Photo of the space" className="hidden" />
            {photo ? (
                <Stack>
                    <img src={photo.url} alt="The photo you chose" className="max-h-64 w-auto mx-auto rounded-md" />
                    <span className="flex w-max h-max mx-auto gap-2">
                        <Button variant="secondary" onClick={choose} disabled={busy}>Choose another photo</Button>
                        <Button variant="text" onClick={() => onChange(null)}>Remove photo</Button>
                    </span>
                </Stack>
            ) : (
                <Stack>
                    <span className="flex w-max h-max mx-auto">
                        <img src="/upload-photo.svg" width={40} height={40} alt="" />
                    </span>
                    <H4 className="flex w-max h-max mx-auto">Upload a photo</H4>
                    <Text small className="flex h-max mx-auto text-center">Drag a photo here, or choose one from your device</Text>
                    <span className="flex w-max h-max mx-auto">
                        <Button onClick={choose} disabled={busy}>Choose a photo</Button>
                    </span>
                </Stack>
            )}
            {error && <Text small role="alert" className="text-danger text-center">{error}</Text>}
            <Text small muted className="text-center">
                Your photo is saved with this design and removed when you delete the design. Location data in the photo is not kept.
            </Text>
        </section>
    );
}