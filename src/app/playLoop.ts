import { Vector3 } from 'three';
import type { Action, Aim, InputFrame } from '../core/Input';
import { FixedStepClock, runAnimationLoop } from '../core/Loop';
import { TimingSeries } from '../core/TimingSeries';
import { type Vec2, add, distance, lerpVec, scale } from '../core/math';
import { soundsFor } from '../audio/gameSounds';
import { type ArenaDebugHook, installDebugHook } from '../debug';
import type { Blast } from '../entities/Blast';
import { ZONES } from '../entities/body';
import { JAMMER } from '../entities/devices';
import type { Enemy } from '../entities/Enemy';
import { type AimBody, type AimTarget, type GroundPicker, SHOT_HEIGHT, aimDirection, pickAimTarget } from '../game/aim';
import type { Game, PlayerControls, ScreenTest } from '../game/Game';
import type { PlayEvent } from '../game/Mission';
import { Shake, juiceFor } from '../render/juice';
import { type Projector, cameraProjector } from '../render/projection';
import { WorldView } from '../render/views/WorldView';
import { BarkBubbles } from '../ui/BarkBubbles';
import { Crosshair, type CrosshairView } from '../ui/Crosshair';
import { HitMarkers } from '../ui/HitMarkers';
import { RadioLine } from '../ui/RadioLine';
import { Hud } from '../ui/Hud';
import { type ThreatSource, ThreatIndicators } from '../ui/ThreatIndicators';
import type { Engine } from './Engine';

/** How far the camera leans toward where Santa is aiming, in world units (the gun's scope reach is added as he aims in). */
const AIM_LEAD = 1.8;
/** A stick has no cursor: its crosshair sits this far out along the aim. */
const PAD_CROSSHAIR_REACH = 7;
/** Alerted enemies farther than this from Santa get no off-screen arrow. */
const THREAT_RANGE = 24;
/** A frame this long (half again a 60 fps frame) missed at least one screen refresh. */
const MISSED_FRAME_MS = 25;
/** Sounds at the screen edge pan this far toward that side. */
const PAN_WIDTH = 0.7;

/** What the play loop runs: a bare Game (sandboxes) or a level on top of one. */
export interface PlaySource {
  /** The current simulation. A level replaces it when Santa respawns. */
  readonly game: Game;
  /** True while the simulation should not advance (a memory scene, the level-complete card). */
  readonly paused: boolean;
  update(dt: number, controls: PlayerControls, screen: ScreenTest): void;
  drainEvents(): PlayEvent[];
}

/** A sandbox: just the Game, never paused. */
export function gameSource(game: Game): PlaySource {
  return {
    game,
    paused: false,
    update: (dt, controls, screen) => game.step(dt, controls, screen),
    drainEvents: () => game.drainEvents(),
  };
}

export interface PlayFrame {
  /** Real seconds since the last frame (clamped). */
  dt: number;
  events: readonly PlayEvent[];
  /** Actions pressed this frame while paused (for menus and scenes over the game). */
  pressedWhilePaused: ReadonlySet<Action>;
  project: Projector;
}

/** A wider, anchored framing for arenas (a boss fight) instead of the plain follow camera. */
export interface CameraFraming {
  /** Ground area always in frame (CameraRig.setMinimumView). */
  minView: { width: number; depth: number };
  /** The camera leans from Santa toward this point... */
  anchor: Vec2;
  /** ...by this fraction (0 follows Santa, 1 stays on the anchor). */
  pull: number;
}

export interface PlayHooks {
  /** Runs every rendered frame, after the world view and HUD have updated. */
  onFrame?(frame: PlayFrame): void;
  /** The pause button was pressed during play. Without this hook it does nothing (the sandboxes). */
  onPause?(): void;
  /** Extra fields for the window debug hook. */
  debug?: object;
  camera?: CameraFraming;
}

const NOTHING_PRESSED: ReadonlySet<Action> = new Set();

/**
 * The in-game loop shared by the sandboxes and the levels: fixed-step
 * simulation, camera, world view, HUD, threat arrows, barks and the debug
 * hook that smoke tests read. Returns a function that stops it and removes
 * everything it drew.
 */
