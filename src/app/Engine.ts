import { AssetLibrary } from '../assets/AssetLibrary';
import { Input } from '../core/Input';
import { CameraRig } from '../render/CameraRig';
import { GameRenderer } from '../render/Renderer';
import { Stage } from '../render/Stage';

/** The long-lived pieces every screen shares: renderer, scene, camera, input, loaded assets and the UI root. */
export interface Engine {
  readonly canvas: HTMLCanvasElement;
  readonly uiRoot: HTMLElement;
  readonly renderer: GameRenderer;
  readonly stage: Stage;
  readonly rig: CameraRig;
  readonly input: Input;
  readonly assets: AssetLibrary;
}

export function createEngine(canvas: HTMLCanvasElement, uiRoot: HTMLElement): Engine {
  const renderer = new GameRenderer(canvas);
  const rig = new CameraRig(window.innerWidth / window.innerHeight);
  const engine: Engine = {
    canvas,
    uiRoot,
    renderer,
    stage: new Stage(),
    rig,
    input: new Input({ keys: window, pointer: canvas, gamepads: () => navigator.getGamepads?.() ?? [] }),
    assets: new AssetLibrary(),
  };
  const resize = (): void => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    rig.setAspect(window.innerWidth / window.innerHeight);
  };
  window.addEventListener('resize', resize);
  resize();
  return engine;
}
