import {
  type ColorRepresentation,
  DataTexture,
  type Mesh,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  type Texture,
} from 'three';

/** Brightness of each flat shading band, darkest first (0–255). */
const TOON_BANDS = [96, 176, 255];

let sharedGradient: DataTexture | null = null;

/** The shared gradient map that gives every toon material the same hard shading bands. */
export function toonGradient(): DataTexture {
  if (sharedGradient) return sharedGradient;
  const data = new Uint8Array(TOON_BANDS);
  const texture = new DataTexture(data, data.length, 1, RedFormat);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  sharedGradient = texture;
  return texture;
}

export interface ToonOptions {
  map?: Texture | null;
  emissive?: ColorRepresentation;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
}

export function toonMaterial(color: ColorRepresentation, options: ToonOptions = {}): MeshToonMaterial {
  return new MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
    map: options.map ?? null,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 1,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
  });
}

/**
 * Leaves `mesh` out of the outline pass (glows, lights, effects). OutlineEffect
 * reads this from the material, so the material must not be shared with outlined meshes.
 */
export function noOutline<T extends Mesh>(mesh: T): T {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const material of materials) material.userData.outlineParameters = { visible: false };
  return mesh;
}
