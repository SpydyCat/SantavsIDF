import { FixedStepClock, runAnimationLoop } from './core/Loop';
import { type DebugHook, installDebugHook } from './debug';
import { CameraRig } from './render/CameraRig';
import { GameRenderer } from './render/Renderer';
import { Stage } from './render/Stage';
import { buildTestScene } from './render/testScene';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing <canvas id="game">');

const renderer = new GameRenderer(canvas);
const stage = new Stage();
const rig = new CameraRig(window.innerWidth / window.innerHeight);
buildTestScene(stage.scene);

const debug: DebugHook = { ready: false, frames: 0, steps: 0 };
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
    rig.update(dt, { x: 0, z: 0 });
    stage.follow(rig.focusPoint);
  });
  renderer.render(stage.scene, rig.camera);
  debug.frames++;
  debug.ready = true;
});
