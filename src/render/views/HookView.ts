import { CanvasTexture, CylinderGeometry, Group, Mesh, type Object3D, RepeatWrapping } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import { angleOf, distance, sub } from '../../core/math';
import type { CandyCaneHook } from '../../entities/CandyCaneHook';
import type { Santa } from '../../entities/Santa';
import { SHOT_HEIGHT } from '../../game/aim';
import { toonMaterial } from '../toon';

/** World units per red-and-white stripe repeat along the cane. */
const STRIPE_LENGTH = 0.5;

function stripeTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  ctx.fillStyle = '#f7f3ee';
  ctx.fillRect(0, 0, 8, 32);
  ctx.fillStyle = '#d62828';
  ctx.fillRect(0, 0, 8, 16);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

/** The candy-cane hook: a striped line from Santa's hand to a candy cane at the tip. */
export class HookView {
  readonly root = new Group();
  private readonly shaft: Mesh;
  private readonly tip = new Group();
  private readonly texture = stripeTexture();

  constructor(assets: AssetLibrary) {
    const material = toonMaterial(0xffffff, { map: this.texture });
    // Unit-length shaft along +Z so it can be scaled to any length.
    const shaftGeometry = new CylinderGeometry(0.06, 0.06, 1, 8, 1, true);
    shaftGeometry.rotateX(Math.PI / 2);
    shaftGeometry.translate(0, 0, 0.5);
    this.shaft = new Mesh(shaftGeometry, material);
    // The cane lies along the line of flight (its +Y turned to +Z) with the crook end on the hook point.
    const caneScale = 1.3;
    const cane: Object3D = assets.instance('candyCane');
    cane.scale.setScalar(caneScale);
    cane.rotation.x = Math.PI / 2;
    cane.position.z = -assets.size('candyCane').y * caneScale;
    this.tip.add(cane);
    this.root.add(this.shaft, this.tip);
    this.root.visible = false;
  }

  update(hook: CandyCaneHook, santa: Santa): void {
    this.root.visible = hook.state !== 'ready';
    if (!this.root.visible) return;
    const length = Math.max(0.01, distance(santa.pos, hook.tip));
    const heading = angleOf(sub(hook.tip, santa.pos));
    this.shaft.position.set(santa.pos.x, SHOT_HEIGHT, santa.pos.z);
    this.shaft.rotation.set(0, heading, 0);
    this.shaft.scale.set(1, 1, length);
    this.texture.repeat.set(1, length / STRIPE_LENGTH);
    this.tip.position.set(hook.tip.x, SHOT_HEIGHT, hook.tip.z);
    this.tip.rotation.set(0, heading, 0);
  }
}
