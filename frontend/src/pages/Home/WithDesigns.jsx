import { useState } from 'react'
import { Button, Callout, Card, H1, H4, SectionLabel, Stack, Text } from '../../ui/ui'
import { useNavigate, useOutletContext } from 'react-router'
import * as api from '../../api.jsx'

export default function WithDesigns() {
    const navigate = useNavigate();
    const [isCreating, setIsCreating] = useState(false);
    const { setDesigns} = useOutletContext();
    const [createError, setCreateError] = useState("");
    
    async function handleNewDesign() {
        if (isCreating) return;
        setCreateError("");
        setIsCreating(true);
        try {
            const design = await api.createDesign({ name: "Untitled Design" });
            setDesigns((prev) => [design, ...prev]);
            navigate(`/designs/${design.id}`);
        } catch {
            setCreateError("Couldn't create a design. Check your connection and try again.");
        } finally {
            setIsCreating(false);
        }
    }
    

    return (
        <div className="flex flex-col max-w-4xl w-full mx-auto">
            
        </div>
    )
}
