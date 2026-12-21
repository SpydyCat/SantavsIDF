import { Input } from './core/Input';
import { FixedStepClock, runAnimationLoop } from './core/Loop';
import { type Vec2, add, lerpVec, scale } from './core/math';
import { type DebugHook, installDebugHook } from './debug';
import { aimDirection } from './game/aim';
import { Game } from './game/Game';
import { CameraRig } from './render/CameraRig';
import { GameRenderer } from './render/Renderer';
import { Stage } from './render/Stage';
import { buildGeometryView } from './render/views/geometryView';
import { SantaView } from './render/views/SantaView';
import { testArena } from './world/testArena';

/** How far the camera leans toward where Santa is aiming, in world units. */
const AIM_LEAD = 1.8;

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing <canvas id="game">');

const renderer = new GameRenderer(canvas);
const stage = new Stage();
const rig = new CameraRig(window.innerWidth / window.innerHeight);
const input = new Input({
  keys: window,
  pointer: canvas,
  gamepads: () => navigator.getGamepads?.() ?? [],
});

const game = new Game(testArena());
stage.scene.add(buildGeometryView(game.level));
const santaView = new SantaView();
stage.scene.add(santaView.root);
rig.snapTo(game.santa.pos);

let aim: Vec2 | null = null;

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
  }),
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
    game.step(dt, { move: frame.move, aim, dash: frame.pressed.has('dash') });
  });

  // Camera and views run per rendered frame, blending between steps for smooth motion.
  const santaPos = lerpVec(game.santa.prevPos, game.santa.pos, clock.alpha);
  rig.update(Math.min(elapsed, 0.1), aim ? add(santaPos, scale(aim, AIM_LEAD)) : santaPos);
  stage.follow(rig.focusPoint);
  santaView.update(game.santa, clock.alpha, game.time);
  renderer.render(stage.scene, rig.camera);
  debug.frames++;
  debug.ready = true;
});
