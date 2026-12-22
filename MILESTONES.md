# Santa VS the IDF: Milestones

Vertical slice scope (Design Doc §11): **EMP level → THE IRON DOME boss**, plus the menus and story framing around them.

Legend: `[ ]` to do · `[x]` done and verified.

## Definition of done (every milestone)

A milestone is checked off only when all of these pass:

1. `npm run typecheck` reports no errors (strict TypeScript).
2. `npm test` passes (Vitest unit tests for every pure-logic system the milestone adds).
3. `npm run build` produces a production bundle.
4. `npm run smoke` passes: it loads the built game in the installed Chrome, drives it with scripted input, fails on any console error, and saves screenshots that I look at.
5. The change is committed and pushed to `main`.

## Decisions (Q&A, 2026-12-21)

| Topic | Decision |
| ----- | ----- |
| Engine | TypeScript (strict) + Vite + Three.js |
| Tests | Vitest (logic) + playwright-core driving the installed Chrome (smoke tests and screenshots) |
| Art | Free CC0 / CC-BY asset packs. CC-BY attributions go in `Credits.txt`. Anything not found is logged in `ART_NEEDED.md` and gets a primitive stand-in until real art exists. |
| Slice | EMP level → THE IRON DOME boss |
| Git | Commit and push to `main` after each verified milestone |

## Architecture in one paragraph

The simulation is 2D on the ground plane (x, z) and Three.js draws it in 3D. Game logic never reads Three.js objects; each entity has a view that copies its state to a mesh, so all logic is unit-testable in Node. The simulation runs at a fixed 60 Hz step. The **no-off-screen-hits rule** (Design Doc §4.4) is enforced in code, not left to level design: an enemy may only start a windup or fire while its position projects inside the camera frame, and any telegraphed off-screen source shows an edge indicator.

---

## M0: Plan and docs

- [x] `MILESTONES.md` (this file)
- [x] `README.md`: what the game is, how to run, folder layout
- [x] `Claude.md`: add the tech-stack decisions
- [x] Commit and push

## M1: Scaffold and render core

**How:** `package.json` scripts (`dev`, `build`, `typecheck`, `test`, `smoke`), strict `tsconfig.json`, `vite.config.ts` serving `Assets/` as the public folder with a relative base path so the build runs from any host. `index.html` holds the canvas and a DOM overlay root for UI.

- [x] `src/core/Loop.ts`: fixed-timestep accumulator with a frame-time clamp (no spiral of death)
- [x] `src/render/toon.ts`: 3-band gradient map and a toon material factory
- [x] `src/render/Renderer.ts`: WebGLRenderer, outline pass (inverted-hull `OutlineEffect`), resize handling
- [x] `src/render/CameraRig.ts`: fixed-angle 3/4 perspective camera, smooth follow with aim lead, guaranteed minimum visible ground area for any aspect ratio, `isOnScreen(point, margin)`
- [x] Test scene: ground and a few toon-shaded, outlined objects
- [x] `scripts/smoke.mjs`: headless Chrome boot, console-error check, screenshot
- [x] Unit tests: loop accumulator, `isOnScreen`

## M2: Input and movement

**How:** `src/core/Input.ts` maps keyboard, mouse and gamepad into one `InputState` (move vector, aim direction, fire, hook, dash, special, pause). Mouse aim raycasts the cursor onto the ground plane. Gamepad uses the standard mapping with radial deadzones; the last device touched decides the aim mode. `src/world/collision.ts` has circle-vs-box resolution and segment-vs-box raycasts for line of sight.

- [x] Input abstraction (keyboard + mouse + gamepad, edge-triggered buttons)
- [x] Collision: circle vs axis-aligned boxes, slide along walls, segment raycast
- [x] `src/entities/Santa.ts`: acceleration-based movement, facing the aim direction
- [x] Sleigh-bell dash: burst of speed, brief invulnerability, cooldown
- [x] Test arena with walls
- [x] Unit tests: collision resolution, raycast, dash timing, deadzone
- [x] Smoke: scripted keys move Santa, and a wall blocks him

## M3: Combat core

**How:** a small `Health` model shared by everything that can be hurt; a projectile system for presents and enemy shots; area damage with falloff for present explosions; a hit flash on the view.

- [x] Present launcher: wrapped-present projectiles that explode on contact (small area damage)
- [x] Candy-cane hook: fires, latches onto an enemy, pulls it in, stuns it, breaks shields
- [x] Christmas Spirit meter: fills from damage dealt and kills
- [x] Silent Night: spends a full meter to stun every on-screen enemy and clear enemy shots
- [x] Cookies-and-milk health pickups
- [x] Training-dummy enemy
- [x] Unit tests: damage and falloff, meter, hook, pickups
- [x] Smoke: fire at a dummy until it dies

## M4: Assets and art pass

**How:** stage the downloaded CC0/CC-BY packs, copy only the models used into `Assets/Models`, and list them in `src/assets/manifest.ts`. Each later milestone adds the models it uses (enemies in M5, level props in M7, boss parts in M8); sound effects are added in M10 when they are wired up. M4 was done before M5 because the assets arrived while M5 was starting. A loader wraps `GLTFLoader`, clones skinned models with `SkeletonUtils`, converts materials to toon materials, and drives animation clips. A preload screen shows progress.

- [x] Asset staging and selection (CC0 / CC-BY only, licenses verified from the pack files)
- [x] Manifest, loader, toon conversion, animation helper
- [x] Preload screen
- [x] Swap primitive stand-ins for models where art exists
- [x] CC-BY attributions added to `Credits.txt`
- [x] Gaps logged in `ART_NEEDED.md`
- [x] Smoke: every manifest asset loads with no errors, and the screenshot shows real art

## M5: Enemies and AI

**How:** one enemy state machine (idle → alert → reposition → windup → fire → cooldown, plus stunned and dead). Line of sight uses the M2 raycast. **Fire and windup are gated by `isOnScreen`.** Ranged enemies always show a visible windup.

**Built:** a shared `Enemy` base (sight and hearing, shouting to nearby allies, walking around walls on a flow field toward Santa, the on-screen check) with one small state machine per enemy type. Drone bombs are telegraphed blasts owned by the game, so they land even if the drone dies. Barks are rate-limited and only spoken on screen. The `encounter` smoke scenario re-checks every enemy windup and attack against the camera, independently of the AI. Try it with `?sandbox=encounter`.

- [x] Tech Soldier: laser-sight windup, then a short burst
- [x] Shielded Operator: front shield blocks presents (hook or EMP breaks it), close-range shove
- [x] Small Drone: flies over cover, drops bombs with a telegraphed ground circle
- [x] Off-screen indicators for telegraphed sources
- [x] Combat barks (satire of military PR language)
- [x] Unit tests: no windup or fire while off-screen, shield blocking arc, state transitions
- [x] Smoke: a mixed encounter plays out

## M6: EMP mechanic

**How:** `src/systems/Emp.ts` models a pulse (origin, radius, expansion time) that applies a timed **Scrambled** status to everything it reaches, friend or foe.

- [x] Santa scrambled: presents misfire (random spread, some fizzle)
- [x] Drones scrambled: they drop out of the sky
- [x] Shields scrambled: they fail
- [x] Laser sights scrambled: they wobble and shots go wide
- [x] Player-triggered pulses: shoot EMP canisters and sabotaged relays
- [x] Enemy-triggered pulses: jammer pylons pulse on a timer with a telegraph ring
- [x] Unit tests for every effect
- [x] Smoke: a pulse visibly disables a drone and a shield

**Built:** pulses come from three devices in `src/entities/devices.ts`: EMP canisters (shoot one and it bursts; other pulses chain into it), relays (sabotage up close with E / X, then step back before the overload) and jammer pylons (they count down and telegraph only while on screen, and can be shot down). A pulse spreads as a ring and touches each body once. A scrambled Santa sprays presents and some fizzle; scrambled drones crash, shields fail and laser sights wobble. The `emp` smoke scenario chains two canisters through a Shield Operator and a Drone, sabotages the relay, waits out the jammer and shoots it down. It also checks that no jammer ever pulses off screen. Try it with `?sandbox=emp`.

## M7: EMP level

**How:** a data-driven level file (`src/content/levels/emp.ts`) with geometry, sections, encounters, triggers and checkpoints. On death, Santa respawns at the last checkpoint and completed encounters stay cleared.

- [x] Layout: radar and electronic-warfare compound on the edge of the Strip, built dense (tight lanes, cover, no long empty runs)
- [x] Objective chain: sabotage 3 relay nodes → plant the EMP device at the radar mast → defend it while it charges → detonate
- [x] Encounters using all M5 enemies and M6 pulses
- [x] Checkpoints and respawn
- [x] 3 Rudolph memory items, each unlocking a short scene
- [x] PA announcements and environmental jokes
- [x] Music: "EMP"
- [x] Unit tests: objective progression, checkpoint restore
- [x] Smoke: scripted run from start to detonation

**Built:** play it with `?level=emp`. The level is pure data (`src/content/levels/emp.ts`): five bands from the fence breach to the radar plaza (container yard, comms block, motor pool, plaza), each a dense lane of cover with its own encounter. Relays sit off the main lane, and sabotaging all three opens the plaza gate. `src/game/LevelRunner.ts` runs the objective chain, checkpoints, memories and PA lines on top of the Game. A death rebuilds the Game from the last checkpoint and keeps cleared encounters, spent devices, sabotaged relays, found memories and Santa's spirit. A half-charged device is lost if Santa dies while defending; an armed one stays armed. The EMP device stalls while an enemy is within 5 m, and a ring turns red to show it. Three memory bells (a red nose glowing on a sleigh bell) open short Rudolph scenes and pause the game. Sixteen PA lines and ten signs carry the satire. The arena and the level now share one play loop (`src/app/playLoop.ts`). The `level` smoke scenario drives an autopilot through the whole level: every memory, every relay, then plant, defend and detonate. The `level-respawn` scenario dies at the breach and checks the restore.

