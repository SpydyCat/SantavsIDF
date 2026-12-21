import { createEngine } from './app/Engine';
import { GameFlow } from './app/flow';
import { ALL_MODEL_KEYS } from './assets/manifest';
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

  // Query strings jump straight to a stage or a sandbox, for development and the smoke tests.
  const params = new URLSearchParams(window.location.search);
  const sandbox = params.get('sandbox');
  const flow = new GameFlow(engine);
  if (params.get('level') === 'emp') flow.startRun('emp');
  else if (params.get('boss') === 'iron-dome') flow.startRun('ironDome');
  else if (sandbox === 'gallery') startGallery(engine);
  else if (isArenaVariant(sandbox)) startArena(engine, sandbox);
  else flow.title();
}

function isArenaVariant(name: string | null): name is ArenaVariant {
  return ARENA_VARIANTS.some((variant) => variant === name);
}

boot().catch((err: unknown) => {
  console.error(err);
});
