import { BoxGeometry, CylinderGeometry, Group, type Material, Mesh, type MeshToonMaterial, Vector3 } from 'three';
import { CALIBER_PARTS, type GunBuild, MAGAZINE_POSITIONS, STOCKS, formatBuild } from '../../content/gunParts';
import type { Caliber } from '../../entities/ballistics';
import { magazineRounds } from '../../game/gunStats';
import { mergeByMaterial } from '../mergeMeshes';
import { noOutline, toonMaterial } from '../toon';

/**
 * Santa's gun, drawn in code from its parts so every combination fits
 * together. Built in inches with the bore along +Z at y = 0 and the pistol
 * grip at z = 0, then scaled to world units with Santa's hand at the origin.
 */

/** World units per inch: the starting carbine (40.5 inches) is about as long as the model it replaced. */
export const GUN_INCH = 0.021;
/** How far the bore sits above Santa's hand, in world units (fitted to his aiming pose). */
const BORE_ABOVE_HAND = 0.11;
/** Inches of the pistol grip, and how far it leans back (radians). */
const GRIP_LENGTH = 4;
const GRIP_LEAN = 0.26;
/** Barrels shorter than this (inches) have no handguard; foregrips hang from the receiver instead. */
const HANDGUARD_MIN_BARREL = 4;

interface CaliberLook {
  /** Receiver width and height. */
  width: number;
  height: number;
  barrelRadius: number;
  /** Magazine height per round, and a round's length (the magazine's depth). */
  roundStack: number;
  roundLength: number;
}

const CALIBER_LOOKS: Readonly<Record<Caliber, CaliberLook>> = {
  '9mm': { width: 1.6, height: 2.4, barrelRadius: 0.3, roundStack: 0.2, roundLength: 1.2 },
  '5.56': { width: 1.8, height: 2.8, barrelRadius: 0.3, roundStack: 0.23, roundLength: 2.3 },
  '7.62': { width: 2, height: 3, barrelRadius: 0.35, roundStack: 0.4, roundLength: 2.9 },
  '.50': { width: 3, height: 4.5, barrelRadius: 0.6, roundStack: 0.85, roundLength: 5.5 },
};

/** Scope tube length and radius, in inches. */
const SCOPES = { x2: { tube: 5, radius: 0.6 }, x4: { tube: 9, radius: 0.75 }, x8: { tube: 13, radius: 0.9 } } as const;

interface GunMaterials {
  metal: MeshToonMaterial;
  polymer: MeshToonMaterial;
  /** The magazine stands out, so its position reads at a glance. */
  magazine: MeshToonMaterial;
  glass: MeshToonMaterial;
}

/** Shared by every gun and never disposed, so no shader is compiled mid-play. */
let materials: GunMaterials | null = null;

function gunMaterials(): GunMaterials {
  materials ??= {
    metal: toonMaterial(0x4a4e55),
    polymer: toonMaterial(0x2c2e33),
    magazine: toonMaterial(0x3f5f3a),
    glass: toonMaterial(0x7fd1ff, { emissive: 0x2a8fd0, emissiveIntensity: 0.6 }),
  };
  return materials;
}

/** Where the receiver sits along the bore and how far it reaches above and below it (inches). */
interface Frame {
  rear: number;
  front: number;
  top: number;
  bottom: number;
}

export interface GunModel {
  /** The gun, its origin at Santa's grip, barrel along +Z. */
  root: Group;
  /** The end of the barrel or muzzle device, in the root's space. */
  muzzle: Vector3;
}

const templates = new Map<string, GunModel>();

/** The model of a build. Each build is put together once; every call returns a copy that shares its geometry. */
export function gunModel(build: GunBuild): GunModel {
  const key = formatBuild(build);
  let template = templates.get(key);
  if (!template) {
    template = assemble(build);
    templates.set(key, template);
  }
  return { root: template.root.clone(), muzzle: template.muzzle.clone() };
}