**Scope note:** this is the slice cut, about 6 to 8 minutes for a first run. The design doc's length for this level is about 20 to 25 minutes. Reaching it is a later content pass: more bands and encounters in the same data format, with no new systems needed.

## M8: THE IRON DOME boss

**How:** following the Design Doc §13 draft (#3). `src/content/bosses/ironDome.ts` holds the arena and the fight's data: placements, the radar truck's route, PA lines. `src/game/IronDomeRunner.ts` runs the three phases. It shares a small mission base with `LevelRunner`, split out of it, for draining events, death and respawn, completion and PA lines. A death restarts the current phase. Every boss part is an `Enemy`, so presents, explosions, Silent Night, EMP pulses and the no-off-screen-hits rule apply to them unchanged. The hook damages them but cannot stun them.

- Phase 1 (`LauncherBattery`): three batteries. Each fires telegraphed missile salvos at Santa. Each also intercepts presents inside its coverage ring from a magazine of interceptors that reloads slowly. A present fired from inside a battery's minimum range cannot be caught. Santa wins by saturating the batteries or by getting close.
- Phase 2 (`RadarTruck`): a truck drives a loop around the dome while its radar cone sweeps. If the cone holds Santa in sight for a moment it locks on: the dome launches an interceptor drone and fires missile strikes at him for as long as the cone keeps him in sight, up to a couple of seconds. The drone guards the truck by flying into Santa's line of fire. Cover blocks the radar. EMP canisters along the route blind the radar and stop the truck.
- Phase 3 (`DomeCore`): an energy shell rises around the core with one gap that slowly turns. Santa and shots only cross the shell at the gap. Inside, the core fires bullet rings and a telegraphed purge. Every present explosion inside the shell feeds an overload meter, which drains when Santa stops. A full meter cracks the dome.

- [x] Phase 1: launcher batteries. Telegraphed ground-target missiles; interceptors shoot Santa's presents out of the air.
- [x] Phase 2: mobile radar with interceptor drones. A sweeping radar cone calls in drones.
- [x] Phase 3: the Dome core. Get inside and overload it with present explosions.
- [x] Boss health and phase HUD
- [x] Music: "THE IRON DOME"
- [x] Victory beat: the dome cracks
- [x] Unit tests: phase transitions, interceptor targeting, overload meter
- [x] Smoke: scripted boss kill

**Built:** play it with `?boss=iron-dome`. The fight is data (`src/content/bosses/ironDome.ts`) run by `src/game/IronDomeRunner.ts`, which shares `src/game/Mission.ts` (events, death and respawn, completion, PA lines) with the level runner. Phase 1: three batteries, each with a 9 m coverage ring, a 3.5 m minimum range and a magazine of four interceptors that reloads slowly. They fire telegraphed three-missile salvos (one aimed, one leading Santa, one scattered). Phase 2: the radar truck drives its loop while the cone sweeps. Holding Santa for 0.7 s locks it on; the dome then strikes and launches an interceptor drone (three at most) that hangs between the truck and Santa. Cover blocks the cone, the EMP canisters on the route blind it and stop the truck, and they come back 12 s after use. The drones go down with the truck. Phase 3: the shell (`src/world/ring.ts`) stops Santa, presents and the hook everywhere except at the turning gap. The core takes no damage. It fires bullet rings and a telegraphed purge, and only Santa's explosions inside the shell fill the overload. A full meter cracks the dome: shards, shockwaves, a last PA line and an ending card with the total spend. Every interceptor and missile adds $50,000 to the spend counter under the three-segment boss bar. A death restarts the current phase and keeps Santa's spirit. Eighteen PA lines carry the satire, and each phase change clears the PA queue so stale hints do not play. Tests: `tests/ironDome.test.ts` and `tests/ring.test.ts`. The `boss` smoke scenario plays the whole fight on autopilot and checks the interceptions, salvos, radar lock, all three phases, the crack, the music and that no hit came from off screen. The `boss-respawn` scenario dies in phase 1 and checks the restart.

## M9: Game flow and UI

**How:**

- One menu system for every screen. `src/ui/MenuStack.ts` keeps a stack of panels: title, story cards, pause, game over, level complete, settings, controls, credits.
  - Keyboard (arrows or WASD, Enter / Space / E, Esc), gamepad (d-pad or stick, A, B / Start) and mouse (hover and click) all move the same focus.
  - Opening or closing a panel flushes pending input, so the Esc or Space that closed a menu cannot leak into the game.
  - Panels that appear mid-combat ignore input for a moment.
- Screens get lifetimes. `runPlay` and every screen return a `stop()` that ends their loop and removes their views, HUD and DOM.
- `src/app/flow.ts` moves between screens: Title → Act 0 → EMP → THE IRON DOME → slice complete → Title.
  - The dev query strings (`?level=emp`, `?boss=iron-dome`, the sandboxes) still jump straight in.
  - The test yard moves to `?sandbox=dummies`.
- Act 0 is a short run of story cards: the crash, Rudolph, the official statement, the motto. It is text only and plays with no music. Art for it is listed in ART_NEEDED.
- Death no longer respawns on its own. After a short beat the mission waits on a game-over menu: retry from the checkpoint (restart the phase, in the boss), or quit to the title. The pause menu offers the same retry.
- A pause button in the HUD lets the mouse alone pause.
- Settings: music volume for now. SFX volume and screen shake move to M10, with the sounds and the shake they control.
- `src/app/save.ts` keeps the settings and progress in `localStorage`: the furthest stage, the Rudolph memories found, and whether the slice is complete. The data is parsed defensively and Vitest covers it.
- The credits screen imports `Credits.txt` at build time.

- [x] State flow: Title (Main Menu track) → Act 0 intro → EMP level → THE IRON DOME → slice-complete screen
- [x] Pause menu, game over with retry from checkpoint
- [x] Settings (music volume) and a controls screen
- [x] Credits screen (reads `Credits.txt`)
- [x] Save settings and progress to `localStorage`
- [x] Smoke: navigate every menu with keyboard only and with mouse only

**Built:** the game now opens on the title screen.
- **Flow:** `src/app/flow.ts` runs Title → Act 0 (`src/content/story/act0.ts`, seven cards played in silence) → EMP → THE IRON DOME → the end-of-slice screen (memories found, times down, the Dome's spend) → Title. Every screen returns a `stop()`, and the flow stops one screen before starting the next.
- **Menus:** `src/ui/MenuStack.ts` draws every menu and card. A slider adjusts with left / right or a click. Long text (the credits) scrolls with up / down or the wheel. A panel opening or closing flushes input, so the Esc that closes the pause menu cannot reopen it and the Space that picks Resume cannot dash.
- **Death:** a death no longer respawns on its own. After 1.6 s the mission pauses on SANTA IS DOWN with Retry from checkpoint (Restart phase in the boss) or Quit to title. The pause menu has the same retry until the mission is won.
- **Counters:** `Mission` counts deaths when they happen and retries separately, so the PA's respawn lines rotate per retry.
- **Save:** `src/app/save.ts` keeps the music volume, the furthest stage (the title offers "Continue: ..."), the memories found and whether the slice is complete. Unreadable or refused storage falls back to defaults.
- **Tests:** `tests/save.test.ts`, menu input in `tests/input.test.ts`, and game over and retry in the level and boss tests.
- **Smoke:**
  - `boot` checks the title. The test yard runs as `yard` at `?sandbox=dummies`.
  - `menus-keyboard`, `menus-mouse` and `menus-gamepad` drive the menus with one kind of input each. The gamepad is a fake installed before boot. Together they cover the title, settings, controls, credits, Act 0, pause and its sub-menus, quitting to the title, and the save surviving a reload.
  - `level` continues from its closing card into the boss. `boss` continues through the slice-complete screen back to the title.
  - `level-respawn` retries with the keyboard and `boss-respawn` with the mouse.

## M10: Audio and juice

**How:**

- **Synthesized SFX.** No free sleigh bells exist (see ART_NEEDED), and recorded packs cannot be fetched by script, so the effects are made in code with Web Audio. That fits the Design Doc's "cartoon-readable, not realistic" (§7).
  - `src/audio/synth.ts` has the building blocks: tones, noise, filters, envelopes, FM bells.
  - `src/audio/sounds.ts` names one recipe per sound.
  - `src/audio/Sfx.ts` plays them through an SFX volume. It pans by screen position, limits voices and throttles repeats such as automatic fire.
  - A recorded sample can replace any recipe later without touching the game code.
- **Which sound, which shake.** `soundsFor(event)` and `juiceFor(event)` are plain functions, covered by Vitest. They turn each game, mission and menu event into its sound cue and its screen shake or hit-stop.
- **Shake.** Shake is trauma-based and shifts the whole picture only while a frame renders. The on-screen test that enforces the no-off-screen-hits rule always sees the steady camera, and the shake stays smaller than that test's margin.
- **Hit-stop.** Hit-stop briefly holds the simulation on kills, on Santa being hit, and on boss breaks. Present hits are too frequent for it.
- **Rudolph motif.** The music fades out, one sleigh bell rings, then silence until the scene closes. It plays for the memory scenes, on the Act 0 card where Rudolph dies, and on the Iron Dome's closing card.
- **Particles:** hit sparks (white on a shield), sleigh-bell glints along a dash, and a pickup sparkle.
- **Settings:** SFX volume and screen shake are saved with the rest.
- **Smoke:** an `audio` scenario renders every sound offline in the browser and checks it is audible and does not clip. The level and boss runs check that their key sounds actually played.

- [x] SFX for every action and hit
- [x] SFX volume and screen-shake settings (moved from M9)
- [x] Rudolph motif (bell, then silence) for memory scenes
- [x] Screen shake, hit-stop, particles
- [x] Smoke: no audio errors, every sound renders

**Built:**

- **Sounds.** 41 sounds are synthesized with Web Audio (`src/audio/synth.ts`, `src/audio/sounds.ts`).
  - `Sfx` plays them through the sound-effect volume and a limiter. It pans each sound by its position on screen, varies the pitch of repeats, throttles rapid repeats and allows at most 24 voices.
  - Audio starts inside the first key press or click, as browsers require.
- **Which sound.** `soundsFor(event)` covers 30 event types. A test fails if any sound has nothing that plays it. Menus tick, confirm and go back. The PA chimes when its banner opens, not on every queued line.
- **Juice.** `juiceFor(event, santa)` sets shake and hit-stop.
  - Santa's own presents never shake the screen.
  - Hit-stop is at most 0.25 s, for the dome cracking.
  - The shake shifts the rendered picture by at most 0.035 of the half-screen, inside the on-screen test's 0.04 margin. A test sweeps the screen edges at four aspect ratios and confirms nothing that passed the test can be shaken out of frame. Moving the camera through the world instead failed that test on 21:9 screens.
- **Rudolph motif.** The music fades out and one bell rings. It plays for each memory scene (the music fades back when the scene closes), on the Act 0 card where Rudolph dies, and on the Iron Dome's closing card.
- **Particles.** White sparks when a shield blocks a hit. Gold glints where a dash starts and where a pickup is taken.
- **Settings.** Sound-effect volume and screen shake are saved with the music volume.
- **Smoke.** The new `audio` scenario:
  - checks no audio starts before the first press;
  - renders all 41 sounds offline in Chrome and checks each is audible and below clipping.

  The level run checks its key sounds played, that the three memories rang the bell once each, that the music came back, and that hit-stops landed. The boss run checks its sounds, the ending bell and the fade to silence.
- **Known issue (for M11).** Browsers do not count a gamepad button as a user gesture, so a gamepad-only player hears nothing until a key press or click. The music has the same limit.

## M11: Polish and ship the slice

**How:**

- **Balance, as rules.** The Design Doc sets no numbers, but its pillars set rules. `tests/balance.test.ts` checks them against the real tuning and the real simulation:
  - No one-shots: no single hit takes more than 35% of Santa's health.
  - Every attack is telegraphed for at least 0.5 s ("every hit the player takes is one they could have seen coming"). The Dome core's bullet ring fires without any warning today, so it gets a visible windup.
  - A dash clears every telegraphed blast.
  - Cookies heal more than any regular enemy's hit.
  - Time-to-kill with presents, measured in the simulation, stays within bands for each enemy, and the riot shield clearly matters.
  - An ignored Tech Soldier wears Santa down slowly; it does not kill him quickly.
- **Balance, measured.** The level and boss autopilots print telemetry: play time, damage taken, healing needed, kills. The numbers go in the Built note. A scripted player is not a person, so the user's playtest has the final say.
- **Performance, measured.** The play loop times every simulation step, every draw and the gap between frames, and counts draw calls. `npm run perf` plays the busiest fights in Chrome on the real GPU, because the smoke tests render in software. It is separate from `npm run check` because its results depend on the machine. Headless Chrome's frame pacing jitters even on an empty page, so a scene passes when under 1% of its frames miss a screen refresh and its CPU work leaves half of each frame free.
- **Full playthrough.** A `campaign` smoke scenario: title, Start, every Act 0 card, the EMP level, Continue, THE IRON DOME, the end of the slice, back to the title. It reuses the level and boss autopilots.
- **Docs.** README, CLAUDE.md, and a known-issues list.
- **Deploy.** Only after asking the user.

- [x] Balance pass on health, damage, timings
- [x] Performance check (target 60 fps, measured)
- [x] Full start-to-finish smoke playthrough
- [x] README and Claude.md updated; known issues listed
- [ ] (Ask first) GitHub Pages deploy

**Built:**

- **Balance rules.** `tests/balance.test.ts` has 7 tests, all passing:
  - The biggest single hit is the Dome's purge, at 34. There are no one-shots.
  - Every attack warns for 0.5 to 2.4 s. The Dome core's bullet ring had no warning at all, so a red ring now flares on the ground around the core for 0.6 s first. If the core leaves the screen during the flare, the flare starts again. The boss smoke run checks the flare happens and screenshots it. A first version tinted the core's glow instead; the screenshot showed it was hidden inside the dome model.
  - A dash carries Santa 3.6 units, past the largest dodgeable blast (2.25 including his radius).
  - Cookies heal 30, more than any regular enemy's hit (20 at most).
  - Measured in the simulation:
    - A Tech Soldier dies in 0.8 s of steady fire, and a drone in 0.4 s.
    - A Shield Operator dies in 0.8 s from behind, or once the hook or an EMP strips its shield. From the front it never dies.
    - Santa left alone with one enemy, not moving or firing, survives 35 s against a soldier, 19 s against a Shield Operator and 18 s against a drone.
- **Balance telemetry.** The scripted player never dodges. Over six level runs and seven boss runs:

  | | Play time | Damage taken | From the test cheat | Kills | Deaths |
  | ----- | ----- | ----- | ----- | ----- | ----- |
  | EMP level | 1.6 to 1.9 min | 21 to 49 (12 to 30 a minute) | 0 | 23 to 24 | 0 |
  | THE IRON DOME | 0.7 to 0.8 min | 99 to 156 (126 to 198 a minute) | 83 to 148 | 6 | 0 |

  The EMP level may be too easy; the boss is where dodging starts to matter. Nothing was retuned from a scripted player's numbers. This is the main question for a human playtest.
- **Performance.** `npm run perf` on a Radeon RX 5700 XT at 1280×720, over the idle test yard, the EMP squad and the boss's phase 1:
  - The final run missed no screen refresh in about 3,500 measured frames. An earlier run missed one, at a 32 ms draw spike in the squad fight.
  - The simulation step is at most 0.5 ms and the CPU side of the draw at most 4 ms (95th percentile).
  - At most 222 draw calls and 76,000 triangles a frame.
  - Draw spikes of up to about 30 ms happen now and then, most likely shader compilation the first time an effect appears. They are listed as a known issue.
- **Full playthrough.** The `campaign` smoke scenario plays title, Start, all 7 Act 0 cards (with one Rudolph bell), the EMP level, Continue, THE IRON DOME and the end of the slice, then returns to the title, which offers Continue. The level and boss runs count their sounds from their own start, so they pass both on their own and inside the campaign.
- **Docs.** The README has `npm run perf`, a known-issues list and a new status. CLAUDE.md describes the tests.
- **Deploy.** Not done. Waiting for the user's go-ahead.

## M12: Santa model rework (playtest feedback)

Playtest feedback (2026-12-21): Santa "feels like a mobile game"; his head is far bigger than his body. The J-Toastie model is a chibi with floating hands and feet and no arm or leg bones, so its proportions cannot be fixed in code.

**How:**

- **A new base.** Quaternius' "King" (CC0, Poly Pizza): an adult build with a full humanoid rig and 24 clips (idle, walk, run, death, hit reactions, punches and more). Its flat colors are easy to repaint.
- **The costume, in code.** `src/render/views/santaCostume.ts` repaints the King part by part: red coat and trousers, white fur trim, black boots. It hides the crown and attaches pieces to bones, so they move with the animation: a red stocking cap with a fur brim and pompom on the head, a full white beard and moustache, and a round belly with a black belt and gold buckle on the abdomen.
- **Animation.** Walk and run play at the speed their feet actually cover, measured from the clips, so the feet do not slide. Death uses the King's Death clip instead of a tip-over in code.
- **Checks.** Gallery close-ups from the front and the side, in-play close-ups idle, walking and going down, then the full `npm run check`.

- [x] Santa rebuilt on an adult, fully rigged model with normal head-to-body proportions
- [x] Classic Santa look: red coat and hat, white fur and beard, black belt and boots, round belly
- [x] Walk and run synced to Santa's speed; a real death animation
- [x] The held present sits in Santa's hand
- [x] Old model removed; Credits.txt and ART_NEEDED.md updated

**Built:**

- **Proportions.** Santa is now about 1.95 tall without his hat, a little taller than the soldiers (1.8 and 1.9), with an adult head-to-body ratio. With the hat he is about 2.15, under the 2.5 the camera-shake test already covers.
- **Costume.** Everything is drawn from the King's own meshes plus eight small low-poly shapes with faceted normals, so it matches the Quaternius style. The hat is sized against the head (0.32 across the brim for a head about 0.25 wide) and sits high enough that the eyes and nose show between the brim and the moustache from the game camera. The gallery dresses Santa too, and `?sandbox=gallery&turn=90` turns every model to check its side.
- **Animation.** The walk and run clips were measured in Node by playing them on the fitted model and tracking a planted foot: 1.4 and 3.2 units a second. At Santa's top speed of 6.5 the run plays at about 2x, about five steps a second. The walk-to-run switch moved from 4.2 to 2.1, the geometric mean of the two clip speeds, so the walk never plays at 3x.
- **An old bug.** The previous model's hand bone (`Hand.R`) never matched, because three.js strips `.` from glTF names, so the held present sat at Santa's feet. Bones and clips are now looked up strictly: a missing one throws, and the smoke tests fail on it.
- **Checks.** `npm run check`: 248 tests and all 16 smoke scenarios pass. Screenshots inspected: gallery front and side, the test yard, the encounter, the level start and THE IRON DOME, plus close-ups idle, walking and going down. `npm run perf`: no missed refreshes in any scene; at most 234 draw calls and 85,000 triangles a frame (M11: 222 and 76,000).

## M13: Santa's rifle (playtest feedback)

Playtest feedback (2026-12-21): "give santa a rifle to fight the IDF, bad adults get lead, not presents." Decisions from the follow-up questions:
- The rifle is Santa's main weapon.
- Presents become a thrown explosive on a cooldown.
- The rifle has a 30-round magazine and a 1.5 s reload.

**How:**

- **Rifle.** `src/entities/Rifle.ts`: full-auto fire rate, magazine and reload. It reloads by itself when the magazine runs dry, and early on R / gamepad B. Rounds are fast projectiles on Santa's team, so the existing hit, wall and shield rules apply: Shield Operators still block them from the front.
- **Presents.** One thrown present every 1.8 s, on G / gamepad LT (LT was a second hook button; the hook keeps RB and the right mouse button; gamepad X stays Interact). A present hits harder and blasts wider than before. Interceptors still chase them.
- **Armor.** Launcher batteries and the radar truck take a fifth of rifle damage, and the rounds spark off. Presents are the answer to armor; the rifle is for soldiers and drones. This keeps the Iron Dome's interceptors meaningful.
- **THE IRON DOME, phase 3.** The overload still comes only from presents exploding inside the shell (Design Doc), retuned for a cooldown weapon: each blast adds more, and the overload holds longer before it drains.
- **EMP.** A scrambled rifle sprays and jams; scrambled presents still fizzle.
- **Look and sound.**
  - An M4-style carbine in Santa's hands: Quaternius' "Assault Rifle" (CC0). It is placed from the King's own aiming pose and animated with his gun clips.
  - Tracers that look different from enemy bullets, and a muzzle flash.
  - Synthesized shot, reload and jam sounds.
- **HUD and controls.** A "LEAD" ammo counter with a reload bar, a Present pip next to Dash and Hook, and the controls screen.
- **Story.** Act 0 says where the rifle came from. The Dome and the soldiers notice it.
- **Tests.**
  - Unit tests for the rifle and the present cooldown.
  - Balance rules for the rifle: time-to-kill bands, a direct present hit kills a Tech Soldier, armor.
  - Smoke: the combat scenario shoots, reloads and throws a present. The autopilots throw presents at the boss's armor and into the Dome.
- **Docs.** Design Doc §4.2, README, Credits, ART_NEEDED.

- [x] Rifle: full-auto, 30-round magazine, 1.5 s reload (by itself when empty, or on R / B)
- [x] Presents: a thrown explosive on a cooldown (G / LT)
- [x] Boss: armored batteries and truck; Dome overload retuned for presents
- [x] Rifle model in Santa's hands, gun animations, tracers, muzzle flash, sounds
- [x] HUD ammo and reload, Present pip, controls screen and bindings
- [x] Story and barks updated
- [x] Unit tests and balance rules; smoke runs updated

**Built:**

- **Rifle** (`src/entities/Rifle.ts`): 10 rounds a second, 8 damage a round, 38 units/s, 30 rounds, 1.5 s reload. Rounds are ordinary projectiles on Santa's team, so walls, the Dome's shell and riot shields stop them as before.
- **Presents** (`src/entities/PresentSack.ts`, which replaces `PresentLauncher.ts`): one every 1.8 s, 12 damage on impact plus a 40-damage blast 2.2 units wide. A direct hit kills a Tech Soldier.
- **Bindings.** Presents are on G and LT, reload on R and B. LT used to be a second hook button; the hook keeps RB and the right mouse button, and X stays Interact.
- **Balance**, measured by the balance rules with the rifle alone:

  | Target | Time to kill |
  | ----- | ----- |
  | Tech Soldier | 0.67 s |
  | Drone | 0.32 s |
  | Shield Operator, from behind | 0.78 s |
  | Shield Operator, shield broken | 0.77 s |
  | Shield Operator, from the front | never |

  To make the from-behind kill land before the operator turns round, rifle damage went from 6 to 8 and the Shield Operator's health from 70 to 64.
- **Armor.** Launcher batteries and the radar truck take a fifth of rifle damage, and the rounds spark and ping off them without the white hit flash (under steady fire it never went off and hid the model). A battery at point blank takes 18.2 s with the rifle alone, 5.5 s with presents alone and 4.6 s with both. The truck's health went from 600 to 480. The first round that bounces off armor gets a new Dome line hinting at presents ("armorHint").
- **The Dome.** Each present blast inside the shell adds 0.13 overload, so eight crack it, and the overload holds 3 s before it drains.
- **EMP.** A scrambled rifle sprays and 30% of its rounds jam. Scrambled presents still fizzle.
- **Look.**
  - Quaternius' "Assault Rifle" (CC0), fitted to the King's right wrist from his pointing pose.
  - Santa's idle is now that pointing pose, so his aim reads even standing still. He shoots with Idle_Gun_Shoot and moves with Run_Shoot, kept in step with his speed.
  - Yellow tracers for Santa's rounds, and a muzzle flash.
  - Rifle fire gets no shake. A present blast gets a small kick and no hit-stop.
- **Outline fix.** The "no outline" flag was set on meshes, but three.js's OutlineEffect reads it from materials, so every glow, beacon and dome ring was outlined. `noOutline()` in `src/render/toon.ts` now sets it on the materials, at all ten call sites.
- **Sound.** Synthesized rifle shot, magazine out, magazine in and jam (logged in ART_NEEDED.md).
- **HUD.**
  - A LEAD row shows the rounds left, then a striped bar filling up while reloading.
  - A Present pip sits next to Dash and Hook.
  - The scrambled warning names both weapons.
  - The Controls screen has a row each for the rifle, reload and presents.
- **Story.**
  - Act 0: the rifle was dropped at the wreck by the patrol that came to photograph it. "It arrived here as military aid. Santa decides to give it back, one round at a time."
  - The Dome's opening line now lists the rifle, and the armor hint is new.
  - Two new soldier barks.
- **Tests.** Unit tests cover the rifle, presents, armor and the armor hint. Smoke:
  - The combat run kills a dummy with the rifle, reloads by hand and throws one present.
  - The EMP run holds the trigger until a scrambled round jams.
  - The level autopilot throws presents at enemies 2.5 to 10 units away.
  - The boss autopilot throws them at the batteries (the first one on the way in is intercepted), the truck and the core.
- **Not done.** A thrown present has no gesture: the King's throw-like clips are full-body and would freeze his legs mid-run. Presents leave from the rifle. A one-handed throw clip is logged in ART_NEEDED.md.

## M14: Denser levels (playtest feedback)

Playtest feedback (2026-12-21): "make the levels more dense." Decision: more cover and more enemies, as Design Doc §4.4 asks for (tight streets, cover, rooftops and interiors; no long empty runs).

**How:**

- **Layout rules.**
  - Walls and containers line the route into streets 10 to 16 units wide, with low cover (sandbags, barriers, crates) in the streets.
  - Nothing Santa can walk behind is taller than 2.6, so the 55° camera never hides him behind a wall for more than a step or two.
  - Relays, the plant site, checkpoints, memories and signs stay where they are, so the PA lines, the signs and the smoke route still fit.
- **The EMP level, section by section** (`src/content/levels/emp.ts`):
  - **Breach:** a chicane of barriers and parked vehicles on the approach road, so the first screen already has cover.
  - **Container yard:** rows of containers that make aisles, cover in the central street, and an east bay closed off by containers.
  - **Comms block:** a second interior, a PR office on the west side with the carrots memory inside, and cover between the two buildings.
  - **Motor pool:** parked trucks (the M939 model already in the game) in rows.
  - **Radar plaza:** more cover around the mast for the defend phase, without closing the paths the waves use.
- **Encounters.** Bigger squads with more Shield Operators and drones mixed in, plus a squad in the stretch that had none (between the yard and the comms block). Enemies start in cover, facing the way Santa comes in. Bigger defend waves.
- **A density rule (unit test).** Every spot Santa can reach is close to cover: anything solid except fences, the gate and the outer walls. The old layout fails it. Some spots are 14 units from any cover, and 20% are more than 5 units away.
- **THE IRON DOME.** More cover south of the truck's loop and on the flanks, so phase 2's "break line of sight" has more options. The loop stays clear (existing test).
- **Left over from M13.** Six more views set the "no outline" flag on the mesh instead of its material: the gate, the interceptor trail, the memory bell's nose, the scramble sparks, the laser sight and the telegraph rings. Route them through `noOutline()`.
- **Perf.** A new perf scene in the EMP level (the breach and the container yard), to check that the denser layout still holds 60 fps.
- **Smoke.** The level and boss autopilots still finish, and the run reports how much harder the level got (damage taken, cheat heals).

- [x] Denser EMP layout
- [x] More and bigger encounters
- [x] Density rule (unit test)
- [x] More cover in the boss arena
- [x] Outline flag fixes left over from M13
- [x] Perf scene for the level

**Built:**

- **Layout.** The EMP level has 118 solids, up from 58.
  - **Breach:** two parked trucks and a container on the approach road, with barriers, sandbags and crates in a chicane.
  - **Container yard:** eight containers (six before) make the aisles and close off the east bay. Sandbags, crates and a barrier fill the central street.
  - **Comms block:** the press office is a second interior on the west side. Its walls take in the carrots memory and the dish that stood there, plus two new server banks, and a sign: "PRESS OFFICE · Death tolls pre-rounded down for your convenience". Sandbags, barriers and crates fill the courtyard between the two buildings.
  - **Motor pool:** three parked trucks, two side by side in the middle and one across the east lane, plus another container and more crates.
  - **Radar plaza:** barriers, two more pairs of containers and crates around the mast. The waves' paths stay open.
- **Encounters.** 29 enemies in 6 encounters, up from 16 in 5: 17 Tech Soldiers, 5 Shield Operators, 7 drones. The defend waves have 11 enemies, up from 8 (3, 4 and 4), and two of them come in from new flank points west and east of the plaza.
  - **Deviation from the plan:** the new squad (two soldiers and a drone) is in the courtyard at the north end of the comms block, by the way into the motor pool, not between the yard and the comms block.
- **Density rule** (`tests/empLevel.test.ts`). Every spot Santa can reach is within 5 units of cover. The worst spot is now 4.86 units away; on the old layout it was 13.7, and the test fails there.
- **THE IRON DOME.** 18 pieces of cover, up from 10: barriers and crates in the south, sandbags and crates on the flanks. The truck's loop stays clear.
- **Outline fix.** The six views listed above now go through `noOutline()`. Only `toon.ts` and `Effects.ts`, which build the materials themselves, still set the flag directly.
- **Performance.** At first the denser level missed the budget: 8.5 ms of CPU work at p95, from 309 draw calls and far more objects for three.js and the outline pass to walk each frame. Three changes fixed it:
  - **Merged props.** Every static prop in a 12-unit band of the level is merged into one mesh per material (`src/render/mergeMeshes.ts`). Trucks, barriers, server banks and dishes are also merged at load (`merge` in the model manifest).
  - **Bands near the camera.** Only the bands near the camera are in the scene, and their matrices are computed once.
  - **Distant views.** Enemies and devices more than 32 units from Santa have their views taken out of the scene.
  - **Freed on exit.** A level's geometry is now freed when the level ends. Before, it was only taken out of the scene.

  The new perf scene walks from the breach into the container yard, shooting. It measures draw p50 4.0 ms and p95 5.5 ms, with 271 draw calls and 0 missed refreshes. The other scenes still hold 60 fps.
- **Difficulty**, from the level autopilot, which never takes cover or dodges:

  | Measure | Before | After |
  | ----- | ----- | ----- |
  | Kills | 24 | 39 |
  | Damage taken a minute | 31 | 43–85 (varies by run) |
  | Test-cheat health a run | 48 | 44–165 |

  A person using the new cover should take much less.

## Direction change: a hardcore tactical shooter (2026-12-21)

Playtest feedback (2026-12-21): "lets move the games style from an easy mobile game to a hardcore tactical shooter, drones are the one thing that can fly over cover, so hiding doesnt work for long, Santa may be jolly, but jollyness doesn't stop a bullet. Santa should die fast." After the first mission, which is a new tutorial, Santa can build his gun however he likes:
- barrel length;
- magazine position (bullpup, front, top, grip);
- scopes, muzzle devices, foregrips and the like.

"A fully automatic 50. caliber top loaded gun with a 2.5 inch barrel is possible, but probably wont work very well, so balancing is built in without stopping creativity." A weapon without a stock cannot be bullpup.

Answers to the follow-up questions:
- **Lethality.** Everyone has body zones, and shots do not always fly straight: they can go high or low.
  - A headshot always kills, and a chest shot usually kills.
  - A stomach hit is not lethal the first time, but two or three can be.
  - Arm and leg hits bring heavy debuffs and bleeding.
  - Santa can buy armor for each body part. Enemies follow the same rules.
- **Tutorial.** A new short mission at the crash site, between Act 0 and EMP. It teaches moving, shooting, reloading, cover, drones flushing Santa out, presents, the hook, the dash and Silent Night. The gunsmith opens when it ends.
- **Scopes.** Hold to aim on the right mouse button or LT. The camera pushes toward the cursor, further with a bigger scope; Santa slows and his spread tightens. The hook moves to F / RB and presents to G / LB.
- **Gun look.** Parts are built in code from simple shapes, so barrel length and part placement can vary freely.

**Decisions I made to fill the gaps.** Each one can be changed; they are written into the Design Doc too.

1. **Cover still stops every bullet.** Santa ducks behind low cover by himself, as now. Only drones get over it, which is what makes hiding temporary.
2. **Vertical aim.** With the mouse, the crosshair picks the height: point at a head to aim at the head. The gamepad aims at center mass. Spread and recoil then decide where the round really goes, and it can fly over or hit the dirt.
3. **Armor** stops a round when its rating is above the round's penetration. When the two are equal, it stops it half the time. A stopped round still bruises: some blood loss and a flinch. A headshot that gets through always kills, so helmets matter on both sides.
4. **Bleeding and first aid.** Santa carries field dressings (H / d-pad down). Applying one takes two seconds without shooting; it stops the bleeding and eases the limb debuffs. Cookies and milk restore blood. Santa starts the tutorial wounded from the crash, which is how first aid is taught.
5. **No invulnerability.** None after a hit and none during a dash. The dash stays as a burst of speed, the way out of a bomb's circle.
6. **Currency: Aid.** The US military aid that paid for the IDF's gear. Kills and objectives pay out, and the workshop prices parts in millions.
7. **The workshop** (gunsmith and armor) opens between missions, from the end of the tutorial on. A part is bought once and swapped freely after that.
8. **Machines** (drones, launcher batteries, the radar truck, the Dome) have no body zones. They keep health and armor, and penetration decides how much gets through.
9. **No realistic gore** (Design Doc §1). Wounds show as stylized hit puffs, a limp, a shaking aim and a body diagram on the HUD.
10. **Tutorial music:** "IDF Theme (Instrumental Version)", which no level uses yet.
11. **The gun drawn in code replaces the Quaternius rifle model** in Santa's hands.

**Order.** M15 wounds, M16 drones, M17 aiming, M18 gun builder, M19 workshop, M20 tutorial, M21 balance pass. The tutorial comes after the workshop so that its last beat, the gunsmith opening, is real.

**Scope risk.** This is the biggest change since the slice shipped: seven milestones that touch every fight. The vertical slice stays the target, so everything goes into the tutorial, EMP and THE IRON DOME before any new level. The riskiest parts:
- **Fairness.** Deaths become sudden, so every lethal attack must still be telegraphed on screen.
- **The gunsmith screen,** the largest piece of UI so far.

## M15: Wounds and body zones

**How:**

- **Shot height** (`src/entities/Projectile.ts`, `src/systems/projectiles.ts`). The simulation stays 2D; every round also carries a height and a vertical slope.
  - The shooter aims at a height on the target: center mass for now (the crosshair's height arrives in M17).
  - The gun's vertical spread tilts the slope. A round still above a body's head as it passes flies on and can hit something behind. A round that reaches the ground stops there with a puff of dust.
- **Body zones** (`src/entities/body.ts`). Head, chest, stomach, two arms and two legs, by the round's height where it meets the body and by how far off-center it passes (the arms are the body's outer edge at arm height). The same for Santa, Tech Soldiers and Shield Operators.
- **Wounds** (`src/entities/Wounds.ts`). People get blood (100) and wounds instead of one health pool:
  - **Head:** death.
  - **Chest:** death with the round's lethality (the starting 5.56 kills about three times in four). Otherwise heavy blood loss and heavy bleeding.
  - **Stomach:** the first hit never kills (heavy blood loss, bleeding). The second kills about half the time, and the third always does.
  - **Arm:** blood loss and bleeding; wider spread and slower reloads, worse with both arms hit.
  - **Leg:** blood loss and bleeding; slower movement and a shorter dash. With both legs hit, no dash.
  - **Bleeding** drains blood until dressed; at no blood, the person dies.
- **Calibers** (`src/entities/ballistics.ts`): 9 mm, 5.56, 7.62 and .50 BMG, each with blood damage, lethality and penetration. Santa and the Tech Soldiers shoot 5.56.
- **Armor** (`src/entities/armor.ts`). Pieces per zone with a rating, as in decision 3.
  - Tech Soldiers wear a helmet and a chest plate, each stopping a 5.56 round about half the time.
  - Shield Operators wear a helmet and keep the riot shield. Their shove bruises and knocks Santa back; it does not wound.
  - A stopped round sparks.
- **Explosions** wound by distance: near the center they kill, and toward the edge shrapnel hits legs and stomach. A dash still carries Santa out of every telegraphed blast (existing balance rule).
- **Santa.**
  - No invulnerability after a hit or during a dash.
  - Three field dressings a mission on H / d-pad down: two seconds walking slowly without shooting.
  - Cookies and milk restore blood.
- **Wounded enemies** limp, aim worse and can bleed out. A soldier who bleeds out still counts as a kill.
- **HUD.** The health bar becomes a body diagram (each zone shows its wound and armor), a blood bar, a bleeding marker and the dressing count. Hits on enemies show which zone they struck, and a headshot gets its own sound.
- **Telegraphs stay** (pillar 3). Every shot at Santa still follows a laser windup of at least half a second, from an enemy on screen.
- **Balance rules rewritten** (`tests/balance.test.ts`). "No one-shots" and "an idle Santa wears down slowly" go. In:
  - every attack that can kill is telegraphed for at least half a second, by an enemy on screen;
  - a headshot that gets through always kills, and a first stomach hit never does;
  - a limb hit never kills by itself (the bleeding can);
  - one Tech Soldier burst from 8 units, over many seeds, kills an unarmored Santa in the open more often than not;
  - Santa behind cover takes no rifle fire;
  - the starting rifle drops an armored Tech Soldier in about a second of steady fire at 8 units.
- **Autopilots.** The smoke test's cheat (it heals) also cancels lethal wounds, and each run reports how many it cancelled. M21 teaches the autopilots to use cover.
- **Docs.** Design Doc §4, CLAUDE.md, README.

- [x] Shot height and vertical spread: rounds can fly over or hit the ground
- [x] Body zones and wounds for Santa, Tech Soldiers and Shield Operators
- [x] Calibers, armor and penetration; enemies wear helmets and plates
- [x] Bleeding, field dressings (H / d-pad down), cookies restore blood
- [x] No invulnerability after hits or during the dash
- [x] Explosions wound by distance
- [x] HUD body diagram, blood, bleeding and dressings; zone hit markers
- [x] Balance rules rewritten; unit tests; smoke runs updated

**Built:**

- **Logic.** Four new modules hold the rules: `ballistics.ts` (calibers), `body.ts` (zones), `armor.ts` and `Wounds.ts`.
  - **Rounds** fly at 1.3 above the ground and carry a slope. The vertical spread tilts it: 0.035 for Santa's rifle, 0.05 for Tech Soldiers. Santa aims at the height of the enemy nearest his aim line; with none there, he aims at center mass 8 units out.
  - **Stopping.** A round that reaches the ground stops with a dust puff. Cover stops every round, whatever its height.
  - **Strikes.** Machines are struck by height range: drones fly at 2.2, so Santa's rounds climb to them. Presents hit anything they touch, as before.
  - **Rolls.** Armor and fatal rolls come from the game's seeded random numbers, so tests repeat exactly.
- **Blood and wounds** for Santa, Tech Soldiers and Shield Operators: 100 blood.
  - **Chest:** 40 blood and 2 a second of bleeding, when it does not kill.
  - **Stomach:** 25 blood and 1.5 a second.
  - **Arm or leg:** 12 blood and 0.75 a second.
  - **Caliber scaling.** Blood costs scale with the caliber: 7.62 costs 1.25 times as much as 5.56, .50 twice as much.
  - **Armor:** Tech Soldiers wear a helmet and a plate rated 2. Shield Operators wear a helmet. A 5.56 round has penetration 2, so each stops half of Santa's rounds. A stopped round costs 6 blood, sparks, and shows HELMET or PLATE over the soldier.
  - **Bleeding out.** A soldier who bleeds out counts as a kill.
- **Explosions** kill when the body's edge is within 40% of the blast's radius from its center. Further out, shrapnel wounds the leg facing the blast, and the stomach too when the blast still costs 25 blood or more.
- **Santa.**
  - **Hits.** No invulnerability after a hit or during a dash. A dash on sound legs still clears every telegraphed blast (balance rule).
  - **Wounds.** A wounded leg slows him to 60% and shortens the dash to 60%; two take the dash away. A wounded arm widens his spread by 75% and slows reloads by 40%.
  - **Dressings.** Three field dressings a mission (H / d-pad down) take 2 seconds, walking at 40% with no shooting. They stop the bleeding and dress every wound: a dressed leg slows him only to 85%, a dressed arm widens the spread by only 30%.
  - **Cookies** restore 30 blood but do not stop the bleeding.
- **Screen.**
  - **HUD.** The health bar becomes Blood, striped while it drains. A body diagram beside the bars shows each zone whole, bleeding or dressed; armored zones get a steel outline. A red line gives the bleeding rate and the dressing key. An Aid pip counts the dressings and fills while one is applied.
  - **Enemies.** Hits show the zone they struck (HEAD, CHEST, STOMACH, ARM, LEG), and headshots get their own sound.
  - **Rounds** are drawn at their real height, tilted along their climb or dip.
  - **Controls.** The Controls screen lists the field dressing.
  - **Beyond the plan:** the game-over card first says what killed Santa: "Headshot. Jolly does not stop a bullet.", "Bled out. Dress your wounds: H / D-pad down." and so on.
- **Balance rules** (`tests/balance.test.ts`), measured over 40 seeds:
  - **One burst kills:** one Tech Soldier burst from 8 units kills a Santa standing in the open 34 times in 40.
  - **Cover:** a fan of rounds at every height, from shins to over the head, never gets through a crate. The same fan in the open hits Santa.
  - **Santa's rifle:** it drops an armored Tech Soldier at 8 units in 0.18 to 0.88 s.
    - **Deviation from the plan:** the rule is "within a second", not "in about a second". Both sides now die fast, and the plan's wording would have set a lower limit that the hardcore rules break.
  - **Rules that hold for every caliber:** a headshot that gets through kills; a first stomach hit never does; a limb hit never kills alone.
  - **Kept:** every attack that can kill is telegraphed for at least half a second; presents kill soldiers and beat a launcher battery's armor; the riot shield stops the rifle from the front.
  - **Dropped:** "no one-shots" and "an idle Santa wears down slowly".
- **Tests.** `npm run check`: 288 unit tests (260 before) and all 16 smoke scenarios pass. New: `tests/wounds.test.ts` (21 tests) and 3 more balance rules. `tests/game.test.ts` has 7 new or rewritten tests: a second hit right after the first, a round over the head, a headshot, a dash that is hit all the same, blasts near and far, a field dressing, and bleeding out.
- **Smoke.**
  - **Cheats.** The level and boss autopilots, the encounter and emp scenarios, and the perf fights turn on the undying cheat. A wound that would kill leaves Santa on 1 blood, and the run reports how many deaths the cheat cancelled.
  - **Cancelled deaths.** The autopilot never takes cover, and it shows: in the full check, 7 cancelled deaths in the EMP level and 10 in THE IRON DOME. The campaign's second pass through them had 12 and 8.
  - **Screenshot.** The encounter scenario takes a new one, `encounter-wounded`.
- **Perf.** Every scene holds 60 fps, and CPU work stays under half a frame.
  - **Hitches.** The level scene shows one or two single long frames a run (66 to 100 ms; 2, 1 and 2 missed refreshes in three runs, within the 1% budget). On M14 it showed 0, 0 and 1 (at most 50 ms).
  - **Likely cause.** Effects compile shader programs mid-play. Each effect frees its own material when it ends, so the program is dropped and compiled again the next time. That is older than M15; the wounds just make the scene play differently. The long frames don't line up exactly with the compiles, so this is the likely cause, not a proven one. Logged for M21.

## M16: Drones flush Santa out of cover

**How:**

- **Calling in drones.** Drones already fly over walls. When no soldier has seen Santa for a few seconds, the nearest squad radios for one ("He's behind the containers. Send the drone."). A drone launches from that squad, flies over the cover and drops on him. Off screen, an edge indicator shows it coming.
- **Bomb drones** keep the ground circle and a fuse of at least 0.9 s. The center kills and the edge wounds.
- **Kamikaze drone (FPV).** A new cheap drone that dives at Santa.
  - Its warning is a rising whine and a red line to Santa for 0.8 s.
  - One round downs it during the warning.
  - A dash sideways makes it miss.
- **Shooting drones down.** Santa's rounds climb to a drone under the crosshair, so drones can be shot overhead.
- **Content.** EMP squads get drone support, and the defend waves add a kamikaze drone.
- **Tests.**
  - A Santa who stays behind cover is flushed out within a set time.
  - Every drone attack is telegraphed for at least half a second.
  - Each kind of drone can be shot down during its warning.
- **Smoke.** The encounter scenario hides Santa and waits for the drone.

- [x] Squads call in a drone when Santa hides
- [x] Bomb drone retuned for lethal blasts
- [x] Kamikaze (FPV) drone: model, warning, sound
- [x] Drones can be shot overhead
- [x] EMP squads and waves get drones
- [x] Unit tests and balance rules; smoke

**Built:**

- **Drone support** (`src/game/DroneSupport.ts`).
  - **Who hunts.** Alerted, awake soldiers within 20 units of Santa are hunting him.
  - **The call.** When none of them has seen him for 4 seconds, the nearest radios for a bomb drone. It launches from the caller, already hunting.
  - **Limits.** No call while any drone is already after Santa, and at most one call every 12 seconds.
  - **What Santa hears.** He listens in: a RADIO line appears top right and a squelch plays, panned toward the caller. The lines are in `DRONE_CALLS` (`src/content/barks.ts`), such as "Requesting air support. The press release is already written."
  - **Off screen.** The drone's arrow shows while it is out of frame (existing threat arrows).
- **Bomb drone.** It keeps its ground circle and its 1.15 s fuse. Its damage rises from 20 to 30, so a near miss now wounds the stomach as well as a leg. The center already kills (M15).
- **Kamikaze drone** (`src/entities/FpvDrone.ts`).
  - **Body.** 8 health, so one 5.56 round downs it. It cruises at 1.7 and 6.5 units/s, and flies over cover.
  - **Warning.** It locks on only on screen, within 7 units: 0.8 s of a red line on Santa, a rising whine and a faster-blinking LED.
  - **Dive.** It then dives at 16 units/s toward where Santa stood when the lock ended. On contact it blows (radius 1.4, damage 32), and the center kills. A Santa who moved aside is missed, and it blows 1.5 units past the point.
  - **Interruptions.** Leaving the screen or a stun breaks the lock, and an EMP fries it.
  - **No credit.** A drone that blows itself up is gone without counting as Santa's kill (`Enemy.spent`).
  - **Look.** The model is drawn in code (`FpvDroneView.ts`): an X frame, four rotors, a camera nose and an LED. It is drawn at 1.35 times its hitbox so it reads from the camera.
- **Shooting drones overhead.**
  - **Center line.** A round now strikes where it crosses the body's center line instead of the edge it first touches. For people this changes almost nothing; for a drone right overhead it is the difference.
  - **Steep climbs.** Santa's aim reaches the target's height from 0.25 units out (it was 1), so a drone hovering a unit away is hit.
- **Content.**
  - **Drone support everywhere.** Every squad in the EMP level can now call a drone, so no drones were placed by hand for "drone support".
  - **Waves.** Defend waves 2 and 3 each add a kamikaze drone (13 wave enemies, up from 11).
- **Tests.** `tests/drones.test.ts` (12 tests) covers:
  - a hidden Santa has a drone on him within 10 s;
  - the drone launches from the caller;
  - no call while a soldier can see him, and none for unalerted, stunned or distant soldiers;
  - one drone at a time, and the cooldown;
  - the kamikaze drone: lock, kill, off screen, one round during the lock, a sideways dash, no kill credit;
  - a drone shot down overhead.

  Balance rules: the kamikaze dive is in the telegraph list, the bomb fuse is at least 0.9 s, and each drone can be shot down during its warning (the kamikaze on all 40 seeds). 301 unit tests.
- **Smoke.**
  - **New scenario.** `drones`, on a new sandbox (`?sandbox=drones`). Santa sits in a closed bunker. The kamikaze drone locks on and is shot. The soldiers outside radio, and the bomb drone flies over the walls, drops, and is shot down overhead.
  - **Deviation from the plan:** the plan put this in the encounter scenario. The test yard has no spot that every soldier stays blind to, and the bunker makes the call certain.
  - **Play report.** It now counts drone calls. In the measured EMP level run, the autopilot, which never hides on purpose, drew 1 call.
  - **Totals.** All 17 scenarios pass.
- **Perf.** Every scene holds 60 fps. The encounter and level scenes each showed one long frame, the shader hitch logged for M21.

## M17: Hold to aim, recoil and new bindings

**How:**

- **Bindings** (`src/core/Input.ts`):

  | Action | Keyboard and mouse | Gamepad |
  | ----- | ----- | ----- |
  | Aim (hold) | Right mouse | LT |
  | Fire | Left mouse | RT |
  | Hook | F | RB |
  | Presents | G | LB |
  | Dash | Space, Shift | A |
  | Reload | R | B |
  | Interact | E | X |
  | Silent Night | Q | Y |
  | First aid | H | d-pad down |

  The controls screen and README follow.
- **Weapon stats** (`src/entities/weapon.ts`). One object holds what makes a gun feel the way it does:
  - fire rate, magazine and reload;
  - hip and aimed spread, horizontal and vertical;
  - recoil climb per shot and how fast it settles;
  - aim-in time and scope reach;
  - muzzle velocity, caliber and noise.

  The current rifle becomes the starting build; M18 computes the stats from parts.
- **Aiming.**
  - While aim is held, the spread narrows over the aim-in time and Santa walks at about half speed.
  - The camera pushes toward the cursor or stick by the scope's reach: a little with iron sights, a lot with an 8× scope. Santa always stays inside the frame with the usual margin.
  - Enemies still only fire from the screen, so the push never creates an unseen shooter, and the edge indicators keep working.
- **Recoil.** Each shot kicks the aim up and a little sideways, and it settles between shots. Full auto climbs; short bursts stay on target. Arm wounds add sway.
- **Mouse vertical aim.** The crosshair picks the height on the body under it (decision 2).
- **Noise.** Gunfire alerts enemies within the gun's noise radius. Today only sight, being hit, a 4-unit hearing range and shouts alert them; gunfire is what makes a suppressor worth buying.
- **HUD.** A crosshair that shows the current spread, wider from the hip and tighter when aimed.
- **Tests.** Bindings, spread, recoil and recovery, and a camera push that keeps Santa on screen. The smoke movement scenario aims and saves a screenshot of the push.

- [x] New bindings; controls screen
- [x] Weapon stats object; the current rifle as the starting build
- [x] Hold to aim: spread, slower walk, camera push by scope
- [x] Recoil climb and recovery; arm-wound sway
- [x] Crosshair height for mouse aim
- [x] Gunfire noise alerts enemies
- [x] Spread crosshair on the HUD
- [x] Unit tests; smoke

**Built:**

- **Bindings** (`src/core/Input.ts`): as in the table above.
  - **Held, not pressed.** Right mouse and LT are held to aim and come through as `InputFrame.aiming`. Neither is an action of its own.
  - **Moved off.** LB no longer dashes, LT no longer throws presents, and right mouse no longer throws the hook. This ends the M13 stopgap (presents on LT, hook on right mouse).
  - **Docs.** The controls screen and the README follow.
- **Weapon stats** (`src/entities/weapon.ts`). `WeaponStats` holds them, and `STARTING_RIFLE` is the starting build:

  | Stat | Starting rifle |
  | ----- | ----- |
  | Caliber, fire rate, magazine, reload | 5.56, a round every 0.1 s, 30 rounds, 1.5 s |
  | Round | 38 units/s |
  | Spread from the hip (across, up/down) | 0.03, 0.045 |
  | Spread fully aimed (across, up/down) | 0.008, 0.012 |
  | Recoil | climb 0.015 slope a shot, up to 0.006 rad sideways, settling at 6/s |
  | Aim-in time, scope reach | 0.25 s, 3 units |
  | Walking speed fully aimed | 0.5 |
  | Noise | 12 units |

  - **Who reads them.** The `Rifle` takes the stats, and rounds, the HUD and the tests read them. The old `RIFLE` constant is gone.
  - **Deviation from the plan:** the hip spread is wider than the M13 rifle's (0.03 and 0.045, from 0.02 and 0.035), so aiming pays. Fully aimed spread is about a quarter of hip spread.
- **Sights** (`src/entities/Sights.ts`).
  - **Aiming in.** The gun comes up over the aim time and goes down twice as fast. Spread and walking speed blend from the hip values to the aimed ones.
  - **No aiming** mid-dash or while dressing a wound.
- **Camera push.**
  - **How far.** The camera still leans 1.8 units along the aim, and adds the scope's reach as Santa aims in.
  - **Clamp.** `CameraRig.keepInView` clamps the camera's goal so Santa stays inside the guaranteed view, 2 units clear at the sides and 3 at the top and bottom. That holds for any reach, and in the boss arena too.
- **Recoil.**
  - **The kick.** Each shot adds the climb to the slope of the next rounds, and up to the side kick to their direction. Both settle exponentially.
  - **In practice.** The sixth round of a burst flies about 0.017 higher than the first: 0.17 at 10 units, from mid-chest to the shoulders. Shots half a second apart keep 5% of the kick.
  - **Wounded arms** scale the kick and add a slow sway.
- **Crosshair height** (`pickAimTarget`, `src/game/aim.ts`).
  - **The pick.** With the mouse, the cursor's ray picks the body under it and the height on it. Where bodies overlap on screen, the one nearest the camera wins.
  - **The shot.** Rounds climb to that height, and the aim goes through that spot.
  - **No pick** (a stick, or nothing under the cursor): as before, center mass of the nearest enemy along the aim.
  - **Bug caught before commit:** the aim first went through the cursor's point on the 1-unit shot plane. With the cursor on a head, that point lies about 0.4 units in front of it, so from the side rounds passed beside the head.
- **Noise.** Every shot alerts each enemy within the gun's noise radius, through walls.
- **HUD crosshair** (`src/ui/Crosshair.ts`).
  - **Where.** Four ticks on the cursor, or 7 units out along the stick.
  - **Size.** The ticks sit as far apart as rounds can stray there. They turn gold when fully aimed.
- **Tests.** `npm run check`: 320 unit tests (301 before) and all 17 smoke scenarios pass.
  - **`tests/aiming.test.ts`** (16 tests):
    - sights timing, spread, recoil and recovery, and wounded-arm kick and sway;
    - the aimed walking speed, and no aiming mid-dash;
    - first rounds within the hip spread and the aimed spread on 40 seeds;
    - burst climb against the formula;
    - aimed rounds into a picked head on all 40 seeds;
    - gunfire noise in range and out of it;
    - picking a body, and the front one where two overlap;
    - aiming through the pick;
    - the camera push keeping Santa on screen, head to toe, at four aspect ratios.
  - **`tests/input.test.ts`:** aim held on right mouse and LT, the hook on F and RB, presents on LB, and LB no longer dashes.
- **Smoke.**
  - **Movement scenario.** It now holds right mouse until the gun is up. Then it checks that the crosshair's ticks close to under half their hip gap, the camera moves more than 2 units toward the cursor, and Santa stays on screen. It saves `movement-aimed`.
  - **Hook presses.** The smoke scripts press F for the hook.
  - **Play report.** The level runs look much as before, gunfire noise included.
    - **Drone calls:** 1 in each EMP run.
    - **Deaths cancelled by the undying cheat:** 11 and 10 in the EMP level, and 12 and 5 in THE IRON DOME. At M15 they were 7, 12, 10 and 8.
- **Perf.** Every scene holds 60 fps. The worst CPU cost per frame is in the level scene: step p95 0.4 ms plus draw p95 3.6 ms. The encounter and level scenes each missed one refresh (67 and 50 ms), the shader hitch logged for M21.

## M18: Gun builder

**How:**

- **Parts** (`src/content/gunParts.ts`), each with a weight, a price and its effect:

  | Slot | Choices |
  | ----- | ----- |
  | Caliber | 9 mm, 5.56, 7.62, .50 BMG |
  | Action | semi, burst, full auto |
  | Barrel | any length from 2.5 to 30 inches |
  | Magazine position | front (ahead of the grip), grip (inside it), top, bullpup (behind the grip, in the stock) |
  | Magazine size | short, standard, extended, drum |
  | Stock | none, folding, fixed, heavy |
  | Optic | iron sights, red dot, 2×, 4×, 8× |
  | Muzzle | bare, flash hider, compensator, muzzle brake, suppressor |
  | Foregrip | none, vertical, angled, bipod |

- **One hard rule,** the user's: no stock, no bullpup. Everything else is allowed and balanced by the numbers. For example:
  - a top magazine pushes any optic out to the side, which is slower to aim;
  - a .50 grip magazine holds very few rounds.
- **Stats from parts** (`src/game/gunStats.ts`, pure functions):
  - **Muzzle velocity** rises with barrel length, with diminishing returns. It sets the round's speed and range, and how much of the caliber's penetration and lethality survives. A 2.5-inch barrel loses a lot.
  - **Recoil** grows with the caliber's energy. The gun's weight, the stock, a brake or compensator, a foregrip and a bipod (when aiming while still) all reduce it.
  - **Spread** depends on barrel length, the stock and the optic.
  - **Aim-in time and walking speed** depend on overall length and weight. A bullpup is a hand shorter for the same barrel.
  - **Fire rate** comes from the action and the caliber.
  - **Capacity and reload time** come from the caliber and the magazine's size and position.
  - **Noise** comes from the caliber, the barrel length and the muzzle device.
- **Balance tests built in.**
  - The starting build hits the M15 marks.
  - ".50, full auto, top magazine, 2.5-inch barrel" is legal and fires. Less than a fifth of a sustained burst lands on a soldier at 8 units, and the whole area hears it.
  - A suppressed carbine is quiet but weaker.
  - A long 7.62 with an 8× scope is deadly at range and slow up close.
- **The gun, drawn in code** (`src/render/gun/`).
  - Receiver, barrel, magazine, stock, optic, muzzle device and foregrip are simple shapes in toon materials, placed from the parts' numbers, so every combination fits together.
  - The gun replaces the Quaternius rifle in Santa's hands; Credits and the license list are updated to match.
  - A gallery view (`?sandbox=gun&build=…`) shows any build.
- **ART_NEEDED.md:** better gun part models.

- [x] Parts catalog and the stock rule
- [x] Stats from parts (pure, unit tested), with the built-in balance tests
- [x] Gun drawn in code from parts, in Santa's hands
- [x] Gun gallery view
- [x] Docs, Credits, ART_NEEDED

**Built:**

- **Parts** (`src/content/gunParts.ts`): every slot in the table above, each part with a weight, a price and its effects. Prices wait for the workshop (M19).
  - **The rule.** `buildProblem` refuses a bullpup without a stock, and a barrel outside 2.5 to 30 inches; `gunStats` throws on either. Every other combination builds: 216,000 of them at three barrel lengths, all tested.
  - **Builds as text.** `formatBuild` and `parseBuild` write and read `caliber:.50,barrel:2.5,magazinePosition:top`. Slots left out come from the starting build, and a typo is an error rather than a different gun.
- **Stats from parts** (`src/game/gunStats.ts`, pure). Each stat is the starting rifle's M17 value times how the parts compare with the starting build's. So the starting build (5.56, full auto, 14.5 inches, front magazine, standard size, fixed stock, iron sights, bare muzzle, no foregrip) comes out exactly as tuned, and `STARTING_RIFLE` is now computed from it.
  - **Muzzle velocity** follows a curve with diminishing returns, measured against each caliber's rated barrel.
  - **Power.** Velocity sets the round's speed, its range and its *power*: the share of the caliber's blood, lethality, penetration and machine damage it carries. Rounds now carry power through to wounds and armor, and a suppressor costs 15% of it.
  - **Recoil** scales with the caliber and grows when the barrel is shorter than the caliber's rated one. A heavier gun, a stock, a brake or compensator, and a foregrip reduce it. A bipod cuts it to 40% when Santa is fully aimed and standing still. A harder kick also settles more slowly.
  - **Spread.** Hip spread depends on the stock, the optic, the foregrip and the weight. Aimed spread depends on the stock, the optic, a top magazine (the sights sit to the side) and the barrel length.
  - **Aim-in time and walking speed** depend on the overall length and the weight, the optic and the foregrip. A top magazine is slower to aim. A bullpup is 9 inches shorter for the same barrel. A gun over 4.5 kg slows Santa's walk, aimed or not.
  - **Fire rate, capacity, reload and noise.** Fire rate comes from the action and the caliber. Capacity and reload come from the caliber and the magazine's size and position: a grip holds 3 rounds of .50, and a drum holds 100 of 5.56. Noise comes from the caliber, a short barrel and the muzzle device.
- **Actions** (`Rifle.pull`). Semi-auto fires once per pull; a pull made too early fires as soon as the gun is ready. Burst fires three rounds per pull, then pauses. Full auto fires while held, as before.
- **Built-in balance tests** (`tests/gunsmith.test.ts`, 40 seeds where it matters):
  - **The starting build** reproduces every M17 number, and the M15 balance rules run on it unchanged.
  - **.50, full auto, top magazine, 2.5-inch barrel.** The build is legal and fires all 10 rounds. Over a sustained aimed burst at a soldier 8 units away, 44 rounds of 400 land (11%); the starting carbine lands all 1,200 from the same position. One shot alerts soldiers in every corner of a 60 × 60 area (noise 55), where the starting carbine (noise 12) alerts none of them.
  - **Suppressed carbine.** A soldier 6 units away does not hear it but does hear the bare carbine. The rounds keep 85% of their power, so killing an armored soldier at 8 units from the hip takes 0.79 s on average instead of 0.37 s.
  - **A long 7.62 with an 8× scope** (semi-auto, 24 inches). It kills an armored soldier at 25 units in 0.58 s on average (mostly the round's flight time), and in 0.77 s at most; the starting carbine's rounds expire at 19 units. Up close it is slow: aim-in 0.59 s (0.25 for the carbine), wider hip spread, a slower aimed walk and a slower trigger.
- **The gun, drawn in code** (`src/render/gun/gunModel.ts`).
  - **Shapes.** Receiver, barrel, handguard, pistol grip, magazine (box or drum), stock, optic, muzzle device and foregrip are boxes and cylinders, placed from the parts' numbers.
  - **Placement.** A top magazine stands up and moves the sights to the left side. A bullpup sets the action back in the stock. The magazine is olive, so its position reads at a glance.
  - **Fit.** The model is built in inches, scaled so the starting carbine is about as long as the model it replaced, with Santa's hand at its origin.
  - **Cost.** Each build is merged into one mesh per material (at most 4) and cached, so a mission reuses it. Its materials are shared and never disposed, so no shader compiles mid-play.
  - **Replaces** Quaternius' "Assault Rifle": the model file, its manifest entry, its line in the Quaternius `License.txt` and its name in Credits.txt are gone.
- **Gallery.**
  - **`?sandbox=gun`** shows eight showcase builds in profile, with their numbers, and the refused stockless bullpup with the reason. `&build=…` shows one build instead.
  - **Beyond the plan:** `&build=…` also works in every test yard, so any build can be fired.
- **Docs.** README (status, sandboxes, layout), ART_NEEDED (a modular gun part kit), Credits.txt.
- **Tests.**
  - **`tests/gunsmith.test.ts`** (22 tests): the parts and the rule, every combination, the build text, the stats' relations, the three actions, and the balance rules above.
  - **`tests/gunModel.test.ts`** (5 tests): the model is as long as its parts add up to, the hand and muzzle sit where they should, a bullpup is 9 inches shorter, a top magazine stands up, and each build is one mesh per material, drawn once.
  - **Smoke.** A new scenario, `gun`, checks the showcase and saves `gun-gallery`.
  - **Totals.** `npm run check`: 347 unit tests (320 before) and all 18 smoke scenarios pass.
  - **Play report.** The starting rifle plays exactly as before. The autopilot's runs vary from run to run: deaths cancelled by the undying cheat were 18 and 14 in the EMP level and 9 and 9 in THE IRON DOME (M17: 11, 10, 12 and 5).
- **Perf.** Every scene holds 60 fps.
  - **The gun's cost.** The test yard draws the same 162 calls as with the old model and fewer triangles (49,510, from 54,928).
  - **Hitches.** The encounter missed 2 refreshes and the level 1 (67 and 50 ms), the shader hitch logged for M21.
  - **CPU.** The worst per-frame cost is in the level: step p95 0.4 ms plus draw p95 3.6 ms.

## M19: The workshop: gunsmith, armor and Aid

**How:**

- **Aid** (`src/game/aid.ts`). Earned per kill, per objective and per mission, and shown at the end of each one ("Aid recovered: $4.2M. The US taxpayer thanks you for your service."). It is saved.
- **The workshop screen** (`src/app/workshopScreen.ts`), between missions. It works with keyboard, mouse and gamepad like every other menu.
  - **Gun tab:** a 3D preview of the gun turning, each slot's choices, the barrel slider, and stat bars showing the change against the current build, with prices.
  - **Armor tab:** each body part with its tiers and their weight, and Santa wearing them.
- **Santa's armor.**
  - Helmet (head), chest plate, belly plate (stomach), arm guards and leg guards.
  - Each comes in tiers: soft, plate and heavy plate.
  - Weight slows Santa and his aim.
  - It is drawn on Santa, and the hat stays on top of the helmet.
- **Satire.** Price tags in millions, with defense-contractor jokes.
- **Save.** Aid, owned parts, the current build and the armor.
- **Flow.** The workshop opens after the tutorial and after each mission, before the next one.
- **Tests.** Buying, save round trip, and the stock rule in the screen. Smoke: build a gun and buy armor with keyboard only, mouse only and gamepad only.

- [ ] Aid: earned, shown, saved
- [ ] Workshop screen: gun tab with preview and stat changes
- [ ] Workshop screen: armor tab; Santa's armor drawn on him
- [ ] Armor weight slows Santa
- [ ] Flow and save; unit tests; smoke

## M20: Tutorial at the crash site

**How:**

- **The level** (`src/content/levels/crashSite.ts`): the sleigh's wreck in a ruined block on the edge of the Strip, at night. Rudolph's harness is empty, and his grief beat stays quiet (pillar 4).
- **Steps,** each shown as a prompt and checked by the level runner before the next one opens:
  1. Santa wakes in the wreck with a bleeding arm: first aid.
  2. Move, and pick up the rifle the patrol left behind (Act 0 already says so).
  3. Shoot and reload at the patrol's practice targets: cardboard Santas captioned "UNAUTHORIZED AIRCRAFT".
  4. Hold to aim at a far target.
  5. Cover: a Tech Soldier's laser sight, and breaking its line of sight behind the wreck.
  6. Drones: one comes over the cover. Dash out of its circle and shoot it down.
  7. Presents: an armored checkpoint booth that shrugs off the rifle.
  8. The hook: a Shield Operator. Rip the shield away.
  9. Silent Night: a squad arrives with the meter already full.
  10. The workshop opens.
- **Radio and PA lines** from the patrol, in the same voice as the EMP level.
- **Music:** "IDF Theme (Instrumental Version)".
- **Flow:** Title → Act 0 → tutorial → workshop → EMP → workshop → THE IRON DOME → slice complete. Continue and the save know about the new stage.
- **Smoke.** A scripted run through the tutorial, and the campaign scenario includes it.

- [ ] Crash-site level and its steps
- [ ] Prompts, radio lines, music
- [ ] Flow and save: tutorial first, then the workshop
- [ ] Unit tests: step progression; smoke

## M21: Hardcore balance pass over the slice

**How:**

- **EMP.**
  - Placements and windups rechecked now that one burst can kill.
  - More checkpoints, so that a death costs a minute or two at most.
  - Drone support where Santa can dig in.
- **THE IRON DOME.**
  - Missiles, the bullet ring and the purge get lethal centers.
  - The ring's gaps are wide enough to read and dash through.
- **Autopilots** learn cover, first aid and aiming, so their runs measure the difficulty again.
- **Shader hitches** (found in M15). Effects free their materials when they end, so their shader programs are compiled again mid-play. Keep the programs alive (or prewarm them at load) and check that the level scene's single long frames go away.
- **Checks.** Perf, README known issues, Design Doc, and a full start-to-finish smoke.

- [ ] EMP rechecked; more checkpoints
- [ ] THE IRON DOME rechecked
- [ ] Autopilots use cover, first aid and aim
- [ ] Effect shaders stay compiled (no mid-play hitches)
- [ ] Perf, docs, full playthrough smoke
