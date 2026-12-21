# Santa VS the IDF

A 3/4 top-down action shooter and political satire. Santa's sleigh is shot down while delivering presents to Gaza, Rudolph does not survive the crash, and Santa goes to war on the ground to clear the skies and save Christmas.

See [Design_Doc.md](Design_Doc.md) for the full design and [MILESTONES.md](MILESTONES.md) for the build plan and progress.

**Status:** vertical slice in progress. It plays from start to finish: title screen, Act 0, the **EMP** level, **THE IRON DOME** boss, then the end-of-slice screen. It has synthesized sound effects, screen shake and hit-stop. Polish and a balance pass come next (see MILESTONES.md).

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

`npm run smoke -- encounter boss` runs only the smoke scenarios named.

## Playing

The game opens on the title screen. **Start** plays Act 0 and then the slice. **Continue** restarts the furthest stage reached. Settings (music and sound-effect volume, screen shake) and progress are kept in the browser's `localStorage`. Esc, P, Start or the on-screen button pauses.

Browsers keep a page silent until it is clicked or a key is pressed, so the sound starts on the first press. A gamepad button does not count for this.

## Levels and sandboxes

For development, a query string skips the title and jumps straight to a stage or a test screen:

- `?level=emp`: the EMP level. Sabotage three relays (E / X), plant the EMP device at the radar mast, hold the area while it charges, detonate it
- `?boss=iron-dome`: THE IRON DOME. Three phases: take out the interceptor batteries (get inside their minimum range), destroy the mobile radar (break line of sight, EMP it), then get through the opening in the Dome's shell and overload it from inside
- `?sandbox=dummies`: the test yard with training dummies, for trying the weapons
- `?sandbox=encounter`: the test yard with the EMP level's enemy squad (Tech Soldiers, a Shield Operator, a Drone)
- `?sandbox=emp`: EMP devices: canisters to shoot next to a Shield Operator and a Drone, a relay to sabotage (E / X), and a jammer pylon in the far corner
- `?sandbox=gallery`: every 3D model on a grid with its size and facing (`&filter=crate` narrows it down)

## Layout

```
Assets/        Music, models and sound effects (served as static files)
src/app/       Engine setup, screen flow, the shared play loop, the title / story / level / boss screens, menus, the save
src/audio/     Music, and the sound effects: synthesized recipes, the player, which event makes which sound
src/assets/    Model manifest and loader (toon conversion, normalization)
src/core/      Game loop, input, math helpers
src/render/    Three.js renderer, toon shading, outlines, camera and screen shake, entity views, effects
src/world/     Collision, level geometry, enemy pathfinding
src/entities/  Santa, enemies, projectiles, pickups
src/systems/   Cross-cutting gameplay systems (EMP, combat)
src/content/   Level and boss data, the Act 0 story, enemy barks
src/game/      The simulation that ties it all together, and the mission runners (the level's objectives and checkpoints, the boss's phases)
src/sandbox/   Test screens (test yard, model gallery)
src/ui/        HUD, threat arrows, bark bubbles, menus
scripts/       Smoke-test tooling
tests/         Unit tests
```

## Credits and licenses

Code and music are MIT licensed (see [LICENSE](LICENSE)). People are credited in [Credits.txt](Credits.txt), which also carries attributions for any CC-BY art.