function assemble(build: GunBuild): GunModel {
  const look = CALIBER_LOOKS[build.caliber];
  const length = CALIBER_PARTS[build.caliber].receiverLength;
  const shift = MAGAZINE_POSITIONS[build.magazinePosition].shorter;
  const frame: Frame = {
    rear: -0.35 * length - shift,
    front: 0.65 * length - shift,
    top: 0.25 * look.height,
    bottom: -0.75 * look.height,
  };
  const m = gunMaterials();
  const parts = new Group();
  parts.add(box(m.metal, look.width, look.height, length, 0, -0.25 * look.height, frame.rear + length / 2));
  parts.add(alongBore(m.metal, look.barrelRadius, build.barrel, 0, 0, frame.front));
  if (build.barrel >= HANDGUARD_MIN_BARREL) {
    const guard = Math.min(build.barrel * 0.6, 12);
    parts.add(box(m.polymer, look.width * 0.85, look.height * 0.6, guard, 0, -0.1 * look.height, frame.front + guard / 2));
  }
  parts.add(hanging(m.polymer, look.width * 0.6, GRIP_LENGTH, 1.5, 0, frame.bottom, -0.2, GRIP_LEAN));
  addMagazine(parts, build, look, frame, m);
  addStock(parts, build, look, frame, m);
  addOptic(parts, build, look, frame, m);
  const end = addMuzzle(parts, build, look, frame.front + build.barrel, m);
  addForegrip(parts, build, look, frame, m);

  // Santa's hand goes to the origin.
  const hand = new Vector3(0, -BORE_ABOVE_HAND / GUN_INCH, 0);
  parts.scale.setScalar(GUN_INCH);
  parts.position.copy(hand).multiplyScalar(-GUN_INCH);
  const holder = new Group();
  holder.add(parts);
  const root = mergeByMaterial(holder);
  root.name = `gun ${formatBuild(build)}`;
  return { root, muzzle: new Vector3(0, 0, end).sub(hand).multiplyScalar(GUN_INCH) };
}

function addMagazine(parts: Group, build: GunBuild, look: CaliberLook, frame: Frame, m: GunMaterials): void {
  const rounds = magazineRounds(build);
  const height = Math.min(Math.max(rounds * look.roundStack, 1.5), 24);
  const depth = look.roundLength * 1.05;
  const width = look.width * 0.75;
  const drumRadius = 1.2 + rounds * look.roundStack * 0.1;
  const length = CALIBER_PARTS[build.caliber].receiverLength;
  const drum = build.magazineSize === 'drum';
  switch (build.magazinePosition) {
    case 'front':
    case 'bullpup': {
      const z = build.magazinePosition === 'front' ? 0.25 * length : frame.rear + 0.3 * length;
      parts.add(drum ? disc(m.magazine, drumRadius, width * 1.4, 0, frame.bottom - drumRadius, z) : hanging(m.magazine, width, height, depth, 0, frame.bottom, z, -0.12));
      return;
    }
    case 'grip': {
      // Inside the pistol grip: only what is longer than the grip shows below it.
      const below = frame.bottom - GRIP_LENGTH;
      if (drum) parts.add(disc(m.magazine, drumRadius, width * 1.4, 0, below - drumRadius, -0.2 - GRIP_LENGTH * Math.sin(GRIP_LEAN)));
      else parts.add(hanging(m.magazine, width * 0.7, height + 0.6, Math.min(depth, 1.35), 0, frame.bottom, -0.2, GRIP_LEAN));
      return;
    }
    case 'top': {
      const z = 0.3 * length;
      parts.add(drum ? disc(m.magazine, drumRadius, width * 1.4, 0, frame.top + drumRadius, z) : standing(m.magazine, width, height, depth, 0, frame.top, z));
      return;
    }
  }
}

