import { AssetLibrary } from '../assets/AssetLibrary';
import { Music } from '../audio/Music';
import { Input } from '../core/Input';
import { CameraRig } from '../render/CameraRig';
import { GameRenderer } from '../render/Renderer';
import { Stage } from '../render/Stage';
import { MenuStack } from '../ui/MenuStack';
import { SaveStore, browserStorage } from './save';

/** The long-lived pieces every screen shares: renderer, scene, camera, input, assets, music, menus and the save. */
export interface Engine {
  readonly canvas: HTMLCanvasElement;
  readonly uiRoot: HTMLElement;
  readonly renderer: GameRenderer;
  readonly stage: Stage;
  readonly rig: CameraRig;
  readonly input: Input;
  readonly assets: AssetLibrary;
  readonly music: Music;
  readonly menus: MenuStack;
  readonly save: SaveStore;
}

export function createEngine(canvas: HTMLCanvasElement, uiRoot: HTMLElement): Engine {
  const renderer = new GameRenderer(canvas);
  const rig = new CameraRig(window.innerWidth / window.innerHeight);
  const input = new Input({ keys: window, pointer: canvas, gamepads: () => navigator.getGamepads?.() ?? [] });
  const save = new SaveStore(browserStorage());
  const engine: Engine = {
    canvas,
    uiRoot,
    renderer,
    stage: new Stage(),
    rig,
    input,
    assets: new AssetLibrary(),
    music: new Music(save.data.settings.musicVolume),
    menus: new MenuStack(uiRoot, input),
    save,
  };
  const resize = (): void => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    rig.setAspect(window.innerWidth / window.innerHeight);
  };
  window.addEventListener('resize', resize);
  resize();
  return engine;
}
