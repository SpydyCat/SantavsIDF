import { Vector3 } from 'three';
import { Input } from './core/Input';
import { FixedStepClock, runAnimationLoop } from './core/Loop';
import { type Vec2, add, lerpVec, scale } from './core/math';
import { type DebugHook, installDebugHook } from './debug';
import { SHOT_HEIGHT, aimDirection } from './game/aim';
import type { GameEvent } from './game/events';
import { Game } from './game/Game';
import { CameraRig } from './render/CameraRig';
import { GameRenderer } from './render/Renderer';
import { Stage } from './render/Stage';
import { WorldView } from './render/views/WorldView';
import { Hud } from './ui/Hud';
import { testArena, testArenaEnemies } from './world/testArena';

/** How far the camera leans toward where Santa is aiming, in world units. */
const AIM_LEAD = 1.8;

const canvas = document.getElementById('game');
const uiRoot = document.getElementById('ui');
if (!(canvas instanceof HTMLCanvasElement) || !uiRoot) throw new Error('Missing #game canvas or #ui root');

const renderer = new GameRenderer(canvas);
const stage = new Stage();
const rig = new CameraRig(window.innerWidth / window.innerHeight);
const input = new Input({
  keys: window,
  pointer: canvas,
  gamepads: () => navigator.getGamepads?.() ?? [],
});

const game = new Game(testArena());
for (const enemy of testArenaEnemies()) game.addEnemy(enemy);
const worldView = new WorldView(stage.scene, game);
const hud = new Hud(uiRoot);
rig.snapTo(game.santa.pos);

let aim: Vec2 | null = null;
const screen = { isOnScreen: (p: Vec2) => rig.isOnScreen(p) };
const eventCounts: Record<string, number> = {};

const debug: DebugHook = {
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
  }),
  enemies: () =>
    game.enemies.map((e) => ({ id: e.id, type: e.type, x: e.pos.x, z: e.pos.z, hp: e.health.current, stunned: e.stunned })),
  pickups: () => game.pickups.length,
  spirit: () => game.spirit.value,
  hookState: () => game.hook.state,
  eventCounts: () => ({ ...eventCounts }),
  toScreen: (x, z) => {
    const p = new Vector3(x, SHOT_HEIGHT, z).project(rig.camera);
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
  },
  fillSpirit: () => game.spirit.add(1000),
};
installDebugHook(debug);

function resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  rig.setAspect(window.innerWidth / window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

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
      },
      screen,
    );
  });

  const events: GameEvent[] = game.drainEvents();
  for (const e of events) eventCounts[e.type] = (eventCounts[e.type] ?? 0) + 1;

  // Camera and views run per rendered frame, blending between steps for smooth motion.
  const frameDt = Math.min(elapsed, 0.1);
  const santaPos = lerpVec(game.santa.prevPos, game.santa.pos, clock.alpha);
  rig.update(frameDt, aim ? add(santaPos, scale(aim, AIM_LEAD)) : santaPos);
  stage.follow(rig.focusPoint);
  worldView.update(game, clock.alpha, frameDt, events);
  hud.update(game);
  renderer.render(stage.scene, rig.camera);
  debug.frames++;
  debug.ready = true;
});
