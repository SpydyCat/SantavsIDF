import { GridHelper, Mesh, PlaneGeometry, Vector3 } from 'three';
import type { Engine } from '../app/Engine';
import { ACTION_PARTS, CALIBER_PARTS, type GunBuild, buildProblem, parseBuild } from '../content/gunParts';
import { runAnimationLoop } from '../core/Loop';
import { type GunGalleryDebugHook, installDebugHook } from '../debug';
import { gunStats } from '../game/gunStats';
import { gunModel } from '../render/gun/gunModel';
import { toonMaterial } from '../render/toon';

/** Guns are shown this many times their size in Santa's hands, lying in profile. */
const SHOW_SCALE = 5;
const COLUMNS = 2;
const COLUMN_SPACING = 9;
const ROW_SPACING = 4.8;
/** Height the guns float at, so their undersides show. */
const SHOW_HEIGHT = 1.2;
/** A light floor, so the dark guns stand out. */
const FLOOR_COLOR = 0x8f877a;

interface Showpiece {
  name: string;
  build: GunBuild | null;
  /** Why the build cannot be made, or why its text could not be read. */
  problem: string | null;
}

/** A spread of builds, sane and otherwise, including the one the gunsmith refuses. */
const SHOWCASE: readonly [name: string, build: string][] = [
  ['Starting carbine', ''],
  ['Suppressed carbine', 'muzzle:suppressor,optic:redDot,foregrip:vertical'],
  ['Marksman 7.62', 'caliber:7.62,action:semi,barrel:24,optic:x8,stock:heavy,foregrip:bipod'],
  ['Bullpup', 'magazinePosition:bullpup,barrel:18,optic:x2,muzzle:flashHider,foregrip:angled'],
  ['Grip-fed 9 mm', 'caliber:9mm,barrel:6,magazinePosition:grip,stock:folding,optic:redDot'],
  ['.50, full auto, top-fed, 2.5-inch', 'caliber:.50,action:auto,barrel:2.5,magazinePosition:top'],
  ['Drum-fed 7.62', 'caliber:7.62,barrel:20,magazineSize:drum,foregrip:bipod,muzzle:brake,stock:heavy,optic:x4'],
  ['Stockless bullpup', 'magazinePosition:bullpup,stock:none'],
];

/**
 * Gun check screen (?sandbox=gun): the showcase builds, or one build given as
 * ?build=caliber:.50,barrel:2.5,… (slots left out come from the starting rifle),
 * drawn from their parts with their numbers underneath.
 */
export function startGunGallery(engine: Engine): void {
  const { stage, rig, renderer, uiRoot } = engine;
  const requested = new URLSearchParams(window.location.search).get('build');
  const pieces = requested === null ? SHOWCASE.map(([name, text]) => showpiece(name, text)) : [showpiece('Requested build', requested)];
  const columns = Math.min(COLUMNS, pieces.length);
  const rows = Math.ceil(pieces.length / columns);
  const width = columns * COLUMN_SPACING;
  const depth = rows * ROW_SPACING;

  const floor = new Mesh(new PlaneGeometry(width + 6, depth + 6), toonMaterial(FLOOR_COLOR));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const grid = new GridHelper(Math.max(width, depth) + 6, Math.max(width, depth) + 6, 0x6f685d, 0x7d766a);
  grid.position.y = 0.01;
  stage.scene.add(floor, grid);
  const labels: { el: HTMLDivElement; anchor: Vector3 }[] = [];
  pieces.forEach((piece, i) => {
    const x = (i % columns) * COLUMN_SPACING - width / 2 + COLUMN_SPACING / 2;
    const z = Math.floor(i / columns) * ROW_SPACING - depth / 2 + ROW_SPACING / 2;
    if (piece.build && !piece.problem) {
      const gun = gunModel(piece.build).root;
      gun.scale.setScalar(SHOW_SCALE);
      // Barrel to the right (+X): +Z turns to +X.
      gun.rotation.y = Math.PI / 2;
      gun.position.set(x, SHOW_HEIGHT, z);
      stage.scene.add(gun);
    }
    const el = document.createElement('div');
    el.className = 'gallery-label gun-label';
    el.textContent = `${piece.name}\n${piece.problem ?? describe(piece.build!)}`;
    uiRoot.append(el);
    labels.push({ el, anchor: new Vector3(x, 0, z + 0.4) });
  });

  rig.setMinimumView(width + 1, depth + 1);
  rig.snapTo({ x: 0, z: 0 });

  const debug: GunGalleryDebugHook = {
    mode: 'gunGallery',
    ready: false,
    frames: 0,
    steps: 0,
    menu: () => null,
    guns: () => pieces.map((p) => ({ name: p.name, problem: p.problem, length: p.build && !p.problem ? gunStats(p.build).length : null })),
  };
  installDebugHook(debug);

  const projected = new Vector3();
  runAnimationLoop(() => {
    stage.follow({ x: 0, z: 0 });
    for (const { el, anchor } of labels) {
      projected.copy(anchor).project(rig.camera);
      el.style.left = `${((projected.x + 1) / 2) * window.innerWidth}px`;
      el.style.top = `${((1 - projected.y) / 2) * window.innerHeight}px`;
    }
    renderer.render(stage.scene, rig.camera);
    debug.frames++;
    debug.steps++;
    debug.ready = true;
  });
}

function showpiece(name: string, text: string): Showpiece {
  try {
    const build = parseBuild(text);
    return { name, build, problem: buildProblem(build) };
  } catch (err) {
    return { name, build: null, problem: err instanceof Error ? err.message : String(err) };
  }
}

/** Two lines of the numbers that matter. */
function describe(build: GunBuild): string {
  const s = gunStats(build);
  const what = [`${CALIBER_PARTS[build.caliber].label}, ${ACTION_PARTS[build.action].label.toLowerCase()}`, `${s.magazine} rds`, `${s.weight.toFixed(1)} kg`, `${s.length.toFixed(1)} in`];
  const how = [`power ${Math.round(s.power * 100)}%`, `noise ${Math.round(s.noise)}`, `aim ${s.aimTime.toFixed(2)} s`];
  return `${what.join(' · ')}\n${how.join(' · ')}`;
}
