/**
 * Every 3D model the game loads. Paths are relative to Assets/ (served as the
 * site root). Each model is normalized at load time: uniformly scaled so the
 * `fit` dimension matches, rotated by `yaw` so it faces +Z, centered on X/Z
 * and stood on y = 0. Licenses and credits: Credits.txt and the License.txt
 * files next to the Kenney models.
 */
export interface ModelSpec {
  path: string;
  /** Which measured dimension to scale to `size` world units. */
  fit: 'height' | 'max';
  size: number;
  /** Radians about Y applied before measuring, so the model faces +Z. */
  yaw?: number;
}

export const MODELS = {
  // Santa: "Santa Claus" by J-Toastie, CC-BY 3.0 (Poly Pizza).
  santa: { path: 'Models/santa/santa-claus.glb', fit: 'height', size: 1.95 },

  // Kenney Holiday Kit, CC0.
  presentA: { path: 'Models/kenney-holiday/present-a-cube.glb', fit: 'max', size: 0.46 },
  presentB: { path: 'Models/kenney-holiday/present-b-cube.glb', fit: 'max', size: 0.46 },
  presentRoundA: { path: 'Models/kenney-holiday/present-a-round.glb', fit: 'max', size: 0.46 },
  presentRoundB: { path: 'Models/kenney-holiday/present-b-round.glb', fit: 'max', size: 0.46 },
  candyCane: { path: 'Models/kenney-holiday/candy-cane-red.glb', fit: 'height', size: 0.55 },

  // Kenney Food Kit, CC0.
  cookie: { path: 'Models/kenney-food/cookie.glb', fit: 'max', size: 0.3 },
  cookieChocolate: { path: 'Models/kenney-food/cookie-chocolate.glb', fit: 'max', size: 0.3 },
  milkGlass: { path: 'Models/kenney-food/glass.glb', fit: 'height', size: 0.34 },

  // Quaternius, CC0 (Poly Pizza).
  crateA: { path: 'Models/quaternius/crate-a.glb', fit: 'height', size: 1.4 },
  crateB: { path: 'Models/quaternius/crate-b.glb', fit: 'height', size: 1.4 },
  crateC: { path: 'Models/quaternius/crate-c.glb', fit: 'height', size: 1.4 },
  metalFence: { path: 'Models/quaternius/metal-fence.glb', fit: 'height', size: 2.2 },
  barrierSingle: { path: 'Models/quaternius/barrier-single.glb', fit: 'height', size: 1.0 },
  containerGreen: { path: 'Models/quaternius/container-green.glb', fit: 'height', size: 2.6 },
} as const satisfies Record<string, ModelSpec>;

export type ModelKey = keyof typeof MODELS;

export const ALL_MODEL_KEYS = Object.keys(MODELS) as ModelKey[];
