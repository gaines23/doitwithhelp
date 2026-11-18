import { useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'
import { Button, Callout, Text } from '../ui/ui'
import * as api from '../api.jsx'

export default function NewDesign() {
    const navigate = useNavigate();
    const { setDesigns } = useOutletContext();
    const [isCreating, setIsCreating] = useState(false);
    const [createError, setCreateError] = useState("");

    // Creates the design, adds it to the side menu, and opens it in the editor.
    async function handleCreate() {
        if (isCreating) return;
        setCreateError("");
        setIsCreating(true);
        try {
            const design = await api.createDesign({ name: "Untitled Design" });
            setDesigns((prev) => [design, ...prev]);
            // Replace this page in history, so Back from the editor doesn't reopen the create form.
            navigate(`/designs/${design.id}`, { replace: true });
        } catch {
            setCreateError("Couldn't create a design. Check your connection and try again.");
        } finally {
            setIsCreating(false);
        }
    }

    return (
        <main className="max-w-2xl mx-auto p-6">
            <h1>NewDesign</h1>
            <p>NewDesign form goes here.</p>
            <Button onClick={handleCreate}>Continue</Button>
            {createError && (
                <Callout tone="danger" role="alert">
                <Text small className="text-danger">{createError}</Text>
                </Callout>
            )}
        </main>
    )
}
