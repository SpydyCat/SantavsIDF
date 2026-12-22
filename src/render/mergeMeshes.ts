import { type BufferGeometry, Group, type Material, type Matrix4, Mesh, type Object3D, SkinnedMesh } from 'three';
import { deinterleaveGeometry, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Rebuilds everything under `root` as one mesh per material (and shadow
 * setting), baked into `root`'s space: the same look in far fewer draw calls,
 * and far fewer objects for the outline and shadow passes to walk. Only for
 * things that never animate or move apart.
 */
export function mergeByMaterial(root: Object3D): Group {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const parts = new Map<string, { material: Material; castShadow: boolean; receiveShadow: boolean; geometries: BufferGeometry[] }>();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    if (o instanceof SkinnedMesh) throw new Error(`Mesh "${o.name}" is skinned and cannot be merged`);
    if (Array.isArray(o.material)) throw new Error(`Mesh "${o.name}" has several materials and cannot be merged`);
    const material: Material = o.material;
    const key = `${material.uuid}|${o.castShadow}|${o.receiveShadow}`;
    let part = parts.get(key);
    if (!part) {
      part = { material, castShadow: o.castShadow, receiveShadow: o.receiveShadow, geometries: [] };
      parts.set(key, part);
    }
    part.geometries.push(bake(o.geometry, toRoot.clone().multiply(o.matrixWorld)));
  });
  const merged = new Group();
  for (const part of parts.values()) {
    const geometry = mergeGeometries(mergeable(part.geometries));
    if (!geometry) throw new Error(`Could not merge the meshes that use material "${part.material.name}"`);
    const mesh = new Mesh(geometry, part.material);
    mesh.castShadow = part.castShadow;
    mesh.receiveShadow = part.receiveShadow;
    merged.add(mesh);
  }
  return merged;
}

/** A plain copy of `geometry` moved by `matrix`, its faces turned back outward if `matrix` mirrors. */
function bake(geometry: BufferGeometry, matrix: Matrix4): BufferGeometry {
  const baked = geometry.clone();
  deinterleaveGeometry(baked);
  baked.applyMatrix4(matrix);
  if (matrix.determinant() < 0) flipWinding(baked);
  return baked;
}

/** Reverses every triangle's winding by swapping its second and third vertex. */
function flipWinding(geometry: BufferGeometry): void {
  const index = geometry.index;
  if (index) {
    swapSecondAndThird(index.array, 1, index.count);
    index.needsUpdate = true;
    return;
  }
  for (const attribute of Object.values(geometry.attributes)) {
    swapSecondAndThird(attribute.array, attribute.itemSize, attribute.count);
    attribute.needsUpdate = true;
  }
}

function swapSecondAndThird(array: { [i: number]: number }, itemSize: number, count: number): void {
  for (let v = 0; v + 2 < count; v += 3) {
    for (let k = 0; k < itemSize; k++) {
      const a = (v + 1) * itemSize + k;
      const b = (v + 2) * itemSize + k;
      const swap = array[a]!;
      array[a] = array[b]!;
      array[b] = swap;
    }
  }
}

/** Geometries that mergeGeometries accepts together: all indexed or none, with the same attributes. */
function mergeable(geometries: BufferGeometry[]): BufferGeometry[] {
  const allIndexed = geometries.every((g) => g.index !== null);
  const same = allIndexed ? geometries : geometries.map((g) => (g.index ? g.toNonIndexed() : g));
  const first = same[0];
  if (!first) return same;
  const shared = Object.keys(first.attributes).filter((name) => same.every((g) => g.hasAttribute(name)));
  for (const geometry of same) {
    for (const name of Object.keys(geometry.attributes)) if (!shared.includes(name)) geometry.deleteAttribute(name);
    geometry.morphAttributes = {};
  }
  return same;
}
