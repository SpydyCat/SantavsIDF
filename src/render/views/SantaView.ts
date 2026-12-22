import { type AnimationClip, AnimationMixer, ConeGeometry, Group, Mesh, type MeshToonMaterial, type Object3D, Vector3 } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import { dot, fromAngle, length, lerpVec, scale } from '../../core/math';
import type { Santa } from '../../entities/Santa';
import { Animator } from '../Animator';
import { noOutline, toonMaterial } from '../toon';
import { ScrambleSparks } from './ScrambleSparks';
import { dressAsSanta, requireBone } from './santaCostume';

/** Clip names in Quaternius' "King". */
const CLIP = {
  /**
   * Rifle raised and pointed at the cursor, so his aim reads even standing still.
   * Also the pose the rifle is fitted to his hands in.
   */
  idle: 'CharacterArmature|Idle_Gun_Pointing',
  shoot: 'CharacterArmature|Idle_Gun_Shoot',
  run: 'CharacterArmature|Run_Shoot',
  death: 'CharacterArmature|Death',
} as const;

/** Ground speed (world units/s) of the run clip at timeScale 1: how fast a planted foot slides back. */
const RUN_CLIP_SPEED = 3.2;
const HURT_FLASH = 0.15;
/** After a shot, standing Santa keeps firing in the shooting clip this long. */
const SHOOTING_HOLD = 0.2;
const MUZZLE_FLASH = 0.05;

/** Where Santa's right hand closes on the rifle, in the rifle model's space (barrel along +Z, magazine bottom at y = 0). */
const GRIP = new Vector3(0, 0.12, -0.17);
/** The end of the barrel, in the same space. */
const MUZZLE = new Vector3(0, 0.23, 0.43);

/** Santa's model, his rifle and its muzzle flash, animation, hurt flash and death. Faces +Z at rotation.y = 0. */
export class SantaView {
  readonly root = new Group();
  private readonly model: Object3D;
  private readonly animator: Animator;
  private readonly flash: Mesh;
  private readonly materials: MeshToonMaterial[] = [];
  private readonly sparks = new ScrambleSparks(0.55, 0.3, 1.8);
  private hurtTimer = 0;
  private shootingTimer = 0;
  private flashTimer = 0;

  constructor(assets: AssetLibrary) {
    this.model = assets.instance('santa', { uniqueMaterials: true });
    dressAsSanta(this.model);
    this.model.traverse((o) => {
      if (o instanceof Mesh) this.materials.push(...(Array.isArray(o.material) ? o.material : [o.material]));
    });
    this.root.add(this.model);

    const clips = assets.clips('santa');
    for (const name of Object.values(CLIP)) {
      if (!clips.some((c) => c.name === name)) throw new Error(`Santa model has no clip "${name}"`);
    }
    const rifle = assets.instance('rifle');
    gripRifle(this.model, requireBone(this.model, 'WristR'), rifle, clips.find((c) => c.name === CLIP.idle)!);
    this.flash = muzzleFlash();
    rifle.add(this.flash);

    this.animator = new Animator(this.model, clips);
    this.animator.play(CLIP.idle);
    this.root.add(this.sparks.root);
  }

  onShot(): void {
    this.shootingTimer = SHOOTING_HOLD;
    this.flashTimer = MUZZLE_FLASH;
    this.flash.rotation.z = Math.random() * Math.PI;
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
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    this.flash.visible = this.flashTimer > 0;

    if (!santa.alive) {
      this.animator.playOnce(CLIP.death);
      this.animator.update(dt);
      this.model.rotation.x = 0;
      this.model.visible = true;
      this.setFlash(0);
      return;
    }
    this.model.rotation.x = santa.isDashing ? 0.3 : 0;

    this.shootingTimer = Math.max(0, this.shootingTimer - dt);
    this.chooseAnimation(santa);
    this.animator.update(dt);

    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.setFlash(this.hurtTimer > 0 ? 0.8 : 0);
    // Blink during post-hit invulnerability (not during a dash, where it would look like a glitch).
    const blinking = santa.isInvulnerable && !santa.isDashing;
    this.model.visible = !blinking || Math.floor(time * 20) % 2 === 0;
  }

  private chooseAnimation(santa: Santa): void {
    const speed = length(santa.vel);
    if (santa.isDashing) {
      this.animator.play(CLIP.run, 1.8, 0.05);
      return;
    }
    if (speed < 0.3) {
      this.animator.play(this.shootingTimer > 0 ? CLIP.shoot : CLIP.idle);
      return;
    }
    // Backpedaling (moving against the facing direction) plays the cycle in reverse.
    const backwards = dot(scale(santa.vel, 1 / speed), fromAngle(santa.facing)) < -0.35 ? -1 : 1;
    this.animator.play(CLIP.run, (backwards * speed) / RUN_CLIP_SPEED);
  }

  private setFlash(intensity: number): void {
    for (const m of this.materials) {
      m.emissive.setRGB(1, 0.15, 0.1);
      m.emissiveIntensity = intensity;
    }
  }
}

/**
 * Puts the rifle in Santa's right hand. In the aiming pose it points straight
 * ahead and stands upright with GRIP in the hand; parented to the wrist, it then follows every clip.
 */
function gripRifle(model: Object3D, hand: Object3D, rifle: Object3D, aimPose: AnimationClip): void {
  const mixer = new AnimationMixer(model);
  mixer.clipAction(aimPose).play();
  mixer.setTime(0);
  model.updateMatrixWorld(true);
  const handAt = model.worldToLocal(hand.getWorldPosition(new Vector3()));
  rifle.position.copy(handAt).sub(GRIP);
  model.add(rifle);
  model.updateMatrixWorld(true);
  hand.attach(rifle);
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
}

/** A short, bright cone out of the barrel, shown for a moment after each shot. */
function muzzleFlash(): Mesh {
  const flash = new Mesh(new ConeGeometry(0.07, 0.24, 6), toonMaterial(0xffe680, { emissive: 0xffb703, emissiveIntensity: 1.4 }));
  flash.geometry.rotateX(Math.PI / 2); // tip along +Z, out of the barrel
  flash.position.copy(MUZZLE).add(new Vector3(0, 0, 0.12));
  noOutline(flash);
  flash.visible = false;
  return flash;
}
