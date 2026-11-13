# Task: cleanup pass and engine rules

Melissa asked for this. For this task only, you may edit the files named here without asking first. Don't commit, push or create branches. Every other rule in `CLAUDE.md` still applies.

## 1. Pin the dev tools

Run `docker compose exec backend pip freeze`. In `backend/requirements-dev.txt`, change every package line (`pytest`, `pytest-django`, `ruff`) to the exact installed version with `==`. Keep the `-r requirements.txt` line.

Rebuild and check:

```bash
docker compose up -d --build backend
docker compose exec backend pytest
docker compose exec backend ruff check .
```

## 2. Delete the template README

Delete `frontend/README.md`. Leave the root `README.md` as it is.

## 3. Update CLAUDE.md

Change only the parts below. Keep everything else as it is, including any fixes you made to the Commands section during setup.

### 3a. Conventions

Replace the bullet that starts "Frontend packages are added inside the container" (it also covers Python packages) with these three bullets:

```markdown
- Frontend packages are added inside the container: `docker compose exec frontend npm install <package>`.
- Python packages are pinned exactly (`==`) in both `backend/requirements.txt` and `backend/requirements-dev.txt`, dev tools included, then the backend is rebuilt. Unpinned tools change their rules between rebuilds.
- Linters: ruff for the backend, oxlint for the frontend (it came with the Vite template and runs as `npm run lint`).
```

### 3b. Repo layout

Replace the `src/` block under `frontend/` with:

```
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
    editor/          selection, handles, edit panel, autosave
    pages/           Login, Designs, Editor, Materials, Instructions
    test/            Vitest setup
```

Change the sentence right after the layout block to:

```markdown
`designs/`, `engine_api/` and `ai/`, and the engine subfolders, are created in the milestones that need them.
```

Don't create those folders now.

### 3c. Where the logic lives

Replace the whole section "Where the logic lives (decision to confirm)", heading included, with:

```markdown
## Where the logic lives (decided 2026-11-12)

For v1 the engine is pure JavaScript in `frontend/src/engine/`. Django stores designs, handles accounts, makes the AI call, and persists engine output. The editor needs validation on every drag, so that part must run in the browser.

The engine is built so a server-side solver (Python, or the same JS run under Node) can replace parts of it later without changing the UI. These rules hold:

1. **The contract is the interface.** Engine functions take a design document (`schema_version`, `zone`, `parts`, all lengths as integers in 1/32") and return plain JSON. It is the same shape Django stores.
2. **One entry point.** The UI imports only from `engine/index.js`, never from engine internals.
3. **Hot path is synchronous.** `geometry/` and `validate/` are synchronous and always run in the browser.
4. **Cold path is async.** `solve/`, `materials/` and `assembly/` return Promises even while they are in-browser JS, and the UI shows loading states for them. They can later move to a Web Worker or behind `/api/engine/` without touching components.
5. **Pure and deterministic.** No React, DOM, clock or randomness. Integer arithmetic. Round only through the helper in `engine/schema.js`, which rounds half up (toward positive infinity, like `Math.round`; the Python equivalent is `math.floor(x + 0.5)`). Never call `Math.round` directly in engine code, because Python's `round()` rounds half to even and the two would disagree.
6. **Golden fixtures.** `engine/fixtures/` holds JSON cases: a design in and the expected output. Every engine change adds or updates fixtures. A future port must pass all of them before it replaces anything. When a backend implementation arrives, mount this folder read-only into the backend container.
7. **Performance.** Run validation when the design state changes, never inside a react-three-fiber `useFrame`. During a drag, update positions every frame but validate at most once per animation frame. Memoize derived data (such as sections) against the design's version. No Web Worker until profiling shows the need.
```

### 3d. Commands

Add a trailing comment to the three test and lint lines, keeping the commands themselves as they are: `# ruff` after `ruff check .`, `# vitest` after `npm run test:run`, `# oxlint` after `npm run lint`.

## 4. Report

- The diff of `CLAUDE.md`.
- The new `backend/requirements-dev.txt`.
- The `pytest` and `ruff check` output after the rebuild.
