import { AssetLibrary } from '../assets/AssetLibrary';
import { Music } from '../audio/Music';
import { Sfx, installAudioHook } from '../audio/Sfx';
import type { SoundId } from '../audio/sounds';
import { Input } from '../core/Input';
import { CameraRig } from '../render/CameraRig';
import { GameRenderer } from '../render/Renderer';
import { Stage } from '../render/Stage';
import { type MenuSound, MenuStack } from '../ui/MenuStack';
import { SaveStore, browserStorage } from './save';

const MENU_SOUNDS: Record<MenuSound, SoundId> = { move: 'uiMove', confirm: 'uiConfirm', back: 'uiBack' };

/** The long-lived pieces every screen shares: renderer, scene, camera, input, assets, music, sound effects, menus and the save. */
export interface Engine {
  readonly canvas: HTMLCanvasElement;
  readonly uiRoot: HTMLElement;
  readonly renderer: GameRenderer;
  readonly stage: Stage;
  readonly rig: CameraRig;
  readonly input: Input;
  readonly assets: AssetLibrary;
  readonly music: Music;
  readonly sfx: Sfx;
  readonly menus: MenuStack;
  readonly save: SaveStore;
}

export function createEngine(canvas: HTMLCanvasElement, uiRoot: HTMLElement): Engine {
  const renderer = new GameRenderer(canvas);
  const rig = new CameraRig(window.innerWidth / window.innerHeight);
  const input = new Input({ keys: window, pointer: canvas, gamepads: () => navigator.getGamepads?.() ?? [] });
  const save = new SaveStore(browserStorage());
  const { settings } = save.data;
  const sfx = new Sfx(settings.sfxVolume);
  installAudioHook(sfx);
  const engine: Engine = {
    canvas,
    uiRoot,
    renderer,
    stage: new Stage(),
    rig,
    input,
    assets: new AssetLibrary(),
    music: new Music(settings.musicVolume),
    sfx,
    menus: new MenuStack(uiRoot, input, (sound) => sfx.play(MENU_SOUNDS[sound])),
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
