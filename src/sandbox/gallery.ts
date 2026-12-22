import { type AnimationClip, AnimationMixer, ConeGeometry, GridHelper, Mesh, type Object3D, Vector3 } from 'three';
import { ALL_MODEL_KEYS } from '../assets/manifest';
import type { Engine } from '../app/Engine';
import { runAnimationLoop } from '../core/Loop';
import { type BaseDebugHook, installDebugHook } from '../debug';
import { toonMaterial } from '../render/toon';
import { dressAsSanta } from '../render/views/santaCostume';

const COLUMNS = 6;
const SPACING = 3.2;

/**
 * Asset check screen (?sandbox=gallery): every model in a grid on a 1-unit
 * floor grid, each with a red cone pointing +Z (the direction models must face)
 * and its manifest key as a label.
 */
export function startGallery(engine: Engine): void {
  const { stage, rig, renderer, assets, uiRoot } = engine;
  const params = new URLSearchParams(window.location.search);
  // ?filter=blaster shows only models whose key contains "blaster".
  const filter = params.get('filter')?.toLowerCase() ?? '';
  const keys = ALL_MODEL_KEYS.filter((k) => k.toLowerCase().includes(filter));
  // ?turn=90 turns every model by that many degrees, to check its sides.
  const turn = (Number(params.get('turn')) || 0) * (Math.PI / 180);
  // ?clip=Run_Shoot&t=0.3 poses animated models at that moment of the clip whose name ends with it.
  const clipName = params.get('clip');
  const clipTime = Number(params.get('t')) || 0;
  const columns = Math.min(COLUMNS, keys.length);
  const rows = Math.ceil(keys.length / columns);
  const width = columns * SPACING;
  const depth = rows * SPACING;

  const grid = new GridHelper(Math.max(width, depth) + 4, Math.max(width, depth) + 4, 0x444444, 0x3a3a3a);
  stage.scene.add(grid);
  const arrowMaterial = toonMaterial(0xe63946);
  const labels: { el: HTMLDivElement; anchor: Vector3 }[] = [];

  keys.forEach((key, i) => {
    const x = (i % columns) * SPACING - width / 2 + SPACING / 2;
    const z = Math.floor(i / columns) * SPACING - depth / 2 + SPACING / 2;
    // Unique materials so dressing Santa doesn't recolour the shared template.
    const model = assets.instance(key, { uniqueMaterials: true });
    if (key === 'santa') dressAsSanta(model);
    const clip = clipName ? assets.clips(key).find((c) => c.name.endsWith(clipName)) : undefined;
    if (clip) poseAt(model, clip, clipTime);
    model.position.set(x, 0, z);
    model.rotation.y = turn;
    stage.scene.add(model);

    const arrow = new Mesh(new ConeGeometry(0.12, 0.4, 10), arrowMaterial);
    arrow.rotation.x = Math.PI / 2; // tip along +Z
    arrow.position.set(x, 0.05, z + 1.1);
    stage.scene.add(arrow);

    const size = assets.size(key);
    const el = document.createElement('div');
    el.className = 'gallery-label';
    el.textContent = `${key}  ${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)}`;
    uiRoot.append(el);
    labels.push({ el, anchor: new Vector3(x, 0, z - 1.0) });
  });

  rig.setMinimumView(width + 2, depth + 2);
  rig.snapTo({ x: 0, z: 0 });

  const debug: BaseDebugHook = { mode: 'gallery', ready: false, frames: 0, steps: 0, menu: () => null };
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

/** Holds `model` still at `time` seconds into `clip`. */
function poseAt(model: Object3D, clip: AnimationClip, time: number): void {
  const mixer = new AnimationMixer(model);
  mixer.clipAction(clip).play();
  mixer.setTime(time);
}
