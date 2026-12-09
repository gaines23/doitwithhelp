# DIWH (Do It With Help)

DIWH is a web app that takes a DIYer from a photo of a space to built-in storage they have built themselves. The user designs the storage in 3D, gets an exact materials list, and follows step-by-step 3D instructions.

v1 covers built-in storage with reach-in closets as the first room preset. The engine must not be closet-specific.

## How to work in this repo

Melissa is a senior full-stack engineer and is building this herself to get back into hands-on coding. Claude Code is the backup, not the driver.

- Default to explaining and reviewing. Write code only when asked to, or when asked to unblock a specific step.
- When you do write code, keep the change small and scoped to the request. Do not refactor or improve nearby code unprompted. Fix bugs you find, and ask about anything else.
- Before starting a new feature or choosing an approach, state the strongest objection or simpler alternative first, then wait for a decision.
- Ask before any write to the repo that was not explicitly requested.
- Follow `docs/BUILD_GUIDE.md` for milestone order. Do not jump ahead to a later milestone.
- If a structural number is needed (shelf span, fastener load, anchor rating), do not invent it. Leave a `TODO(verify)` with the source it must come from.

## Stack

- **Backend:** Python 3.13, Django 6.1, Django REST Framework 3.18, PostgreSQL 18.
- **Frontend:** React 19 with plain JSX (`.jsx`, no TypeScript), Vite, react-three-fiber 9 and drei for 3D; react-router; MUI v9 (current major, on Emotion) for components, with one theme built from the prototype's palette; Tailwind CSS v4 via @tailwindcss/vite. MUI styles are wrapped in a CSS layer (StyledEngineProvider enableCssLayer) with the order `@layer properties, theme, base, mui, components, utilities;` so Tailwind utilities override MUI.
- **Local dev:** Docker Compose runs Postgres, Django and Vite. Python 3.13 and Node 26 exist only inside the containers, not on the Mac.
- **Hosting:** Railway now, AWS later. One service: the root `Dockerfile` builds the React app and Django serves it with WhiteNoise, so the app and the API share one origin. Railway settings live in its dashboard, not in a config file.
- **Photos:** Railway Buckets (S3-compatible) now, S3 later.
- **AI:** one multimodal model call per photo, routed through a single `DiwhAIService` class. No other code calls a model directly.

## Local ports

| Service | Host port |
|---|---|
| Postgres | 5435 |
| Django | 8000 |
| Vite | 5175 |

## Conventions

- Serializer classes use the `Ser` suffix (`DesignSer`).
- Views are `APIView` subclasses with `SessionAuthentication`.
- Updates use `PUT` with `partial=True`.
- Timestamp fields end in `_on`, not `_at`: `created_on`, `updated_on`, `deleted_on`.
- Soft delete with a `deleted_on` timestamp. Never hard-delete user data.
- All API routes live under `/api/`.
- Styling split: MUI for interactive components (inputs, buttons, dialogs, menus, snackbars), with app-wide component looks in createTheme overrides. Tailwind via className for layout, spacing, sizing and one-off tweaks, and `slotProps.<slot>.className` for a component's interior slots. sx only when a value must come from the theme at runtime and no Tailwind token covers it. Design tokens live once, in the MUI theme with cssVariables: true, mapped into Tailwind's @theme; never define a colour, radius or spacing value in both.
- All lengths are stored as integers in units of 1/32 inch. Convert at the display edge only.
- Coordinates: `x` runs left to right across the zone, `y` is height from the floor, `z` is depth from the back wall.
- Frontend packages are added inside the container: `docker compose exec frontend npm install <package>`.
- Python packages are pinned exactly (`==`) in both `backend/requirements.txt` and `backend/requirements-dev.txt`, dev tools included, then the backend is rebuilt. Unpinned tools change their rules between rebuilds.
- Linters: ruff for the backend, oxlint for the frontend (it came with the Vite template and runs as `npm run lint`).

## Repo layout

```
docker-compose.yml   local dev: db, backend, frontend
Dockerfile           production image (Railway): builds the SPA, serves it from Django
backend/
  Dockerfile         dev image
  diwh/              Django project: settings, urls, health and SPA views
  accounts/          custom User; login, signup, session
  designs/           Design model, API, autosave
  engine_api/        thin endpoints that persist engine output (materials, steps)
  ai/                DiwhAIService and the photo-reading prompt
frontend/
  Dockerfile         dev image
  src/
    engine/          pure JS, no React (see "Where the logic lives")
      index.js       entry point: the only engine import the UI uses
      schema.js      design shape, schema_version, units, the rounding rule
      geometry/      sections, overlaps (sync)
      validate/      buildability checks (sync)
      solve/         layout templates and scoring (async)
      materials/     cut list, sheet packing (async)
      assembly/      step graph (async)
      fixtures/      golden cases: design in, expected output out
    scene/           react-three-fiber components (room, parts, doors, contents)
    pages/           Login, Designs, Materials, Instructions
      Editor/        the editor page and editor-only code: autosave, selection, handles, edit panel
    test/            Vitest setup
docs/
  BUILD_GUIDE.md     milestones, in order
  SETUP_MILESTONE_0.md
  index.html         single-file three.js prototype, the reference for behaviour
```

`designs/`, `engine_api/` and `ai/`, and the engine subfolders, are created in the milestones that need them.

## Where the logic lives (decided 2026-11-12)

For v1 the engine is pure JavaScript in `frontend/src/engine/`. Django stores designs, handles accounts, makes the AI call, and persists engine output. The editor needs validation on every drag, so that part must run in the browser.

