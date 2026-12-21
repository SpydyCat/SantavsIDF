import { Vector3 } from 'three';
import type { Engine } from '../app/Engine';
import { FixedStepClock, runAnimationLoop } from '../core/Loop';
import { type Vec2, add, distance, lerpVec, scale } from '../core/math';
import { type ArenaDebugHook, installDebugHook } from '../debug';
import { SHOT_HEIGHT, aimDirection } from '../game/aim';
import type { GameEvent } from '../game/events';
import { Game } from '../game/Game';
import { type Device, JAMMER } from '../entities/devices';
import type { Enemy } from '../entities/Enemy';
import { cameraProjector } from '../render/projection';
import { WorldView } from '../render/views/WorldView';
import { BarkBubbles } from '../ui/BarkBubbles';
import { Hud } from '../ui/Hud';
import { type ThreatSource, ThreatIndicators } from '../ui/ThreatIndicators';
import { testArena, testArenaEnemies, testEmpSetup, testEncounterEnemies } from '../world/testArena';

/** How far the camera leans toward where Santa is aiming, in world units. */
const AIM_LEAD = 1.8;
/** Alerted enemies farther than this from Santa get no off-screen arrow. */
const THREAT_RANGE = 24;

export const ARENA_VARIANTS = ['dummies', 'encounter', 'emp'] as const;
export type ArenaVariant = (typeof ARENA_VARIANTS)[number];

function arenaSetup(variant: ArenaVariant): { enemies: Enemy[]; devices: Device[] } {
  switch (variant) {
    case 'dummies':
      return { enemies: testArenaEnemies(), devices: [] };
    case 'encounter':
      return { enemies: testEncounterEnemies(), devices: [] };
    case 'emp':
      return testEmpSetup();
  }
}

/** The test yard until the real level flow exists: training dummies, a live enemy squad, or EMP devices. */
export function startArena(engine: Engine, variant: ArenaVariant): void {
  const { stage, rig, renderer, input, assets, uiRoot } = engine;
  const game = new Game(testArena());
  const { enemies, devices } = arenaSetup(variant);
  for (const enemy of enemies) game.addEnemy(enemy);
  for (const device of devices) game.addDevice(device);
  const worldView = new WorldView(stage.scene, game, assets);
  const hud = new Hud(uiRoot);
  const threats = new ThreatIndicators(uiRoot);
  const barks = new BarkBubbles(uiRoot);
  const project = cameraProjector(rig.camera);
  rig.snapTo(game.santa.pos);

  let aim: Vec2 | null = null;
  const screen = { isOnScreen: (p: Vec2, height?: number) => rig.isOnScreen(p, height) };
  const eventCounts: Record<string, number> = {};
  const empPulses: string[] = [];
  let offscreenAttacks = 0;

  const debug: ArenaDebugHook = {
    mode: 'arena',
    ready: false,
    frames: 0,
    steps: 0,
    santa: () => ({
      x: game.santa.pos.x,
      z: game.santa.pos.z,
      facing: game.santa.facing,
      dashing: game.santa.isDashing,
      invulnerable: game.santa.isInvulnerable,
      dashCooldown: game.santa.dashCooldownFraction,
      hp: game.santa.health.current,
      scrambled: game.santa.scrambled,
    }),
    enemies: () =>
      game.enemies.map((e) => ({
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
      game.devices.map((d) => ({
        id: d.id,
        kind: d.kind,
        x: d.pos.x,
        z: d.pos.z,
        charge: d.charge,
        state: 'state' in d ? String(d.state) : '',
      })),
    interactPrompt: () => game.interactTarget() !== null,
    empPulses: () => [...empPulses],
    pickups: () => game.pickups.length,
    blasts: () => game.blasts.length,
    offscreenAttacks: () => offscreenAttacks,
    threatArrows: () => threats.visibleCount,
    spirit: () => game.spirit.value,
    hookState: () => game.hook.state,
    eventCounts: () => ({ ...eventCounts }),
    toScreen: (x, z) => {
      const p = new Vector3(x, SHOT_HEIGHT, z).project(rig.camera);
      return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
    },
    fillSpirit: () => game.spirit.add(1000),
    heal: () => {
      if (game.santa.alive) game.santa.health.heal(game.santa.health.max);
    },
  };
  installDebugHook(debug);

  const clock = new FixedStepClock();
  runAnimationLoop((elapsed) => {
    debug.steps += clock.advance(elapsed, (dt) => {
      const frame = input.sample();
      aim = aimDirection(frame.aim, game.santa.pos, rig);
      game.step(
        dt,
        {
          move: frame.move,
          aim,
          dash: frame.pressed.has('dash'),
          firing: frame.firing,
          hook: frame.pressed.has('hook'),
          special: frame.pressed.has('special'),
          interact: frame.pressed.has('interact'),
        },
        screen,
      );
    });

    // The camera has not moved since these steps ran, so this re-checks each attack against the frame they happened in.
    const events: GameEvent[] = game.drainEvents();
    for (const e of events) {
      eventCounts[e.type] = (eventCounts[e.type] ?? 0) + 1;
      if (e.type === 'enemyAttack' && !rig.isOnScreen(e.pos, e.height)) offscreenAttacks++;
      if (e.type === 'empPulse') {
        empPulses.push(e.source);
        if (e.source === 'jammer' && !rig.isOnScreen(e.pos, JAMMER.screenHeight)) offscreenAttacks++;
      }
      if (e.type === 'bark') {
        const speaker = game.enemies.find((enemy) => enemy.id === e.enemyId);
        if (speaker) barks.say(e.enemyId, e.text, speaker.pos);
      }
    }

    // Camera and views run per rendered frame, blending between steps for smooth motion.
    const frameDt = Math.min(elapsed, 0.1);
    const santaPos = lerpVec(game.santa.prevPos, game.santa.pos, clock.alpha);
    rig.update(frameDt, aim ? add(santaPos, scale(aim, AIM_LEAD)) : santaPos);
    stage.follow(rig.focusPoint);
    worldView.update(game, clock.alpha, frameDt, events);
    hud.update(game);
    threats.update(threatSources(game.enemies, game.blasts, game.santa.pos), project);
    barks.update(frameDt, (id) => game.enemies.find((e) => e.id === id)?.pos ?? null, project);
    renderer.render(stage.scene, rig.camera);
    debug.frames++;
    debug.ready = true;
  });
}

/** Alerted enemies within range, and every pending blast. The arrows themselves only show for the off-screen ones. */
function threatSources(enemies: readonly Enemy[], blasts: Game['blasts'], santa: Vec2): ThreatSource[] {
  const sources: ThreatSource[] = [];
  for (const e of enemies) {
    if (e.alive && e.alerted && distance(e.pos, santa) <= THREAT_RANGE) {
      sources.push({ pos: e.pos, height: e.screenHeight, kind: 'enemy' });
    }
  }
  for (const b of blasts) sources.push({ pos: b.pos, height: 0, kind: 'blast' });
  return sources;
}
