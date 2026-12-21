import { Group, Mesh, type MeshToonMaterial, type Object3D, Vector3 } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import { dot, fromAngle, length, lerpVec, scale } from '../../core/math';
import type { Santa } from '../../entities/Santa';
import { Animator } from '../Animator';
import { ScrambleSparks } from './ScrambleSparks';

/** Clip names in "Santa Claus" by J-Toastie. */
const CLIP = {
  idle: 'Armature|Idle',
  walk: 'Armature|Walk',
  sprint: 'Armature|Sprint',
} as const;

/** Speeds (world units/s) at which the walk and sprint clips look right at timeScale 1. Tuned by eye. */
const WALK_CLIP_SPEED = 2.6;
const SPRINT_CLIP_SPEED = 6.0;
const SPRINT_ABOVE = 4.2;
const HURT_FLASH = 0.15;
const THROW_HIDE = 0.1;
const DEATH_FALL = 0.45;

/** Santa's model, animation, held present, hurt flash and death fall. Faces +Z at rotation.y = 0. */
export class SantaView {
  readonly root = new Group();
  private readonly model: Object3D;
  private readonly animator: Animator;
  private readonly handR: Object3D | null;
  private readonly heldPresent: Object3D;
  private readonly materials: MeshToonMaterial[] = [];
  private readonly sparks = new ScrambleSparks(0.55, 0.3, 1.8);
  private readonly handWorld = new Vector3();
  private hurtTimer = 0;
  private throwTimer = 0;
  private deathTimer = 0;

  constructor(assets: AssetLibrary) {
    this.model = assets.instance('santa', { uniqueMaterials: true });
    this.model.traverse((o) => {
      if (o instanceof Mesh) this.materials.push(...(Array.isArray(o.material) ? o.material : [o.material]));
    });
    this.root.add(this.model);
    this.animator = new Animator(this.model, assets.clips('santa'));
    this.animator.play(CLIP.idle);
    this.handR = this.model.getObjectByName('Hand.R') ?? null;

    this.heldPresent = assets.instance('presentA');
    this.heldPresent.scale.setScalar(0.75);
    this.root.add(this.heldPresent, this.sparks.root);
  }

  onThrow(): void {
    this.throwTimer = THROW_HIDE;
  }

  onHurt(): void {
    this.hurtTimer = HURT_FLASH;
  }

  /** `alpha` blends simulation steps; `dt` is real seconds since the last frame. */
  update(santa: Santa, alpha: number, dt: number, time: number): void {
    const p = lerpVec(santa.prevPos, santa.pos, alpha);
    this.root.position.set(p.x, 0, p.z);
    this.root.rotation.y = santa.facing;
    this.sparks.update(santa.alive && santa.scrambled, time);

    if (!santa.alive) {
      this.deathTimer = Math.min(DEATH_FALL, this.deathTimer + dt);
      this.model.rotation.x = (-Math.PI / 2) * (this.deathTimer / DEATH_FALL);
      this.heldPresent.visible = false;
      this.setFlash(0);
      return;
    }
    this.deathTimer = 0;
    this.model.rotation.x = santa.isDashing ? 0.3 : 0;

    this.chooseAnimation(santa);
    this.animator.update(dt);
    this.placeHeldPresent(dt);

    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.setFlash(this.hurtTimer > 0 ? 0.8 : 0);
    // Blink during post-hit invulnerability (not during a dash, where it would look like a glitch).
    const blinking = santa.isInvulnerable && !santa.isDashing;
    this.model.visible = !blinking || Math.floor(time * 20) % 2 === 0;
  }

  private chooseAnimation(santa: Santa): void {
    const speed = length(santa.vel);
    if (santa.isDashing) {
      this.animator.play(CLIP.sprint, 1.8, 0.05);
      return;
    }
    if (speed < 0.3) {
      this.animator.play(CLIP.idle);
      return;
    }
    // Backpedaling (moving against the facing direction) plays the cycle in reverse.
    const backwards = dot(scale(santa.vel, 1 / speed), fromAngle(santa.facing)) < -0.35 ? -1 : 1;
    if (speed > SPRINT_ABOVE) this.animator.play(CLIP.sprint, (backwards * speed) / SPRINT_CLIP_SPEED);
    else this.animator.play(CLIP.walk, (backwards * speed) / WALK_CLIP_SPEED);
  }

  /** Keeps the next present in Santa's right hand, hidden for a moment after each throw. */
  private placeHeldPresent(dt: number): void {
    this.throwTimer = Math.max(0, this.throwTimer - dt);
    this.heldPresent.visible = this.throwTimer <= 0;
    if (!this.handR) return;
    this.root.updateMatrixWorld(true);
    this.handR.getWorldPosition(this.handWorld);
    this.root.worldToLocal(this.handWorld);
    this.heldPresent.position.set(this.handWorld.x, this.handWorld.y - 0.12, this.handWorld.z + 0.12);
  }

  private setFlash(intensity: number): void {
    for (const m of this.materials) {
      m.emissive.setRGB(1, 0.15, 0.1);
      m.emissiveIntensity = intensity;
    }
  }
}
