# Santa VS the IDF

A 3/4 top-down action shooter and political satire. Santa's sleigh is shot down while delivering presents to Gaza, Rudolph does not survive the crash, and Santa goes to war on the ground to clear the skies and save Christmas.

See [Design_Doc.md](Design_Doc.md) for the full design and [MILESTONES.md](MILESTONES.md) for the build plan and progress.

**Status:** the vertical slice is complete. It plays from start to finish: title screen, Act 0, the **EMP** level, **THE IRON DOME** boss, then the end-of-slice screen, with synthesized sound effects, screen shake and hit-stop. It holds 60 fps on a desktop GPU. It is becoming a hardcore tactical shooter (MILESTONES.md, M15 to M21). Done so far:

- body zones, bleeding and armor (M15);
- drones that flush Santa out of cover (M16);
- hold to aim, recoil and gunfire noise (M17);
- guns built from parts, so far only through the test yard's `&build=` (M18).

Next come the workshop where Santa builds his gun, a tutorial at the crash site, and a balance pass.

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
npm run smoke      # builds, plays the game in headless Chrome (including the whole slice, start to finish), fails on console errors, saves screenshots to smoke-output/
npm run perf       # builds, plays the busiest fights and the densest stretch of the level on the real GPU, and reports frame times
```

`npm run smoke -- encounter boss` runs only the smoke scenarios named. `npm run check` runs the typecheck, the unit tests and the smoke tests. `npm run perf` is separate because its results depend on the machine.

## Playing

The game opens on the title screen. **Start** plays Act 0 and then the slice. **Continue** restarts the furthest stage reached. Settings (music and sound-effect volume, screen shake) and progress are kept in the browser's `localStorage`. Esc, P, Start or the on-screen button pauses.

Santa fights with a rifle (hold the left mouse button or RT, reload with R or B) and throws presents that explode (G or LB). Holding the right mouse button or LT brings the gun up: Santa slows, the crosshair's ticks close in, and the camera pushes toward the aim. Held fire climbs, so short bursts land where the crosshair is. With the mouse, the crosshair also picks the height: put it on a head and aimed rounds go for the head. Gunfire is loud, and it alerts every soldier in earshot. The candy-cane hook is F or RB. Armor shrugs off the rifle, so the Iron Dome's batteries and radar truck need presents. The in-game Controls screen lists every binding.

Santa dies fast, and so does everyone he shoots. Every round has a height and strikes a body zone. A headshot kills; a chest hit usually does; the stomach can take one hit, not three. Arm and leg hits bleed, spoil his aim and slow him. Helmets and plates stop some rounds. Field dressings (H or d-pad down, three a mission) stop the bleeding, and cookies restore blood. Cover stops every bullet, but only for a while: soldiers who lose sight of Santa radio for a drone (RADIO, top right). The kamikaze drone's red line and whine give a moment to shoot it or dash aside. The HUD's body diagram shows each wound.

Browsers keep a page silent until it is clicked or a key is pressed, so the sound starts on the first press. A gamepad button does not count for this.

## Levels and sandboxes

For development, a query string skips the title and jumps straight to a stage or a test screen:

- `?level=emp`: the EMP level. Sabotage three relays (E / X), plant the EMP device at the radar mast, hold the area while it charges, detonate it
- `?boss=iron-dome`: THE IRON DOME. Three phases: take out the interceptor batteries (get inside their minimum range), destroy the mobile radar (break line of sight, EMP it), then get through the opening in the Dome's shell and overload it from inside
- `?sandbox=dummies`: the test yard with training dummies, for trying the weapons
- `?sandbox=encounter`: the test yard with the EMP level's enemy squad (Tech Soldiers, a Shield Operator, a Drone)
- `?sandbox=emp`: EMP devices: canisters to shoot next to a Shield Operator and a Drone, a relay to sabotage (E / X), and a jammer pylon in the far corner
- `?sandbox=drones`: the drone range. Santa starts in a closed bunker. A kamikaze drone dives at him, then the soldiers outside, who cannot see him, radio for a bomb drone
- `&build=caliber:.50,barrel:2.5,magazinePosition:top` after any test yard above: Santa carries that gun. Slots left out come from the starting rifle. The slots are `caliber`, `action`, `barrel` (inches), `magazinePosition`, `magazineSize`, `stock`, `optic`, `muzzle` and `foregrip`; the choices are in `src/content/gunParts.ts`
- `?sandbox=gun`: the gunsmith's showcase builds, drawn from their parts with their numbers, including the one build that is refused (a bullpup without a stock). `&build=…` shows one build instead
- `?sandbox=gallery`: every 3D model on a grid with its size and facing (`&filter=crate` narrows it down, `&turn=90` turns every model, `&clip=Run&t=0.3` poses the animated ones)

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
src/content/   Level and boss data, the Act 0 story, enemy barks, gun parts
src/game/      The simulation that ties it all together, the mission runners (the level's objectives and checkpoints, the boss's phases), gun stats from parts
src/sandbox/   Test screens (test yard, model gallery, gun gallery)
src/ui/        HUD, threat arrows, bark bubbles, menus
scripts/       Smoke-test and performance tooling
tests/         Unit tests
```

## Known issues

- **Sound and gamepads.** A gamepad button does not count as the first press that browsers wait for, so a gamepad-only player hears nothing until a key press or click.
- **Rare hitches.** The draw can spike to about 30 ms the first time some effects appear (most likely shader compilation), which can cost a single frame.
- **Performance coverage.** Frame times are measured on one desktop GPU (a Radeon RX 5700 XT). Laptops and integrated graphics are untested.
- **Placeholder content.** Every sound effect is synthesized, there is no title logo, and the Act 0 cards are text only. ART_NEEDED.md lists what to look for.
- **The Act 0 bell.** It rings a moment after the card where Rudolph dies appears. Skipping ahead quickly lets it ring over the next card.
- **Balance.** The numbers follow written rules (`tests/balance.test.ts`) and a scripted player's runs. No person has playtested them yet.

## Credits and licenses

Code and music are MIT licensed (see [LICENSE](LICENSE)). People are credited in [Credits.txt](Credits.txt), which also carries attributions for any CC-BY art.
