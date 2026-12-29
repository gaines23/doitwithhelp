# Closet editor: input fields

Every input the closet editor needs, from the decisions made on 2026-11-19 and 2026-11-20. Use it to update the screen design before building.

- **Stored** means the value is saved on the design and autosaves. **View only** means it changes what you see and is never saved.
- Lengths are typed in inches and stored as whole 1/32 inch.
- Every rod height, shelf spacing and clearance below is the prototype's starting value and is not verified yet.

**When each group is needed**

| Group | Needed for |
|---|---|
| 1. Design details | Built |
| 2. Space size | Milestone 3 (width, height and depth inputs are built, without labels) |
| 3. Layout | Milestone 3: one button and one option. Milestone 4: the rest |
| 4. View controls | Milestone 3 |
| 5. Doors | Milestone 4 |
| 6. Finish | Milestone 4 |
| 7. Selected part | Milestone 4 |
| 8. Layout settings | Later |

## 1. Design details

| Field | Input | Stored as | Notes |
|---|---|---|---|
| Name | Text, up to 200 characters | `name` | Built |
| Description | Text, up to 256 characters | `description` | Built. Placeholder: "e.g. Update bathroom closet for more storage" |
| Save status | Text, not an input | View only | "Saving…", "Saved", "Couldn't save. Check your connection", "This design changed in another tab. Reload to see the latest" |

The kind of space (closet) is picked when the design is created. It is not an input on this screen.

## 2. Space size

| Field | Input | Stored as | Notes |
|---|---|---|---|
| Width | Number, inches | `zone.width` | Wall to wall |
| Height | Number, inches | `zone.height` | Floor to ceiling |
| Depth | Number, inches | `zone.depth` | Back wall to the door opening |

- Each of the three also stores where the number came from: `estimated`, `entered` or `measured`. Typing a value sets `entered`. `measured` comes from the Check and measure step. The design could show this as a small tag beside each field.
- A field can be empty. The 3D view shows nothing until all three have a value, so the design needs an empty state such as "Enter width, height and depth".
- An invalid value shows "Enter a length greater than 0" under the field and keeps the last good value.
- Fractions are allowed, to the nearest 1/32 inch.

## 3. Layout

| Field | Input | Stored as | Needed for | Notes |
|---|---|---|---|---|
| Use Balanced layout | Button | Replaces `parts` | Milestone 3 | Enabled only when width, height and depth all have values. Never runs on its own |
| Drawers | On or off | Not stored; passed to the layout | Milestone 3 | On: a toe kick and three drawers at the bottom of the tower. Off: shelves instead |
| Layout choice | Picker: Balanced, Hanging, Shelving | Replaces `parts` | Milestone 4 | The prototype has all three |
| Flip | Button | Changes `parts` | Milestone 4 | Mirrors the layout left to right |
| Start over | Button | Replaces `parts` | Milestone 4 | Discards edits, so it needs a confirmation |

**Messages when Balanced cannot fit.** Shown in place of a layout; nothing is drawn.

| Case | Limit (starting value) |
|---|---|
| A dimension is missing | Any of the three is empty |
| Too short | Height under 60 in |
| Too narrow | Width under 34 in |
| Too shallow | Depth under about 19 3/4 in |

## 4. View controls

None of these are stored.

| Field | Input | Notes |
|---|---|---|
| Walls | Three choices: All walls, Some walls, No walls | All: as built. Some: a wall hides while the camera is behind it and returns as the view turns. No walls: the floor and the parts only |
| Pause motion | Toggle | Stops the slow idle sway of the camera |
| Doors open or closed | Toggle, or a tap on a door | Only when the design has doors |
| Orbit | Drag | Limited range, as in the prototype |
| Zoom | Pinch or wheel | Limited range |

The picture on a design's card is always taken with all walls.

## 5. Doors

| Field | Input | Stored as | Notes |
|---|---|---|---|
| Doors now | One of: None, Sliding, Bifold, Hinged, Pocket, Accordion | `doors.current` | What the closet has today |
| Doors planned | No change, or one of: None, Sliding, Bifold, Hinged, Pocket, Accordion | `doors.planned` | What it will have after the build. No change (`""`, or no value) keeps the current doors, and so does the same type as now. None takes the doors off |