export function runPlay(engine: Engine, source: PlaySource, hooks: PlayHooks = {}): () => void {
  const { stage, rig, renderer, input, assets, uiRoot, sfx } = engine;
  const worldView = new WorldView(stage.scene, source.game, assets);
  const hud = new Hud(uiRoot);
  const threats = new ThreatIndicators(uiRoot);
  const barks = new BarkBubbles(uiRoot);
  const markers = new HitMarkers(uiRoot);
  const radio = new RadioLine(uiRoot);
  const crosshair = new Crosshair(uiRoot);
  const project = cameraProjector(rig.camera);
  const framing = hooks.camera;
  if (framing) rig.setMinimumView(framing.minView.width, framing.minView.depth);
  const frame = (goal: Vec2): Vec2 => (framing ? lerpVec(goal, framing.anchor, framing.pull) : goal);
  let game = source.game;
  rig.snapTo(frame(game.santa.pos));

  let aim: Vec2 | null = null;
  let rawAim: Aim | null = null;
  const screen: ScreenTest = { isOnScreen: (p, height) => rig.isOnScreen(p, height) };
  const eventCounts: Record<string, number> = {};
  const empPulses: string[] = [];
  let offscreenAttacks = 0;
  const shake = new Shake();
  /** Seconds the simulation still holds still after a heavy hit. */
  let hitStop = 0;
  const held = { count: 0, seconds: 0 };
  let damageTaken = 0;
  /** The undying testing cheat; it carries over to the new Game a respawn brings. */
  let undying = false;
  const timings = { step: new TimingSeries(), draw: new TimingSeries(), frame: new TimingSeries() };

  const debug: ArenaDebugHook = {
    ...arenaDebug(() => source.game, rig.camera),
    offscreenAttacks: () => offscreenAttacks,
    threatArrows: () => threats.visibleCount,
    radioLine: () => radio.current,
    crosshairGap: () => crosshair.gap,
    cameraFocus: () => rig.focusPoint,
    eventCounts: () => ({ ...eventCounts }),
    empPulses: () => [...empPulses],
    menu: () => engine.menus.state(),
    juice: () => ({ trauma: shake.trauma, hitStops: held.count, heldSeconds: held.seconds }),
    damageTaken: () => damageTaken,
    undying: (on) => {
      undying = on;
    },
    perf: (fromStep = 0, fromFrame = 0) => ({
      step: timings.step.summary(fromStep),
      draw: timings.draw.summary(fromFrame),
      frame: timings.frame.summary(fromFrame),
      missedFrames: timings.frame.countAbove(MISSED_FRAME_MS, fromFrame),
      ...renderer.lastFrame,
    }),
    ...hooks.debug,
  };
  installDebugHook(debug);

  const clock = new FixedStepClock();
  const stopLoop = runAnimationLoop((elapsed) => {
    let pressedWhilePaused = NOTHING_PRESSED;
    if (source.paused) {
      pressedWhilePaused = input.sample().pressed;
    } else if (hitStop > 0) {
      // The held time is dropped, not owed: the world freezes, then carries on. Presses wait for the next step.
      const used = Math.min(hitStop, elapsed);
      hitStop -= used;
      held.seconds += used;
    } else {
      clock.advance(elapsed, (dt) => {
        // A pause can begin partway through a frame's steps.
        if (source.paused) return;
        const frame = input.sample();
        if (frame.pressed.has('pause') && hooks.onPause) {
          hooks.onPause();
          return;
        }
        rawAim = frame.aim;
        const aimTarget = pickAimTarget(frame.aim, rig, aimBodies(source.game.enemies));
        aim = aimDirection(frame.aim, source.game.santa.pos, rig, aimTarget?.height);
        source.game.santa.wounds.undying = undying;
        const started = performance.now();
        source.update(dt, controlsFrom(frame, aim, aimTarget), screen);
        timings.step.add(performance.now() - started);
        debug.steps++;
      });
    }

    if (source.game !== game) {
      game = source.game;
      rig.snapTo(frame(game.santa.pos));
    }

    // The camera has not moved since these steps ran, so this re-checks each attack against the frame they happened in.
    const events = source.drainEvents();
    for (const e of events) {
      eventCounts[e.type] = (eventCounts[e.type] ?? 0) + 1;
      if (e.type === 'santaHit') damageTaken += e.damage;
      if (e.type === 'enemyAttack' && !rig.isOnScreen(e.pos, e.height)) offscreenAttacks++;
      if (e.type === 'empPulse') {
        empPulses.push(e.source);
        if (e.source === 'jammer' && !rig.isOnScreen(e.pos, JAMMER.screenHeight)) offscreenAttacks++;
      }
      if (e.type === 'enemyHit' && e.zone) markers.add(e.zone, e.blocked, e.pos);
      if (e.type === 'droneCalled') radio.show(e.text);
      if (e.type === 'bark') {
        const speaker = game.enemies.find((enemy) => enemy.id === e.enemyId);
        if (speaker) barks.say(e.enemyId, e.text, speaker.pos);
      }
      for (const cue of soundsFor(e)) sfx.play(cue.id, { pan: cue.pos ? project(cue.pos, 0).ndcX * PAN_WIDTH : 0 });
      const juice = juiceFor(e, game.santa.pos);
      shake.add(juice.shake);
      if (juice.hitStop > hitStop) {
        if (hitStop <= 0) held.count++;
        hitStop = juice.hitStop;
      }
    }

    // Camera and views run per rendered frame, blending between steps for smooth motion.
    const frameDt = Math.min(elapsed, 0.1);
    const alpha = source.paused ? 1 : clock.alpha;
    const santaPos = lerpVec(game.santa.prevPos, game.santa.pos, alpha);
    rig.update(frameDt, rig.keepInView(santaPos, frame(cameraGoal(game, santaPos, aim))));
    stage.follow(rig.focusPoint);
    worldView.update(game, alpha, frameDt, events);
    hud.update(game);
    threats.update(threatSources(game.enemies, game.blasts, game.santa.pos), project);
    barks.update(frameDt, (id) => game.enemies.find((e) => e.id === id)?.pos ?? null, project);
    markers.update(frameDt, project);
    radio.update(frameDt);
    crosshair.update(crosshairView(game, santaPos, rawAim, aim, rig), project);
    hooks.onFrame?.({ dt: frameDt, events, pressedWhilePaused, project });
    const nudge = shake.update(frameDt, engine.save.data.settings.screenShake);
    const drawStarted = performance.now();
    rig.drawShaken(nudge, () => renderer.render(stage.scene, rig.camera));
    timings.draw.add(performance.now() - drawStarted);
    if (debug.frames > 0) timings.frame.add(elapsed * 1000);
    debug.frames++;
    debug.ready = true;
  });

  return () => {
    stopLoop();
    worldView.dispose();
    hud.dispose();
    threats.dispose();
    barks.dispose();
    markers.dispose();
    radio.dispose();
    crosshair.dispose();
    rig.resetMinimumView();
  };
}

