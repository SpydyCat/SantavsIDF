import { CapsuleGeometry, Group, Mesh } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import type { ModelKey } from '../../assets/manifest';
import { angleOf, lerp, lerpVec } from '../../core/math';
import type { Team } from '../../entities/hits';
import type { Projectile } from '../../entities/Projectile';
import { noOutline, toonMaterial } from '../toon';
import type { EntityView } from './ViewPool';

const PRESENT_MODELS: readonly ModelKey[] = ['presentA', 'presentB', 'presentRoundA', 'presentRoundB'];

const bulletGeometry = new CapsuleGeometry(0.07, 0.35, 4, 8);
const bulletMaterial = toonMaterial(0xffa94d, { emissive: 0xff7b00, emissiveIntensity: 0.9 });
/** Santa's tracers: thinner, longer and pale gold, so they never read as enemy fire. */
const tracerGeometry = new CapsuleGeometry(0.035, 0.6, 3, 6);
const tracerMaterial = toonMaterial(0xfff3b0, { emissive: 0xffe066, emissiveIntensity: 1.2 });

class PresentView implements EntityView {
  readonly root = new Group();
  private readonly spinner: Group = new Group();

  constructor(id: number, assets: AssetLibrary) {
    const model = assets.instance(PRESENT_MODELS[id % PRESENT_MODELS.length]!);
    // Spin around the present's middle, not its base.
    model.position.y = -assets.size('presentA').y / 2;
    this.spinner.add(model);
    this.root.add(this.spinner);
  }

  update(p: Projectile, alpha: number, time: number): void {
    const pos = lerpVec(p.prevPos, p.pos, alpha);
    this.root.position.set(pos.x, lerp(p.prevHeight, p.height, alpha), pos.z);
    this.spinner.rotation.set(time * 9 + p.id, time * 7, 0);
  }
}

class BulletView implements EntityView {
  readonly root = new Group();

  constructor(team: Team) {
    const mesh = team === 'santa' ? new Mesh(tracerGeometry, tracerMaterial) : new Mesh(bulletGeometry, bulletMaterial);
    if (team === 'santa') noOutline(mesh);
    mesh.rotation.x = Math.PI / 2; // capsule lies along +Z
    this.root.add(mesh);
    this.root.rotation.order = 'YXZ';
  }

  update(p: Projectile, alpha: number): void {
    const pos = lerpVec(p.prevPos, p.pos, alpha);
    this.root.position.set(pos.x, lerp(p.prevHeight, p.height, alpha), pos.z);
    this.root.rotation.y = angleOf(p.vel);
    // Tilted along its climb or dip: a negative turn about X lifts +Z.
    this.root.rotation.x = -Math.atan(p.slope);
  }
}

export type ProjectileView = PresentView | BulletView;

export function projectileViewFactory(assets: AssetLibrary): (p: Projectile) => ProjectileView {
  return (p) => (p.kind === 'present' ? new PresentView(p.id, assets) : new BulletView(p.team));
}