function addStock(parts: Group, build: GunBuild, look: CaliberLook, frame: Frame, m: GunMaterials): void {
  const stock = STOCKS[build.stock];
  const height = Math.max(4.5, look.height * 1.1);
  if (build.magazinePosition === 'bullpup') {
    // The action fills the stock; only the butt behind it shows.
    const butt = Math.max(0.6, stock.length - MAGAZINE_POSITIONS.bullpup.shorter);
    parts.add(box(m.polymer, look.width * 0.95, height, butt, 0, frame.bottom + height / 2, frame.rear - butt / 2));
    return;
  }
  const len = stock.length;
  switch (build.stock) {
    case 'none':
      parts.add(box(m.metal, look.width, look.height * 0.8, 0.5, 0, -0.25 * look.height, frame.rear - 0.25));
      return;
    case 'folding':
      parts.add(box(m.metal, 0.4, 0.4, len, 0, -0.4, frame.rear - len / 2));
      parts.add(box(m.metal, 0.4, 0.4, len, 0, -height + 0.6, frame.rear - len / 2));
      parts.add(box(m.polymer, look.width * 0.7, height, 0.6, 0, -height / 2 + 0.2, frame.rear - len));
      return;
    case 'fixed':
      parts.add(box(m.polymer, look.width * 0.9, height, len, 0, -height / 2 + 0.6, frame.rear - len / 2));
      return;
    case 'heavy':
      parts.add(box(m.polymer, look.width * 1.05, height + 1, len, 0, -height / 2 + 0.3, frame.rear - len / 2));
      parts.add(box(m.polymer, look.width * 0.8, 1.2, len * 0.6, 0, 1.4, frame.rear - len * 0.45));
      return;
  }
}

function addOptic(parts: Group, build: GunBuild, look: CaliberLook, frame: Frame, m: GunMaterials): void {
  // A top magazine stands where the sights go, so they move to the left side.
  const aside = build.magazinePosition === 'top';
  const length = CALIBER_PARTS[build.caliber].receiverLength;
  const center = frame.rear + length * 0.45;
  if (build.optic === 'iron') {
    const x = aside ? -(look.width / 2 + 0.3) : 0;
    const y = aside ? frame.top - 0.2 : frame.top + 0.45;
    const frontZ = frame.front + Math.min(build.barrel * 0.6, 12);
    parts.add(box(m.metal, 0.6, 0.9, 0.6, x, y, frame.rear + 1.2));
    parts.add(box(m.metal, 0.25, 1.1, 0.3, x, y + 0.1, frontZ));
    return;
  }
  if (build.optic === 'redDot') {
    const x = aside ? -(look.width / 2 + 0.75) : 0;
    const y = aside ? frame.top - 0.3 : frame.top + 0.75;
    parts.add(box(m.metal, 1.3, 1.3, 2.2, x, y, center));
    parts.add(box(m.glass, 0.9, 0.9, 0.12, x, y, center + 1.12));
    return;
  }
  const scope = SCOPES[build.optic];
  const x = aside ? -(look.width / 2 + scope.radius * 1.45 + 0.4) : 0;
  const y = aside ? frame.top - 0.2 : frame.top + 0.9 + scope.radius * 1.45;
  const start = center - scope.tube / 2;
  parts.add(alongBore(m.metal, scope.radius, scope.tube, x, y, start));
  parts.add(alongBore(m.metal, scope.radius * 1.45, Math.min(2, scope.tube * 0.25), x, y, start + scope.tube - Math.min(2, scope.tube * 0.25)));
  parts.add(alongBore(m.metal, scope.radius * 1.25, 1.5, x, y, start));
  parts.add(alongBore(m.glass, scope.radius * 1.3, 0.1, x, y, start + scope.tube));
  for (const z of [center - scope.tube * 0.25, center + scope.tube * 0.25]) {
    if (aside) parts.add(box(m.metal, -x - look.width / 2, 0.5, 0.7, x / 2 - look.width / 4, y, z));
    else parts.add(box(m.metal, 0.6, y - frame.top, 0.7, 0, (y + frame.top) / 2, z));
  }
}

