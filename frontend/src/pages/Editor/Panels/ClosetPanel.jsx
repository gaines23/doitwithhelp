import { useEffect, useState } from 'react'
import { SectionLabel, Segmented, Stack } from '../../../ui/ui'
import { SPACES } from '../../../spaces'

export default function ClosetPanel() {
    const [layout, setLayout] = useState("balanced")

    return (
        <Stack>
            <SectionLabel className="font-bold h-auto">Layout</SectionLabel>
            <Segmented
                label="Layout"
                fullWidth
                options={SPACES.closet.layouts}
                value={layout}
                onChange={setLayout}
            />
        </Stack>
    )
}
