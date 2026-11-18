# DIWH build guide

This is the order to build DIWH in. Each milestone has a goal, the work, and a check that tells you it is done. Each also has a prompt to give Claude Code if you get stuck or want a review.

Build each milestone yourself first. Use Claude Code to review, explain, or unblock one step at a time.

## Before you start

**What the prototype proves.** The 3D editor works: layouts, flip, resize, add, duplicate, split, contents, doors, drawers and saving.

**What the prototype gets wrong.** Fix these in the real app, do not copy them.

- No overlap checking. Parts can pass through each other.
- Split shelf halves can sit at different heights with nothing supporting them.
- Changing the width discards edits.
- Height and depth are fixed at 96 in and 24 in.
- All state is global, in one file.
- Deleting a design on one device can be undone by another device re-uploading it.

**Numbers that are not verified.** Rod heights, shelf spans, hanging depth and every fastener or anchor load in this guide are starting values. Check each against a published source before the materials or instructions steps ship. Mark each one in code with `TODO(verify)` until then.

---

## Milestone 0: Project setup

**Goal:** an empty app that runs end to end.

- Django project with Django REST Framework and PostgreSQL.
- React app with plain JSX and react-three-fiber. The UI library is decided at Milestone 1.
- One health-check endpoint, and one page that calls it.
- Linting and a test runner on both sides.
- Fill in the Commands section of `CLAUDE.md`.

**Done when:** the page shows the health-check response, and one test passes on each side.

**Ask Claude Code:** "Review my project setup against CLAUDE.md and list anything missing. Do not change files."

## Milestone 1: Accounts

**Goal:** a user can sign up, log in, and come back later.

- Use Django's built-in auth with session cookies. Do not write your own password handling.
- Email and password sign up, login, logout.
- CSRF protection on every write.
- A `me` endpoint the frontend calls on load to decide between Login and My designs.
- Password reset by email can wait until after Milestone 3.

**Done when:** you can sign up, close the browser, reopen it and still be logged in, and a logged-out request to a protected endpoint returns 403.

**Ask Claude Code:** "Walk me through how session auth and CSRF work between my React app and Django. Then review my login view."

## Milestone 2: Designs and autosave

**Goal:** designs are stored per user and save continuously.

- `Design` model as described in `CLAUDE.md`, with `deleted_on` for soft delete.
- `DesignSer`, and `APIView` classes for list, create, read, update (`PUT` with `partial=True`) and delete.
- A user can only see their own designs. Test this.
- My designs page: list, open, rename, duplicate, delete.
- Autosave in the editor: save about one second after the last change, one request at a time, with a visible "Saving" and "Saved" state. Autosave has no button; the only Save button creates a snapshot (Milestone 4).
- Send the design's `version` with each save and reject a save whose `version` does not match what is stored (409), so two tabs cannot silently overwrite each other. Each successful save increments `version` and returns it.

**Done when:** you can edit a design, reload, and see the same design, and a second user cannot open it by guessing its id.

**Ask Claude Code:** "Review my Design API for permission holes. Try to describe a request that reads another user's design."

## Milestone 3: The 3D scene

**Goal:** a stored design renders in 3D.

- Port the room, parts, doors and contents from the prototype into react-three-fiber components.
- Parts are generated from dimensions as box and cylinder geometry. No model files.
- Height and depth come from the design, not constants.
- Camera: drag to orbit within a limited range, pinch or wheel to zoom, and a pause control for the idle motion.

**Done when:** the Balanced layout from the prototype renders from a saved design at any width, height and depth.

**Ask Claude Code:** "Explain how the prototype builds the room shell, then review my r3f version of it."

## Milestone 4: The editor

**Goal:** everything the prototype can do, on a clean state model.

- Put all design state in one reducer. Every edit is an action. This gives you undo and redo almost for free.
- Select a part or an empty section.
- Resize a section by dragging a handle, move a shelf or rod up and down.
- Add shelf, rod and drawer. Duplicate. Remove.
- Split a shelf or a drawer side by side with a divider. Split a drawer top and bottom.
- Choose contents for a shelf, rod or drawer.
- Flip the design left to right.
- Door type for now and for later.
- Keep edits when the width changes, where they still fit.
- Snapshots: a Save button stores a copy of the design as a new snapshot (a `DesignSnapshot` table, separate from the `version` conflict check). Autosave never creates one. Show a list of snapshots with restore.

**Done when:** you can rebuild your own closet design from scratch using only the editor, and undo every step.

**Ask Claude Code:** "Here is my reducer. Which edits from the prototype are missing, and which actions could put the design in an invalid state?"

## Milestone 5: Buildability check

**Goal:** the app knows whether a design can be built, and says why not.

Write this in `frontend/src/engine/` as pure functions with unit tests. No React.

Checks, each returning the parts involved and a plain-language message:

- Two parts overlap.
- A part is outside the zone, or inside an obstacle's keep-out area.
- A shelf or rod end is not supported by a panel, a divider or a side wall.
- A shelf is longer than its span limit for the material. `TODO(verify)`
- A drawer is behind a sliding-door overlap or a folded bifold leaf and cannot open.
- A drawer stack has no toe kick or base.
- A rod has less than the minimum hanging clearance below it.
- A part cannot be carried in through the door opening.

Show problems in the editor as the user works, and block the materials step until the list is empty.

**Done when:** each check has a failing and a passing test, and the prototype's known invalid cases are all caught.

**Ask Claude Code:** "Write test cases only, no implementation, for the support check. Include the split-shelf case from the build guide."

## Milestone 6: Measure and tools

**Goal:** real dimensions and a skill grade.

**Measurements.** Highlight each span on the 3D model and ask for a tape measurement:

- Width at top, middle and bottom. The engine uses the smallest.
- Height at left and right. Depth at left and right.
- Door opening width and height, and each return wall.
- Baseboard height and thickness.
- Each obstacle.
- Stud positions on each wall that will carry weight (see Milestone 8).

After measuring, re-run the buildability check and show what changed.

**Tool questions.** Every question has an "I don't know yet" answer.

- Which of these do you own or can borrow: drill, level, stud finder, circular saw, saw guide or track, pocket-hole jig, table saw, router?
- Will you cut the wood yourself, or have the store cut it?
- Have you built furniture or shelving before?
- Is the wall drywall, plaster, or masonry?

Derive the grade from the answers. "I don't know yet" never blocks the user. It falls back to the simplest option for that question, and the materials step shows what each missing tool would change, for example "With a pocket-hole jig you could build drawers."

**Done when:** a design moves from estimated to measured, and three different sets of tool answers produce three different grades.

**Ask Claude Code:** "Challenge my grade rules. Find a set of answers where the suggested build is beyond what the user can do."

## Milestone 7: Materials

**Goal:** an exact shopping and cutting plan.

- **Cut list.** Every part with final dimensions, material, edges to band, and a label that matches the 3D view. Drawers expand into front, sides, back and bottom.
- **Allowances.** Subtract clearances where parts meet, such as drawer slide gaps and shelf-pin play. `TODO(verify)` each value.
- **Sheet layout.** Pack parts onto 4x8 sheets with straight through-cuts only and a saw-kerf gap, and draw the diagram. For store-cut builds, map parts to stock board sizes with crosscuts only.
- **Hardware.** Rods and flanges, drawer slides, shelf pins, screws by type and count, wall fasteners from Milestone 8, edge banding by length.
- **Suggested materials.** One recommendation per grade with the reason, and one alternative.
- **Store links.** For each line, a link that opens a search for that item at nearby stores, and a list of the closest stores. No live stock or prices.
- **Print view.** A printable cut list and sheet diagram.

**Done when:** the part dimensions in the cut list add up to the measured zone with no gaps, checked by a test, and you would trust the list enough to buy from it.

**Ask Claude Code:** "Review my sheet-packing function. Find an input where parts overlap on a sheet or a cut cannot be made in one pass."

## Milestone 8: Wall mounting

**Goal:** every unit is fixed to the wall safely, with or without a stud where you want it.

**The approach.** Do not rely on a stud being exactly where a part needs one. Use one of these:

1. **Floor-standing towers.** Panels stand on the floor and carry the weight down. Wall fasteners only stop the unit tipping.
2. **A continuous wall cleat.** A strip of wood screwed into every stud it crosses. Shelves and panels then fix to the cleat anywhere along it, so stud positions stop mattering for the parts themselves.

**In the app.**

- The user marks stud positions during measuring. Offer the common spacing as a starting guess once the first stud is found, and make every position editable.
- The engine places each cleat fastener at a marked stud.
- Where a fastener is needed and no stud is within reach, the engine picks an anchor for the wall type and the load on that fastener, and adds it to the hardware list. `TODO(verify)` every rating against the anchor manufacturer's data.
- Where no safe anchor exists for the load, the buildability check fails with the fix: add a cleat, add a floor-standing panel, or move the part.
- The instructions show each fastener on the 3D wall with its type: screw into stud, or named anchor.

**Done when:** for any design, every wall-fixed part has a listed fastener at each fixing point, and no hanging rod is carried by drywall anchors alone.

**Ask Claude Code:** "List the published sources I should use for anchor ratings and shelf spans, and mark which values in the engine still say TODO(verify)."

## Milestone 9: Instructions

**Goal:** step-by-step 3D instructions generated from the design.

- Build an assembly graph: parts are nodes, joints are edges. Each joint has a method, fasteners, tools and the joints that must come first.
- Order the steps by sorting the graph, grouped into phases: remove what is there, cut, pre-drill, mount cleats, set panels, fix shelves, build and fit drawers, hang rods, place adjustable shelves, hang doors.
- Each step shows the parts highlighted, an animation into place, fastener positions, the tool, a one-line caption and a check to make before moving on.
- One animation template per joint method. A new layout needs no new animation work.
- Viewer controls: next and back, replay, exploded view, finished parts shown as a ghost.

**Done when:** your own closet design produces a complete set of steps you could follow without the editor open.

**Ask Claude Code:** "Given this assembly graph, explain why the steps came out in this order, and find a design where the order would be impossible to build."

## Milestone 10: Photo, polish and deploy

- Photo upload, with the vision model reading rough dimensions and obstacles through `DiwhAIService`.
- The photo projected onto the room walls so the scene looks like the user's own space.
- AR preview on supported Android phones.
- Deploy to AWS.
- More room presets.

---

## Wall mounting: the short version for your own build

1. Find the studs with a stud finder, then confirm each one with a small test hole or a strong magnet on the drywall screws. Mark the centre of each.
2. Studs are usually evenly spaced, so once you have two, the rest are easy to predict and check.
3. Screw a wall cleat into every stud it crosses, level, at the height of each shelf line. Use screws long enough to pass through the cleat and drywall and bite well into the stud.
4. Fix shelves and panels to the cleat wherever your design needs them.
5. Let towers stand on the floor so the weight goes down, and fix them to the cleat or a stud at the top to stop tipping.
6. Where a fixing point has no stud and no cleat, use an anchor made for hollow walls and rated above the load, following the rating on its packaging. Plain plastic plugs are not suitable for loaded shelves.
7. Never hang a clothes rod from drywall anchors alone. Rod ends go into a panel, a cleat on studs, or a stud.