/** Adds the muzzle device at `barrelEnd`; returns where the gun ends. */
function addMuzzle(parts: Group, build: GunBuild, look: CaliberLook, barrelEnd: number, m: GunMaterials): number {
  const r = look.barrelRadius;
  switch (build.muzzle) {
    case 'bare':
      return barrelEnd;
    case 'flashHider':
      parts.add(alongBore(m.metal, r * 1.6, 2, 0, 0, barrelEnd));
      return barrelEnd + 2;
    case 'compensator':
      parts.add(box(m.metal, r * 2.6, r * 2.6, 2.5, 0, 0, barrelEnd + 1.25));
      return barrelEnd + 2.5;
    case 'brake':
      parts.add(alongBore(m.metal, r * 2, 3, 0, 0, barrelEnd));
      parts.add(box(m.metal, r * 3.6, r * 1.2, 1.2, 0, 0, barrelEnd + 1.5));
      return barrelEnd + 3;
    case 'suppressor':
      parts.add(alongBore(m.polymer, Math.max(0.75, r * 2.2), 7, 0, 0, barrelEnd));
      return barrelEnd + 7;
  }
}

function addForegrip(parts: Group, build: GunBuild, look: CaliberLook, frame: Frame, m: GunMaterials): void {
  if (build.foregrip === 'none') return;
  const guarded = build.barrel >= HANDGUARD_MIN_BARREL;
  const y = guarded ? -0.4 * look.height : frame.bottom;
  const z = guarded ? frame.front + Math.min(build.barrel * 0.45, 6) : frame.front - 1.5;
  if (build.foregrip === 'vertical') {
    parts.add(hanging(m.polymer, 0.9, 3.6, 1.1, 0, y, z, 0));
    return;
  }
  if (build.foregrip === 'angled') {
    parts.add(hanging(m.polymer, 0.9, 2.4, 2.2, 0, y, z, -0.7));
    return;
  }
  // Bipod: a clamp out along the barrel and two legs, splayed.
  const clampZ = guarded ? frame.front + Math.min(build.barrel * 0.8, 14) : frame.front;
  const clampY = guarded ? -look.barrelRadius - 0.3 : frame.bottom;
  parts.add(box(m.metal, 1.2, 0.6, 1.2, 0, clampY, clampZ));
  for (const side of [-1, 1]) {
    const leg = hanging(m.metal, 0.35, 7, 0.35, side * 0.4, clampY - 0.3, clampZ, -0.35);
    leg.rotation.z = side * 0.35;
    parts.add(leg);
  }
}

function solid(geometry: BoxGeometry | CylinderGeometry, material: Material): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  if (material === materials?.glass) noOutline(mesh);
  return mesh;
}

function box(material: Material, width: number, height: number, depth: number, x: number, y: number, z: number): Mesh {
  const mesh = solid(new BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** A box hanging down from (x, y, z), leaning back by `lean` radians (negative leans forward). */
function hanging(material: Material, width: number, length: number, depth: number, x: number, y: number, z: number, lean: number): Mesh {
  const geometry = new BoxGeometry(width, length, depth);
  geometry.translate(0, -length / 2, 0);
  const mesh = solid(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.x = lean;
  return mesh;
}

/** A box standing up from (x, y, z). */
function standing(material: Material, width: number, length: number, depth: number, x: number, y: number, z: number): Mesh {
  const geometry = new BoxGeometry(width, length, depth);
  geometry.translate(0, length / 2, 0);
  const mesh = solid(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** A cylinder along the bore from `zStart`, `length` long. */
function alongBore(material: Material, radius: number, length: number, x: number, y: number, zStart: number): Mesh {
  const geometry = new CylinderGeometry(radius, radius, length, 10);
  geometry.rotateX(Math.PI / 2);
  const mesh = solid(geometry, material);
  mesh.position.set(x, y, zStart + length / 2);
  return mesh;
}

/** A drum: a disc across the gun, its faces left and right. */
function disc(material: Material, radius: number, thickness: number, x: number, y: number, z: number): Mesh {
  const geometry = new CylinderGeometry(radius, radius, thickness, 16);
  geometry.rotateZ(Math.PI / 2);
  const mesh = solid(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
}