- The 3D view draws the doors after the build: `planned`, or `current` when there is no change.
- Hinged, pocket and accordion doors have no drawing yet: the prototype only draws sliding and bifold. When the doors after the build are one of these, the panel says so, for example "Hinged doors aren't shown in 3D yet", and the doors open or closed toggle (section 4) is hidden.
- A new design has no door values (`{}`), and no doors are drawn until one is chosen.
- The allowed values are `DOOR_TYPES` in `frontend/src/engine/schema.js`, and `""` for not chosen. The server rejects anything else when it saves (`backend/designs/doors.py`).

## 6. Finish

| Field | Input | Stored as | Notes |
|---|---|---|---|
| Finish | One of: Birch, White | `finish` (shape not decided) | Empty means birch. Drawer boxes stay birch with either finish |

## 7. Selected part

Shown when a part is selected. Every value is stored on that part in `parts`. Horizontal positions are measured from the left wall, heights from the floor, and depth positions from the back wall.

**Panel** (a vertical divider that stands on the floor)

| Field | Stored as | Balanced starting value |
|---|---|---|
| Position | `x` (left face) | Set by the tower split |
| Height | `h` | Top shelf height minus 3/4 in |
| Distance from back wall | `z` | 0 |
| Depth | `d` | 14 in, or closet depth minus 1 in if that is less |

**Shelf**

| Field | Stored as | Balanced starting value |
|---|---|---|
| Left edge, right edge | `x0`, `x1` | Between panels, or wall to wall for the top shelf |
| Height | `y` (top surface) | Tower shelves every 12 in from 36 in. Top shelf at 84 in, or ceiling minus 12 in if that is lower |
| Distance from back wall | `z` | 0 |
| Depth | `d` | Same as panels |
| Contents | `contents`: Folded, Shoes, Bins, None | Folded on tower shelves, Bins on the top shelf |

**Rod**

| Field | Stored as | Balanced starting value |
|---|---|---|
| Left end, right end | `x0`, `x1` | Wall to panel |
| Height | `y` (centre of the rod) | Upper 80.5 in, lower 40.5 in, long hang 68 in |
| Distance from back wall | `z` (centre of the rod) | 11 in |
| Contents | `contents`: Mixed, Short, Long, None | Mixed |

**Drawer**

| Field | Stored as | Balanced starting value |
|---|---|---|
| Left edge, right edge | `x0`, `x1` | Between the tower panels |
| Bottom | `y0` | Stacked from 3.5 in up to 35.25 in |
| Height | `h` | About 10 5/8 in each |
| Distance from back wall | `z` | 0 |
| Depth | `d` | Same as panels |
| Contents | `contents`: Folded, None | Folded |

**Divider** (a short vertical divider on a shelf or between drawers)

| Field | Stored as | Notes |
|---|---|---|
| Position | `x` (left face) | |
| Bottom | `y0` | |
| Height | `h` | |
| Distance from back wall | `z` | Same as the shelf it stands on |
| Depth | `d` | 1/2 in less than the shelf it stands on |

Balanced has no dividers. They appear when a shelf or drawer is split.

**Toe kick**

| Field | Stored as | Balanced starting value |
|---|---|---|
| Left edge, right edge | `x0`, `x1` | Under the drawer stack |
| Height | `h` | 3.5 in |
| Distance from back wall | `z` | Set back 1 5/8 in from the drawer fronts |

**Actions on a selected part** (Milestone 4, from the prototype): move up or down, resize by dragging a handle, add shelf, add rod, add drawer, duplicate, remove, split side by side with a divider, split a drawer top and bottom.

**Proposed, not decided:** a "Match ceiling" or "Match closet depth" option beside a height or depth field. When on, the value follows the space size; editing the value turns it off.

## 8. Layout settings

A collapsible that shows each item added to the layout and its dimensions.

| Field | Input | Stored as | Notes |
|---|---|---|---|
| Layout settings | Collapsible list, not an input | View only | One entry for each part in `parts`, with its dimensions, worked out from the values in section 7 |

## Not inputs yet

- **Door opening height and width.** The 3D view works these out from the space size for now (80 in high, or ceiling minus 3.5 in if lower; 3 in of wall each side). Measuring them belongs to the Check and measure step.
- **Board thickness.** One fixed value, 3/4 in, until the materials step.
