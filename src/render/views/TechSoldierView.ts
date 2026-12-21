import { BoxGeometry, Mesh, MeshBasicMaterial, type MeshToonMaterial, SphereGeometry } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import { distance } from '../../core/math';
import type { Enemy } from '../../entities/Enemy';
import { TechSoldier } from '../../entities/TechSoldier';
import { SHOT_HEIGHT } from '../../game/aim';
import { Animator } from '../Animator';
import { EnemyViewBase } from './EnemyViews';

/** Clip names in Quaternius' "Character Soldier". */
const CLIP = {
  idle: 'CharacterArmature|Idle',
  aim: 'CharacterArmature|Idle_Shoot',
  run: 'CharacterArmature|Run_Gun',
  death: 'CharacterArmature|Death',
} as const;

/** The model carries every weapon of the pack; all but one are hidden. */
const WEAPONS = [
  'AK', 'GrenadeLauncher', 'Knife_1', 'Knife_2', 'Pistol', 'Revolver', 'Revolver_Small',
  'RocketLauncher', 'SMG', 'Shotgun', 'ShortCannon', 'Shovel', 'Sniper', 'Sniper_2',
];
const KEPT_WEAPON = 'SMG';
/** Role color (Design Doc §6: enemies are color-coded by role): tech soldiers glow cyan. */
const TECH_ACCENT = 0x22d3ee;
const RUN_CLIP_SPEED = 4;
const MUZZLE_OFFSET = 0.7;
const DEATH_CLIP_TIME = 1.1;
const SINK_TIME = 0.5;

const laserGeometry = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
const dotGeometry = new SphereGeometry(1, 10, 8);
const flashGeometry = new SphereGeometry(0.16, 8, 6);
const flashMaterial = new MeshBasicMaterial({ color: 0xfff1a8 });

/** Rifleman model with a laser sight that shows exactly where the burst will go. */
export class TechSoldierView extends EnemyViewBase {
  private readonly animator: Animator;
  private readonly laserMaterial = new MeshBasicMaterial({ color: 0xff2a2a, transparent: true, depthWrite: false });
  private readonly laser = new Mesh(laserGeometry, this.laserMaterial);
  private readonly laserDot = new Mesh(dotGeometry, this.laserMaterial);
  private readonly muzzleFlash = new Mesh(flashGeometry, flashMaterial);

  constructor(assets: AssetLibrary) {
    super(2.1);
    const model = this.addModel(assets, 'techSoldier', tintTechAccents);
    for (const name of WEAPONS) {
      const weapon = model.getObjectByName(name);
      if (weapon && name !== KEPT_WEAPON) weapon.visible = false;
    }
    this.animator = new Animator(model, assets.clips('techSoldier'));
    this.animator.play(CLIP.idle);

    for (const mesh of [this.laser, this.laserDot, this.muzzleFlash]) {
      mesh.userData.outlineParameters = { visible: false };
      mesh.visible = false;
      this.body.add(mesh);
    }
    this.muzzleFlash.position.set(0, SHOT_HEIGHT, MUZZLE_OFFSET);
  }

  protected animate(enemy: Enemy, dt: number, time: number): void {
    if (!(enemy instanceof TechSoldier)) return;
    // A stunned soldier freezes mid-pose.
    if (!enemy.stunned) {
      if (enemy.state === 'windup' || enemy.state === 'burst') this.animator.play(CLIP.aim);
      else if (enemy.speed > 0.4) this.animator.play(CLIP.run, enemy.speed / RUN_CLIP_SPEED);
      else this.animator.play(CLIP.idle);
      this.animator.update(dt);
    }
    this.updateLaser(enemy, time);
    this.muzzleFlash.visible = enemy.state === 'burst' && Math.floor(time * 30) % 2 === 0;
  }

  protected override die(t: number, dt: number): boolean {
    this.laser.visible = false;
    this.laserDot.visible = false;
    this.muzzleFlash.visible = false;
    this.animator.playOnce(CLIP.death);
    this.animator.update(dt);
    const sink = Math.max(0, t - DEATH_CLIP_TIME) / SINK_TIME;
    this.body.position.y = -1.5 * Math.min(1, sink);
    return sink < 1;
  }

  /** Thin while tracking Santa, thicker and blinking once the aim locks just before the burst. */
  private updateLaser(soldier: TechSoldier, time: number): void {
    const on = soldier.state === 'windup' && !soldier.stunned;
    this.laser.visible = on;
    this.laserDot.visible = on;
    if (!on) return;
    const length = Math.max(0.1, distance(soldier.pos, soldier.laserEnd) - MUZZLE_OFFSET);
    const width = soldier.aimLocked ? 0.07 : 0.035;
    this.laser.position.set(0, SHOT_HEIGHT, MUZZLE_OFFSET);
    this.laser.scale.set(width, width, length);
    this.laserDot.position.set(0, SHOT_HEIGHT, MUZZLE_OFFSET + length);
    this.laserDot.scale.setScalar(width * 1.8);
    const blink = soldier.aimLocked && Math.floor(time * 24) % 2 === 0;
    this.laserMaterial.opacity = blink ? 1 : 0.35 + 0.5 * soldier.windupProgress;
  }

  override dispose(): void {
    super.dispose();
    this.laserMaterial.dispose();
  }
}

/** The pack's red trim becomes the tech role's glowing cyan. */
function tintTechAccents(material: MeshToonMaterial): void {
  if (material.name !== 'Red') return;
  material.color.setHex(TECH_ACCENT);
  material.emissive.setHex(TECH_ACCENT);
  material.emissiveIntensity = 0.45;
}
