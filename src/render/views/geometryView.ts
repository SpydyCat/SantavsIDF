import { BoxGeometry, Group, type Material, Mesh, type MeshToonMaterial, type Object3D, PlaneGeometry } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import type { ModelKey } from '../../assets/manifest';
import type { LevelGeometry, Solid } from '../../world/geometry';
import { mergeByMaterial } from '../mergeMeshes';
import { noOutline, toonMaterial } from '../toon';

/** Depth (world units along Z) of one band of level geometry. */
const BAND_DEPTH = 12;
/**
 * How far from the camera's focus a band stays in the scene: further north
 * (-Z, the top of the screen, which the tilted camera sees more of) than south.
 * Both reach well past the screen's edges, so nothing pops in where it can be seen.
 */
const NORTH_REACH = 30;
const SOUTH_REACH = 22;

interface Band {
  group: Group;
  minZ: number;
  maxZ: number;
}

/**
 * The ground and every solid of a level, split into bands along Z. Only the
 * bands near the camera sit in the scene, so a long, dense level costs no
 * more per frame than the part of it on screen.
 */
export class LevelGeometryView {
  readonly root = new Group();
  /** The force-field gate meshes, tagged with their gate id. */
  readonly gates: Object3D[] = [];
  private readonly bands: Band[] = [];
  private readonly ground: Mesh;
  /** Materials made for this level alone; the models' materials belong to the asset library. */
  private readonly ownMaterials: Material[] = [];

  constructor(level: LevelGeometry, assets: AssetLibrary) {
    this.root.name = 'level-geometry';
    const groundMaterial = toonMaterial(level.groundColor);
    this.ownMaterials.push(groundMaterial);
    const ground = new Mesh(new PlaneGeometry(level.width, level.depth), groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.ground = ground;
    this.root.add(ground);

    const byIndex = new Map<number, Band>();
    const statics = new Map<Band, Group>();
    for (const solid of level.solids) {
      const { box } = solid;
      const index = Math.floor((box.minZ + box.maxZ) / 2 / BAND_DEPTH);
      let band = byIndex.get(index);
      if (!band) {
        band = { group: new Group(), minZ: box.minZ, maxZ: box.maxZ };
        byIndex.set(index, band);
        this.bands.push(band);
      }
      band.minZ = Math.min(band.minZ, box.minZ);
      band.maxZ = Math.max(band.maxZ, box.maxZ);
      const mesh = this.solidObject(solid, assets);
      if (solid.gate) {
        this.gates.push(mesh);
        band.group.add(mesh);
        continue;
      }
      let group = statics.get(band);
      if (!group) {
        group = new Group();
        statics.set(band, group);
      }
      group.add(mesh);
    }
    // Everything but the gates (which switch off) is merged into one mesh per material per band.
    for (const [band, group] of statics) band.group.add(mergeByMaterial(group));
    freeze(ground);
    for (const band of this.bands) freeze(band.group);
  }

  /** Keeps only the bands within reach of `focusZ` in the scene. */
  update(focusZ: number): void {
    for (const band of this.bands) {
      const near = band.maxZ > focusZ - NORTH_REACH && band.minZ < focusZ + SOUTH_REACH;
      if (near && !band.group.parent) this.root.add(band.group);
      else if (!near && band.group.parent) this.root.remove(band.group);
    }
  }

  /** Frees the GPU buffers: every geometry here was built for this level (merged or boxed). */
  dispose(): void {
    for (const object of [this.ground, ...this.bands.map((band) => band.group)]) {
      object.traverse((o) => {
        if (o instanceof Mesh) o.geometry.dispose();
      });
    }
    for (const material of this.ownMaterials) material.dispose();
  }

  private solidObject(solid: Solid, assets: AssetLibrary): Object3D {
    if (solid.style === 'gate' || !solid.model) {
      const mesh = solid.style === 'gate' ? gateMesh(solid) : boxMesh(solid);
      this.ownMaterials.push(mesh.material);
      return mesh;
    }
    if (solid.style === 'fence') return fenceRow(solid, solid.model, assets);
    return fittedModel(solid, solid.model, assets);
  }
}

/**
 * Level geometry never moves (gates only switch visibility): compute its
 * matrices once and leave it out of every frame's matrix update. Its parent
 * (the world's root) never moves either.
 */
function freeze(object: Object3D): void {
  object.updateMatrixWorld(true);
  object.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.matrixWorldAutoUpdate = false;
  });
}

