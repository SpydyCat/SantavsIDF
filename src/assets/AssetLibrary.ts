import {
  type AnimationClip,
  Box3,
  Color,
  Group,
  type Material,
  Mesh,
  type MeshStandardMaterial,
  MeshToonMaterial,
  type Object3D,
  SkinnedMesh,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeByMaterial } from '../render/mergeMeshes';
import { toonGradient } from '../render/toon';
import { MODELS, type ModelKey, type ModelSpec } from './manifest';

interface LoadedModel {
  /** Normalized model: faces +Z, centered on X/Z, standing on y = 0, scaled to its spec. */
  template: Group;
  clips: AnimationClip[];
  skinned: boolean;
  /** World size of the normalized model. */
  size: Vector3;
}

/** Resolves a path under Assets/ against the site's base URL (works from any host folder). */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

/** Loads glTF models once, converts them to the toon look, and hands out ready-to-place copies. */
export class AssetLibrary {
  private readonly models = new Map<ModelKey, LoadedModel>();

  async load(keys: readonly ModelKey[], onProgress?: (fraction: number) => void): Promise<void> {
    const loader = new GLTFLoader();
    let done = 0;
    await Promise.all(
      keys.map(async (key) => {
        const spec: ModelSpec = MODELS[key];
        const gltf = await loader.loadAsync(assetUrl(spec.path)).catch((err: unknown) => {
          throw new Error(`Failed to load model "${key}" from ${spec.path}: ${String(err)}`);
        });
        this.models.set(key, normalize(gltf.scene, gltf.animations, spec));
        done++;
        onProgress?.(done / keys.length);
      }),
    );
  }

  /** A new copy of a model. `uniqueMaterials` gives the copy its own materials (for hit flashes). */
  instance(key: ModelKey, options: { uniqueMaterials?: boolean } = {}): Object3D {
    const model = this.get(key);
    const copy = model.skinned ? cloneSkinned(model.template) : model.template.clone(true);
    if (options.uniqueMaterials) {
      copy.traverse((o) => {
        if (o instanceof Mesh) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      });
    }
    return copy;
  }

  clips(key: ModelKey): AnimationClip[] {
    return this.get(key).clips;
  }

  size(key: ModelKey): Vector3 {
    return this.get(key).size.clone();
  }

  private get(key: ModelKey): LoadedModel {
    const model = this.models.get(key);
    if (!model) throw new Error(`Model "${key}" was not loaded`);
    return model;
  }
}

function normalize(scene: Group, clips: AnimationClip[], spec: ModelSpec): LoadedModel {
  toonify(scene);
  // Euler order YXZ applies the pitch first, then the yaw.
  scene.rotation.set(spec.pitch ?? 0, spec.yaw ?? 0, 0, 'YXZ');
  scene.updateMatrixWorld(true);

  const box = new Box3().setFromObject(scene);
  const size = box.getSize(new Vector3());
  const measured = spec.fit === 'height' ? size.y : Math.max(size.x, size.y, size.z);
  if (!(measured > 0)) throw new Error(`Model ${spec.path} has no measurable size`);
  scene.scale.multiplyScalar(spec.size / measured);
  scene.updateMatrixWorld(true);

  box.setFromObject(scene);
  const center = box.getCenter(new Vector3());
  scene.position.x -= center.x;
  scene.position.z -= center.z;
  scene.position.y -= box.min.y;
  scene.updateMatrixWorld(true);

  const template = new Group();
  let skinned = false;
  scene.traverse((o) => {
    if (o instanceof SkinnedMesh) skinned = true;
  });
  if (spec.merge && (skinned || clips.length > 0)) throw new Error(`Model ${spec.path} is animated and cannot be merged`);
  template.add(scene);
  return { template: spec.merge ? mergeByMaterial(template) : template, clips, skinned, size: box.getSize(new Vector3()) };
}

/** Swaps every material for a toon material with the same color, texture and transparency. */
function toonify(root: Object3D): void {
  const converted = new Map<Material, MeshToonMaterial>();
  const convert = (m: Material): MeshToonMaterial => {
    let toon = converted.get(m);
    if (!toon) {
      toon = toToon(m as MeshStandardMaterial);
      converted.set(m, toon);
    }
    return toon;
  };
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
  });
  for (const original of converted.keys()) original.dispose();
}

function toToon(src: MeshStandardMaterial): MeshToonMaterial {
  const toon = new MeshToonMaterial({
    name: src.name,
    color: src.color ? src.color.clone() : new Color(0xffffff),
    map: src.map ?? null,
    vertexColors: src.vertexColors,
    transparent: src.transparent,
    opacity: src.opacity,
    alphaTest: src.alphaTest,
    side: src.side,
    emissive: src.emissive ? src.emissive.clone() : new Color(0x000000),
    emissiveMap: src.emissiveMap ?? null,
    emissiveIntensity: src.emissiveIntensity ?? 1,
    gradientMap: toonGradient(),
  });
  return toon;
}