/** Where the camera heads: ahead of Santa along his aim, and further the more he has aimed in. */
function cameraGoal(game: Game, santaPos: Vec2, aim: Vec2 | null): Vec2 {
  if (!aim) return santaPos;
  const santa = game.santa;
  return add(santaPos, scale(aim, AIM_LEAD + santa.rifle.stats.scopeReach * santa.sights.amount));
}

/**
 * The crosshair: on the cursor (or out along the stick), with its ticks as far
 * apart as the rounds can stray at that distance.
 */
function crosshairView(game: Game, santaPos: Vec2, rawAim: Aim | null, aim: Vec2 | null, picker: GroundPicker): CrosshairView | null {
  const santa = game.santa;
  if (!rawAim || !aim || !santa.alive) return null;
  const point =
    rawAim.kind === 'pointer'
      ? picker.groundPointAt(rawAim.ndcX, rawAim.ndcY, SHOT_HEIGHT)
      : add(santaPos, scale(aim, PAD_CROSSHAIR_REACH));
  if (!point) return null;
  const sights = santa.sights;
  const stray = sights.spread(santa.rifle.stats).across * santa.wounds.spreadFactor + Math.abs(sights.kickSide);
  return {
    point,
    height: SHOT_HEIGHT,
    gap: stray * distance(santaPos, point),
    across: { x: -aim.z, z: aim.x },
    aimed: sights.amount >= 1,
  };
}

