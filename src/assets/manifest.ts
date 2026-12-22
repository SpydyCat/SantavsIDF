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
  /** Radians about X applied before `yaw`, for models authored lying down. */
  pitch?: number;
  /** Static model built from many meshes: merged into one mesh per material at load, to save draw calls. */
  merge?: boolean;
}

export const MODELS = {
  // Santa: Quaternius' "King", CC0 (Poly Pizza), dressed as Santa at runtime (src/render/views/santaCostume.ts).
  santa: { path: 'Models/quaternius/king.glb', fit: 'height', size: 1.95 },
  // Santa's rifle: Quaternius' "Assault Rifle" (an M4-style carbine), CC0 (Poly Pizza). Authored with the barrel along +X.
  rifle: { path: 'Models/quaternius/assault-rifle.glb', fit: 'max', size: 0.85, yaw: -Math.PI / 2 },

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
  barrierSingle: { path: 'Models/quaternius/barrier-single.glb', fit: 'height', size: 1.0, merge: true },
  containerGreen: { path: 'Models/quaternius/container-green.glb', fit: 'height', size: 2.6 },
  techSoldier: { path: 'Models/quaternius/character-soldier.glb', fit: 'height', size: 1.8 },
  shieldOperator: { path: 'Models/quaternius/swat.glb', fit: 'height', size: 1.9 },
  empCanister: { path: 'Models/quaternius/battery.glb', fit: 'height', size: 1.1 },
  jammer: { path: 'Models/quaternius/roof-antenna.glb', fit: 'height', size: 2.6 },
  radarMast: { path: 'Models/quaternius/roof-radar.glb', fit: 'height', size: 5 },
  memoryBell: { path: 'Models/quaternius/bell.glb', fit: 'height', size: 0.55 },
  guardTower: { path: 'Models/quaternius/guard-tower.glb', fit: 'height', size: 5 },
  sandbags: { path: 'Models/quaternius/sack-trench-small.glb', fit: 'height', size: 1.0 },
  serverBank: { path: 'Models/quaternius/computer-large.glb', fit: 'height', size: 1.9, merge: true },
  barrierLarge: { path: 'Models/quaternius/barrier-large.glb', fit: 'height', size: 1.2, merge: true },
  containerSmall: { path: 'Models/quaternius/container-small.glb', fit: 'height', size: 2.4 },
  domeCore: { path: 'Models/quaternius/geodesic-dome.glb', fit: 'max', size: 3.4 },

  // Kenney, CC0 (Poly Pizza).
  relay: { path: 'Models/kenney-polypizza/wireless-machine.glb', fit: 'height', size: 1.3 },
  satelliteDish: { path: 'Models/kenney-polypizza/satellite-dish.glb', fit: 'height', size: 2.4, merge: true },

  // "Police Shield" by CreativeTrio, CC0 (Poly Pizza). Its lettering is replaced with a flat tint at runtime.
  riotShield: { path: 'Models/creativetrio/riot-shield.glb', fit: 'height', size: 1.3, pitch: Math.PI / 2 },

  // "Drone" by NateGazzard, CC-BY 3.0 (Poly Pizza).
  drone: { path: 'Models/nategazzard/drone.glb', fit: 'max', size: 1.5 },

  // "Missile Turret" by Zsky, CC-BY 3.0 (Poly Pizza).
  launcherBattery: { path: 'Models/zsky/missile-turret.glb', fit: 'max', size: 3.2 },

  // "M939 Truck" by J-Toastie, CC-BY 3.0 (Poly Pizza). Authored facing -X.
  radarTruck: { path: 'Models/j-toastie/m939-truck.glb', fit: 'max', size: 5, yaw: Math.PI / 2, merge: true },
} as const satisfies Record<string, ModelSpec>;

export type ModelKey = keyof typeof MODELS;

export const ALL_MODEL_KEYS = Object.keys(MODELS) as ModelKey[];
