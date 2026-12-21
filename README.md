# Santa VS the IDF

A 3/4 top-down action shooter and political satire. Santa's sleigh is shot down while delivering presents to Gaza, Rudolph does not survive the crash, and Santa goes to war on the ground to clear the skies and save Christmas.

See [Design_Doc.md](Design_Doc.md) for the full design and [MILESTONES.md](MILESTONES.md) for the build plan and progress.

**Status:** pre-production. The first goal is a vertical slice: the **EMP** level followed by **THE IRON DOME** boss.

## Tech

- TypeScript (strict), [Vite](https://vite.dev), [Three.js](https://threejs.org)
- Vitest for unit tests
- playwright-core driving the locally installed Chrome for smoke tests

## Running it

Requires Node 20 or newer.

```sh
npm install
npm run dev        # dev server with hot reload
npm run build      # production build into dist/
npm run preview    # serve the production build
```

## Checks

```sh
npm run typecheck  # strict TypeScript, no emit
npm test           # unit tests
npm run smoke      # builds, boots the game in headless Chrome, fails on console errors, saves screenshots to smoke-output/
```

`npm run smoke -- encounter` runs a single smoke scenario by name.

## Levels and sandboxes

Until the title screen and level flow exist (M9), the game boots into a screen chosen with a query string:

- `?level=emp`: the EMP level. Sabotage three relays (E / X), plant the EMP device at the radar mast, hold the area while it charges, detonate it
- `?boss=iron-dome`: THE IRON DOME. Three phases: take out the interceptor batteries (get inside their minimum range), destroy the mobile radar (break line of sight, EMP it), then get through the opening in the Dome's shell and overload it from inside
- *(none)*: the test yard with training dummies, for trying the weapons
- `?sandbox=encounter`: the test yard with the EMP level's enemy squad (Tech Soldiers, a Shield Operator, a Drone)
- `?sandbox=emp`: EMP devices: canisters to shoot next to a Shield Operator and a Drone, a relay to sabotage (E / X), and a jammer pylon in the far corner
- `?sandbox=gallery`: every 3D model on a grid with its size and facing (`&filter=crate` narrows it down)

## Layout

```
Assets/        Music, models and sound effects (served as static files)
src/app/       Engine setup, the shared play loop, the level and boss screens
src/audio/     Music
src/assets/    Model manifest and loader (toon conversion, normalization)
src/core/      Game loop, input, math helpers
src/render/    Three.js renderer, toon shading, outlines, camera, entity views
src/world/     Collision, level geometry, enemy pathfinding
src/entities/  Santa, enemies, projectiles, pickups
src/systems/   Cross-cutting gameplay systems (EMP, combat)
src/content/   Level and boss data, enemy barks
src/game/      The simulation that ties it all together, and the mission runners (the level's objectives and checkpoints, the boss's phases)
src/sandbox/   Test screens (test yard, model gallery)
src/ui/        HUD, threat arrows, bark bubbles, menus
scripts/       Smoke-test tooling
tests/         Unit tests
```

## Credits and licenses

Code and music are MIT licensed (see [LICENSE](LICENSE)). People are credited in [Credits.txt](Credits.txt), which also carries attributions for any CC-BY art.