The engine is built so a server-side solver (Python, or the same JS run under Node) can replace parts of it later without changing the UI. These rules hold:

1. **The contract is the interface.** Engine functions take a design document (`schema_version`, `zone`, `parts`, all lengths as integers in 1/32") and return plain JSON. It is the same shape Django stores.
2. **One entry point.** The UI imports only from `engine/index.js`, never from engine internals.
3. **Hot path is synchronous.** `geometry/` and `validate/` are synchronous and always run in the browser.
4. **Cold path is async.** `solve/`, `materials/` and `assembly/` return Promises even while they are in-browser JS, and the UI shows loading states for them. They can later move to a Web Worker or behind `/api/engine/` without touching components.
5. **Pure and deterministic.** No React, DOM, clock or randomness. Integer arithmetic. Round only through the helper in `engine/schema.js`, which rounds half up (implemented as `Math.floor(x + 0.5)` in JS and `math.floor(x + 0.5)` in Python, so both agree even at float edge cases). Never call `Math.round` or Python's `round()` in engine code: `round()` rounds half to even, and `Math.round` differs from `floor(x + 0.5)` at some float edge cases.
6. **Golden fixtures.** `engine/fixtures/` holds JSON cases: a design in and the expected output. Every engine change adds or updates fixtures. A future port must pass all of them before it replaces anything. When a backend implementation arrives, mount this folder read-only into the backend container.
7. **Performance.** Run validation when the design state changes, never inside a react-three-fiber `useFrame`. During a drag, update positions every frame but validate at most once per animation frame. Memoize derived data (such as sections) against the `zone` and `parts` objects, which every edit replaces, not against `version`, which changes only when the server saves. No Web Worker until profiling shows the need.

## Domain model

A **Design** belongs to a user and holds:

- `name`
- `zone`: width, height, depth, each tagged `estimated`, `entered` or `measured`, plus obstacles and stud positions per wall
- `doors`: current type and planned type (`none`, `sliding`, `bifold`, `hinged`, `pocket`, `accordion`)
- `finish`
- `tool_profile`: answers to the tool questions. The grade is derived from the answers and never stored.
- `parts`: the list below, stored as JSON

**Parts** (all positions in zone coordinates):

| Type | Fields | Notes |
|---|---|---|
| `panel` | `x`, `h`, `z`, `d` | Vertical divider standing on the floor. Panels define sections. |
| `shelf` | `x0`, `x1`, `y`, `z`, `d`, `contents` | `y` is the top surface. |
| `rod` | `x0`, `x1`, `y`, `z`, `contents` | |
| `drawer` | `x0`, `x1`, `y0`, `h`, `z`, `d`, `contents` | |
| `divider` | `x`, `y0`, `h`, `z`, `d` | Short vertical divider on a shelf or between drawers. |
| `kick` | `x0`, `x1`, `h`, `z` | Toe kick under a drawer stack. |

Every part also has an `id`, unique within the design and unchanged for the life of the part. `z` is the distance from the back wall to the part's back face, or to a rod's centre line. `d` is the depth from front to back, so the front face is at `z + d`. All fields are always stored: code that reads parts never fills a missing field with a default, so changing a template's starting values never moves a saved design.

A **section** is the space between two panels, or between a panel and a side wall. Sections are derived from panels and never stored.

`contents` is display-only (`folded`, `shoes`, `bins`, `mixed`, `short`, `long`, `none`). It affects clearance checks and nothing in the cut list.

## Rules the engine must hold

1. AI reads photos and ranks options. It never produces or changes geometry.
2. Nothing estimated reaches a cut list. Materials and instructions require `measured` dimensions.
3. A design must pass the buildability check before the materials step opens.
4. The cut list, hardware list and steps are derived from the design and can be regenerated at any time. The design is the only source of truth.
5. Joinery is a property of each joint. The skill grade picks the method per joint type.
6. Every load-bearing wall fastener lands in a stud, or uses an anchor chosen for the wall type and load. See the wall mounting section of the build guide.

## Screens

1. **Login / sign up.** Email and password, Django session auth.
2. **My designs.** List, open, rename, duplicate, delete (soft).
3. **Editor.** The 3D playground from the prototype, with continuous autosave.
4. **Check and measure.** Buildability problems to fix, then guided tape measurements.
5. **Tools.** Questions about tools owned and experience. Every question accepts "I don't know yet".
6. **Materials.** Cut list, sheet layout, hardware, suggested materials, store links.
7. **Instructions.** Step-by-step 3D build, including wall mounting.

## Reference prototype

`docs/index.html` is a single-file three.js prototype. It is the reference for how the editor should behave: layouts, flip, resize handles, add, duplicate, split with divider, contents, doors, drawers, autosave and multiple designs.

Port its behaviour. Do not port its structure: it is one file with global state, and it has no overlap checking. Known gaps in it are listed at the top of the build guide.

## Commands

Run from the repo root.

```
# start everything: db :5435, backend :8000, frontend :5175
docker compose up --build

# migrations
docker compose exec backend python manage.py makemigrations
docker compose exec backend python manage.py migrate

# add a frontend package
docker compose exec frontend npm install <package>

# tests and lint
docker compose exec backend pytest
docker compose exec backend ruff check .         # ruff
docker compose exec frontend npm run test:run    # vitest
docker compose exec frontend npm run lint        # oxlint

# production image, as Railway builds it
docker build -t diwh-prod .
```
