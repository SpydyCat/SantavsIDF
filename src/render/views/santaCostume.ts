import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  Group,
  Mesh,
  type MeshToonMaterial,
  type Object3D,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { toonMaterial } from '../toon';

const COAT_RED = 0xc8161e;
const DARK_RED = 0xa01218;
const FUR_WHITE = 0xf4f1ea;
const BEARD_WHITE = 0xf2f2ee;
const BOOT_BLACK = 0x221d1d;
const BUCKLE_GOLD = 0xe0b23a;

/**
 * New colours for Quaternius' "King", by mesh part and then material name.
 * The King's tunic and armour become the red coat, his trim the white fur, his trousers red and his boots black.
 */
const RECOLOR: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  King_Feet: { Metal: BOOT_BLACK },
  King_Legs: { Metal: BOOT_BLACK, DarkBrown: DARK_RED, Metal_Dark: BOOT_BLACK },
  King_Body: { Metal: COAT_RED, Metal_Dark: DARK_RED, Blue: COAT_RED, Beige: FUR_WHITE },
  King_Head: { Hair_White: BEARD_WHITE },
};

/** The King's crown; Santa wears his hat instead. */
const CROWN_MATERIAL = 'Gold';

/** Turns an instance of the King model into Santa: recolours it, hides the crown, adds the hat, beard and belly. */
export function dressAsSanta(model: Object3D): void {
  model.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const material = o.material as MeshToonMaterial;
    if (material.name === CROWN_MATERIAL) o.visible = false;
    const color = recolorFor(o, material.name);
    if (color !== undefined) material.color.setHex(color);
  });
  model.updateMatrixWorld(true);
  const head = requireBone(model, 'Head');
  attachAt(model, head, santaHat(), pointOn(model, requireBone(model, 'Head_end'), -0.02));
  attachAt(model, head, beard(), pointOn(model, head, 0.03));
  attachAt(model, requireBone(model, 'Abdomen'), belly(), pointOn(model, requireBone(model, 'Abdomen'), 0.04));
}

/** A bone by its loaded name (three.js strips '.' from glTF names, so 'Wrist.R' is 'WristR'). Throws if missing. */
export function requireBone(model: Object3D, name: string): Object3D {
  const bone = model.getObjectByName(name);
  if (!bone) throw new Error(`Santa model has no bone "${name}"`);
  return bone;
}

function recolorFor(mesh: Object3D, materialName: string): number | undefined {
  // Multi-material parts load as a Group (King_Body) of meshes (King_Body_1, ...).
  const part = mesh.parent?.name.startsWith('King_') ? mesh.parent.name : mesh.name;
  return RECOLOR[part]?.[materialName];
}

/** A bone's position in model space, raised by `rise`. */
function pointOn(model: Object3D, bone: Object3D, rise: number): Vector3 {
  const p = model.worldToLocal(bone.getWorldPosition(new Vector3()));
  p.y += rise;
  return p;
}

/** Places `piece` at `at` (model space, upright) and parents it to `bone`, so it follows the animation. */
function attachAt(model: Object3D, bone: Object3D, piece: Object3D, at: Vector3): void {
  piece.position.copy(at);
  model.add(piece);
  model.updateMatrixWorld(true);
  bone.attach(piece);
}

/** A costume piece with faceted normals, to match the King's low-poly look. */
function part(geometry: BufferGeometry, color: number): Mesh {
  const faceted = geometry.toNonIndexed();
  faceted.computeVertexNormals();
  geometry.dispose();
  return new Mesh(faceted, toonMaterial(color));
}

/** Red stocking cap with a fur brim, flopping back to a white pompom. */
function santaHat(): Group {
  const hat = new Group();
  const brim = part(new TorusGeometry(0.12, 0.04, 6, 14), FUR_WHITE);
  brim.rotation.x = Math.PI / 2;
  const cone = part(new ConeGeometry(0.12, 0.3, 10), COAT_RED);
  cone.position.set(0, 0.12, -0.05);
  cone.rotation.x = -0.6;
  const pompom = part(new SphereGeometry(0.05, 8, 6), FUR_WHITE);
  pompom.position.set(0, 0.24, -0.14);
  hat.add(brim, cone, pompom);
  return hat;
}

/** Full white beard and moustache, below the eyes. Positioned from the Head bone (the base of the skull). */
function beard(): Group {
  const group = new Group();
  const full = part(new SphereGeometry(0.12, 8, 6), BEARD_WHITE);
  full.scale.set(1, 1.1, 0.6);
  full.position.set(0, -0.07, 0.11);
  const moustache = part(new SphereGeometry(0.05, 8, 4), BEARD_WHITE);
  moustache.scale.set(1.8, 0.6, 0.7);
  moustache.position.set(0, 0.04, 0.16);
  group.add(full, moustache);
  return group;
}

/** Round belly under the coat, with the black belt and gold buckle across it. */
function belly(): Group {
  const group = new Group();
  const round = part(new SphereGeometry(0.2, 12, 8), COAT_RED);
  round.scale.set(1.15, 1, 1);
  round.position.set(0, 0.02, 0.07);
  const belt = part(new TorusGeometry(0.205, 0.035, 6, 18), BOOT_BLACK);
  belt.scale.set(1.15, 1, 1);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, -0.02, 0.06);
  const buckle = part(new BoxGeometry(0.12, 0.09, 0.03), BUCKLE_GOLD);
  buckle.position.set(0, -0.02, 0.29);
  group.add(round, belt, buckle);
  return group;
}