function boxMesh(solid: Solid): Mesh<BoxGeometry, MeshToonMaterial> {
  const { box } = solid;
  const width = box.maxX - box.minX;
  const depth = box.maxZ - box.minZ;
  const seeThrough = solid.style === 'fence';
  const material = toonMaterial(solid.color, seeThrough ? { transparent: true, opacity: 0.45 } : {});
  const mesh = new Mesh(new BoxGeometry(width, solid.height, depth), material);
  mesh.position.set((box.minX + box.maxX) / 2, solid.height / 2, (box.minZ + box.maxZ) / 2);
  mesh.castShadow = !seeThrough;
  mesh.receiveShadow = true;
  return mesh;
}

/** A see-through glowing force field, tagged with its gate id so it can be switched off. */
function gateMesh(solid: Solid): Mesh<BoxGeometry, MeshToonMaterial> {
  const { box } = solid;
  const material = toonMaterial(solid.color, {
    emissive: solid.color,
    emissiveIntensity: 0.7,
    transparent: true,
    opacity: 0.4,
  });
  const mesh = new Mesh(new BoxGeometry(box.maxX - box.minX, solid.height, box.maxZ - box.minZ), material);
  mesh.position.set((box.minX + box.maxX) / 2, solid.height / 2, (box.minZ + box.maxZ) / 2);
  mesh.userData.gate = solid.gate;
  noOutline(mesh);
  return mesh;
}

/**
 * A model stretched to fill the solid's box exactly, so what you see is what
 * you collide with. It is turned 90° when that matches the box's long side.
 */
function fittedModel(solid: Solid, key: ModelKey, assets: AssetLibrary): Object3D {
  const { box } = solid;
  const width = box.maxX - box.minX;
  const depth = box.maxZ - box.minZ;
  const size = assets.size(key);
  const turn = size.x >= size.z !== width >= depth;
  const inner = assets.instance(key);
  inner.rotation.y = turn ? Math.PI / 2 : 0;
  const outer = new Group();
  outer.add(inner);
  outer.scale.set(width / (turn ? size.z : size.x), solid.height / size.y, depth / (turn ? size.x : size.z));
  outer.position.set((box.minX + box.maxX) / 2, 0, (box.minZ + box.maxZ) / 2);
  return outer;
}

/** Fence panels tiled along the box's long side, each stretched to share the length evenly. */
function fenceRow(solid: Solid, key: ModelKey, assets: AssetLibrary): Object3D {
  const { box } = solid;
  const width = box.maxX - box.minX;
  const depth = box.maxZ - box.minZ;
  const alongZ = depth > width;
  const length = alongZ ? depth : width;
  const panel = assets.size(key);
  const count = Math.max(1, Math.round(length / panel.x));
  const panelLength = length / count;
  const row = new Group();
  const cx = (box.minX + box.maxX) / 2;
  const cz = (box.minZ + box.maxZ) / 2;
  for (let i = 0; i < count; i++) {
    const offset = -length / 2 + panelLength * (i + 0.5);
    const inner = assets.instance(key);
    inner.rotation.y = alongZ ? Math.PI / 2 : 0;
    const outer = new Group();
    outer.add(inner);
    outer.scale.set(
      alongZ ? 1 : panelLength / panel.x,
      solid.height / panel.y,
      alongZ ? panelLength / panel.x : 1,
    );
    outer.position.set(alongZ ? cx : cx + offset, 0, alongZ ? cz + offset : cz);
    row.add(outer);
  }
  return row;
}
