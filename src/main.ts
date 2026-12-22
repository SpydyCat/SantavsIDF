import { createEngine } from './app/Engine';
import { GameFlow } from './app/flow';
import { ALL_MODEL_KEYS } from './assets/manifest';
import { type GunBuild, buildProblem, parseBuild } from './content/gunParts';
import { ARENA_VARIANTS, type ArenaVariant, startArena } from './sandbox/arena';
import { startGallery } from './sandbox/gallery';
import { startGunGallery } from './sandbox/gunGallery';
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
  else if (sandbox === 'gun') startGunGallery(engine);
  else if (isArenaVariant(sandbox)) startArena(engine, sandbox, requestedGun(params));
  else flow.title();
}

/** ?build=caliber:.50,barrel:2.5,… hands Santa that gun in the test yard (slots left out come from the starting rifle). */
function requestedGun(params: URLSearchParams): GunBuild | undefined {
  const text = params.get('build');
  if (text === null) return undefined;
  const build = parseBuild(text);
  const problem = buildProblem(build);
  if (problem) throw new Error(problem);
  return build;
}

function isArenaVariant(name: string | null): name is ArenaVariant {
  return ARENA_VARIANTS.some((variant) => variant === name);
}

boot().catch((err: unknown) => {
  console.error(err);
});