function aimBodies(enemies: readonly Enemy[]): AimBody[] {
  return enemies
    .filter((e) => e.alive)
    .map((e) => ({ id: e.id, pos: e.pos, radius: e.radius, bottom: e.bodyBottom, top: e.bodyTop }));
}

function controlsFrom(frame: InputFrame, aim: Vec2 | null, aimTarget: AimTarget | null): PlayerControls {
  return {
    move: frame.move,
    aim,
    aimTarget,
    aiming: frame.aiming,
    dash: frame.pressed.has('dash'),
    firing: frame.firing,
    throwPresent: frame.pressed.has('present'),
    reload: frame.pressed.has('reload'),
    hook: frame.pressed.has('hook'),
    special: frame.pressed.has('special'),
    interact: frame.pressed.has('interact'),
    firstAid: frame.pressed.has('firstAid'),
  };
}

/** The read-only debug fields (plus the two testing cheats) that only need the current Game. */
function arenaDebug(
  current: () => Game,
  camera: Engine['rig']['camera'],
): Omit<
  ArenaDebugHook,
  'offscreenAttacks' | 'threatArrows' | 'radioLine' | 'crosshairGap' | 'cameraFocus' | 'eventCounts' | 'empPulses' | 'menu' | 'juice' | 'damageTaken' | 'undying' | 'perf'
> {
  return {
    mode: 'arena',
    ready: false,
    frames: 0,
    steps: 0,
    santa: () => {
      const santa = current().santa;
      return {
        x: santa.pos.x,
        z: santa.pos.z,
        facing: santa.facing,
        dashing: santa.isDashing,
        dashCooldown: santa.dashCooldownFraction,
        hp: santa.health.current,
        bleeding: santa.wounds.bleeding,
        wounded: ZONES.filter((zone) => santa.wounds.hitsOn(zone) > 0),
        dressings: santa.dressings,
        applyingFirstAid: santa.applyingFirstAid,
        cheatedDeaths: santa.wounds.cheatedDeaths,
        rounds: santa.rifle.rounds,
        reloading: santa.rifle.reloading,
        aimed: santa.sights.amount,
        presentReady: santa.presents.ready,
        scrambled: santa.scrambled,
        alive: santa.alive,
      };
    },
    enemies: () =>
      current().enemies.map((e) => ({
        id: e.id,
        type: e.type,
        x: e.pos.x,
        z: e.pos.z,
        hp: e.health.current,
        stunned: e.stunned,
        alerted: e.alerted,
        state: 'state' in e ? String(e.state) : '',
      })),
    devices: () =>
      current().devices.map((d) => ({
        id: d.id,
        kind: d.kind,
        x: d.pos.x,
        z: d.pos.z,
        charge: d.charge,
        state: 'state' in d ? String(d.state) : '',
      })),
    interactPrompt: () => current().interactTarget() !== null,
    pickups: () => current().pickups.length,
    blasts: () => current().blasts.length,
    spirit: () => current().spirit.value,
    hookState: () => current().hook.state,
    toScreen: (x, z) => {
      const p = new Vector3(x, SHOT_HEIGHT, z).project(camera);
      return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
    },
    fillSpirit: () => current().spirit.add(1000),
    heal: () => {
      const santa = current().santa;
      if (santa.alive) santa.wounds.patchUp();
    },
  };
}

/** Alerted enemies within range, and every pending blast. The arrows themselves only show for the off-screen ones. */
function threatSources(enemies: readonly Enemy[], blasts: readonly Blast[], santa: Vec2): ThreatSource[] {
  const sources: ThreatSource[] = [];
  for (const e of enemies) {
    if (e.alive && e.alerted && distance(e.pos, santa) <= THREAT_RANGE) {
      sources.push({ pos: e.pos, height: e.screenHeight, kind: 'enemy' });
    }
  }
  for (const b of blasts) sources.push({ pos: b.pos, height: 0, kind: 'blast' });
  return sources;
}
