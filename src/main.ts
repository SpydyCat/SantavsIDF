import { startBoss } from './app/bossScreen';
import { createEngine } from './app/Engine';
import { startLevel } from './app/levelScreen';
import { ALL_MODEL_KEYS } from './assets/manifest';
import { IRON_DOME } from './content/bosses/ironDome';
import { EMP_LEVEL } from './content/levels/emp';
import { ARENA_VARIANTS, type ArenaVariant, startArena } from './sandbox/arena';
import { startGallery } from './sandbox/gallery';
import { LoadingScreen } from './ui/LoadingScreen';

async function boot(): Promise<void> {
  const canvas = document.getElementById('game');
  const uiRoot = document.getElementById('ui');
  if (!(canvas instanceof HTMLCanvasElement) || !uiRoot) throw new Error('Missing #game canvas or #ui root');

  const engine = createEngine(canvas, uiRoot);
  const loading = new LoadingScreen(uiRoot);
  try {
    await engine.assets.load(ALL_MODEL_KEYS, (f) => loading.setProgress(f));
  } catch (err) {
    loading.showError('Could not load the game files. Please reload the page.');
    throw err;
  }
  loading.dispose();

  const params = new URLSearchParams(window.location.search);
  const sandbox = params.get('sandbox');
  if (params.get('level') === 'emp') startLevel(engine, EMP_LEVEL);
  else if (params.get('boss') === 'iron-dome') startBoss(engine, IRON_DOME);
  else if (sandbox === 'gallery') startGallery(engine);
  else startArena(engine, isArenaVariant(sandbox) ? sandbox : 'dummies');
}

function isArenaVariant(name: string | null): name is ArenaVariant {
  return ARENA_VARIANTS.some((variant) => variant === name);
}

boot().catch((err: unknown) => {
  console.error(err);
});
