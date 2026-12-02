import { useEffect, useState } from 'react'
import { Button, Checkbox, Dropdown, SectionLabel, Segmented, Stack, Text } from '../../../ui/ui'
import { SPACES } from '../../../spaces'
import { DOOR_OPTIONS, FINISHES } from '../../../ui/options';

export default function ClosetPanel() {
    const [layout, setLayout] = useState("balanced");
    const [drawers, setDrawers] = useState(true);
    const [currentDoors, setCurrentDoors] = useState();
    const [plannedDoors, setPlannedDoors] = useState();
    const [finish, setFinish] = useState("birch");

    const balance = "Double hanging on the left, a shelf tower in the middle, and full-length hanging on the right.";
    const hanging = "Two bays of rods: double hanging on the left and full-length on the right. Very little folding storage.";
    const shelving = "Two shelf towers for folded items and shoes, with one short full-length rod on the left.";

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
            <Text small muted>
                {
                    layout === "balanced" ? balance
                    : layout === "hanging" ? hanging
                    : shelving
                }
            </Text>

            <Checkbox 
                label="Drawers"
                hint="A toe kick and three drawers at the bottom. Off: shelves instead."
                checked={drawers}
                onChange={setDrawers}
            />

            <Button>Use Balanced Layout</Button>
            <div className="flex">
                <Button variant="secondary" className="w-1/2 mx-1">Flip</Button>
                <Button variant="secondary" className="w-1/2 mx-1">Start over</Button>
            </div>
            <Text muted small>
                Rod heights, shelf spacing, and clearances are starting values and are not verified yet.
            </Text>
            
            <SectionLabel className="font-bold h-auto">Doors</SectionLabel>
            <Dropdown 
                label="Current Doors"
                placeholder="Choose a door"
                value={currentDoors}
                onChange={setCurrentDoors}
                options={DOOR_OPTIONS}
            />
            <Dropdown 
                label="Planned Doors"
                placeholder="Choose a door"
                value={plannedDoors}
                onChange={setPlannedDoors}
                options={DOOR_OPTIONS}
            />
            <Text muted small>Drawer boxes stay birch with either finish</Text>

            <SectionLabel className="font-bold h-auto">Finish</SectionLabel>
            <Segmented 
                label="Finish"
                fullWidth
                value={finish}
                onChange={setFinish}
                options={FINISHES.map((x) => ({
                    value: x.value,
                    label: (
                        <span className="flex items-center gap-2">
                            <span 
                                aria-hidden="true"
                                className="size-3 rounded-xs border border-line-strong"
                                style={{ background: x.swatch }}
                            />
                            {x.label}
                        </span>
                    )
                }))}
            />

            <Button>Layout settings</Button>
        </Stack>
    )
}
