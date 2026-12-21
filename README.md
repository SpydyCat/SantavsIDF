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

## Layout

```
Assets/        Music, models and sound effects (served as static files)
src/core/      Game loop, input, math helpers
src/render/    Three.js renderer, toon shading, outlines, camera
src/world/     Collision and level geometry
src/entities/  Santa, enemies, projectiles, pickups
src/systems/   Cross-cutting gameplay systems (EMP, combat)
src/content/   Level and boss data
src/ui/        HUD and menus
scripts/       Smoke-test tooling
tests/         Unit tests
```

## Credits and licenses

Code and music are MIT licensed (see [LICENSE](LICENSE)). People are credited in [Credits.txt](Credits.txt), which also carries attributions for any CC-BY art.
