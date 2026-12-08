import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import { Button, SectionLabel, Segmented, Stack, Text } from '../../../ui/ui';
import { CONTENTS, PART_FIELDS, PART_LABELS } from '../../../ui/options';
import { toInches, toUnits } from '../../../engine';
import { canSplit, COPYABLE, REMOVABLE } from '../edits';
import InchesInput from '../InchesInput';
import UndoRedo from '../UndoRedo';

// The panel for the selected part or section. It takes the editor panel's place while
// something is selected. EditorLayout looks the part up and passes it in; for a selected
// section, part is null and selection holds the section's edges. notice, when it is about
// one of this part's fields, takes the place of that field's hint: it says why the field
// no longer shows what was typed.
export default function SelectedPart({ part, selection, dispatch, section, notice, canUndo, canRedo }) {
    const span = part ?? selection;   // a section has x0 and x1 too
    const wide = "x0" in span ? `${toInches(span.x1 - span.x0)} in wide. ` : "";
    const contents = part && CONTENTS[part.type];
    const STEP = toUnits(1);
    const move = (by) => dispatch({ type: "moveY", id: part.id, y: part.y + by, group: `move:${part.id}` });

    return (
        <section aria-label="Selected part" className="max-w-sm mx-auto p-6 bg-page rounded-md">
            <Stack gap="xl">
                <div className="flex items-center">
                    <Button
                        variant="text"
                        size="small"
                        startIcon={<ChevronLeftRounded />}
                        onClick={() => dispatch({ type: "select", selection: null })}
                    >
                        Design settings
                    </Button>
                    <UndoRedo canUndo={canUndo} canRedo={canRedo} dispatch={dispatch} />
                </div>

                <Stack gap="xs">
                    <SectionLabel as="h2" className="font-bold h-auto">Selected part</SectionLabel>
                    <Text className="text-lg font-semibold">{part ? PART_LABELS[part.type] : "Section"}</Text>
                    <Text small muted>
                        {wide}Measured in inches from the left wall, the floor and the back wall.
                    </Text>
                </Stack>

                {part && (
                    <div className="grid grid-cols-2 gap-3">
                        {PART_FIELDS[part.type].map((field) => (
                            <InchesInput
                                key={`${part.id}.${field.key}`}
                                label={field.label}
                                hint={notice?.id === part.id && notice.key === field.key ? notice.message : field.hint}
                                min={field.min ?? 1}
                                required
                                dimension={{ value: part[field.key], source: "entered" }}
                                onChange={({ value }) => dispatch({
                                    type: "updatePart",
                                    id: part.id,
                                    changes: { [field.key]: value },
                                    group: `${part.id}.${field.key}`,
                                })}
                                onCommit={() => dispatch({ type: "commit" })}
                            />
                        ))}
                    </div>
                )}

                {contents && (
                    <Stack gap="sm">
                        <Text small as="h3" className="font-medium">Contents</Text>
                        <Segmented
                            label="Contents"
                            fullWidth
                            options={contents}
                            value={part.contents}
                            onChange={(value) => dispatch({ type: "updatePart", id: part.id, changes: { contents: value } })}
                        />
                    </Stack>
                )}

                {part && (part.type === "shelf" || part.type === "rod") && (
                    <Stack gap="sm">
                        <Text small as="h3" className="font-medium">Move</Text>
                        <div className="grid grid-cols-2 gap-2">
                            <Button variant="secondary" onClick={() => move(STEP)}>Move up</Button>
                            <Button variant="secondary" onClick={() => move(-STEP)}>Move down</Button>
                        </div>
                    </Stack>
                )}

                {section && (
                    <Stack gap="sm">
                        <Text small as="h3" className="font-medium">Add to this section</Text>
                        <div className="grid grid-cols-3 gap-2">
                            <Button variant="secondary" onClick={() => dispatch({ type: "addShelf", section })}>+ shelf</Button>
                            <Button variant="secondary" onClick={() => dispatch({ type: "addRod", section })}>+ rod</Button>
                            <Button variant="secondary" onClick={() => dispatch({ type: "addDrawer", section })}>+ drawer</Button>
                        </div>
                    </Stack>
                )}

                {part && REMOVABLE.includes(part.type) && (
                    <Stack gap="sm">
                        <Text small as="h3" className="font-medium">This {PART_LABELS[part.type].toLowerCase()}</Text>
                        {section && COPYABLE.includes(part.type) && (
                            <Button variant="secondary" onClick={() => dispatch({ type: "duplicate", id: part.id })}>Duplicate</Button>
                        )}
                        {(part.type === "shelf" || part.type === "drawer") && (
                            <Button variant="secondary" disabled={!canSplit(part, "side")} onClick={() => dispatch({ type: "split", id: part.id, way: "side" })}>
                                Split side by side
                            </Button>
                        )}
                        {part.type === "drawer" && (
                            <Button variant="secondary" disabled={!canSplit(part, "stack")} onClick={() => dispatch({ type: "split", id: part.id, way: "stack" })}>
                                Split top and bottom
                            </Button>
                        )}
                        <Button variant="secondary" color="error" onClick={() => dispatch({ type: "removePart", id: part.id })}>
                            Remove {PART_LABELS[part.type].toLowerCase()}
                        </Button>
                    </Stack>
                )}
            </Stack>
        </section>
    );
}
