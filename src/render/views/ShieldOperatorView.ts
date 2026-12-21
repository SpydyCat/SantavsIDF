import { Mesh, type MeshToonMaterial, type Object3D } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import { lerp } from '../../core/math';
import type { Enemy } from '../../entities/Enemy';
import { ShieldOperator } from '../../entities/ShieldOperator';
import { Animator } from '../Animator';
import { EnemyViewBase } from './EnemyViews';

/** Clip names in Quaternius' "SWAT". */
const CLIP = {
  idle: 'CharacterArmature|Idle_Neutral',
  walk: 'CharacterArmature|Walk',
  run: 'CharacterArmature|Run',
  shove: 'CharacterArmature|Punch_Right',
  death: 'CharacterArmature|Death',
} as const;

/** Role color (Design Doc §6): shield operators wear navy. */
const OPERATOR_NAVY = 0x34466b;
const SHIELD_TINT = 0xbfe3ff;
const WALK_CLIP_SPEED = 1.6;
const RUN_ABOVE = 3;
const RUN_CLIP_SPEED = 4.5;
/** Shield placement in front of the body: resting, pulled back for the shove, and thrust out. */
const SHIELD_REST = { y: 0.2, z: 0.5 };
const SHIELD_BACK = { y: 0.32, z: 0.32 };
const SHIELD_OUT = { y: 0.22, z: 0.85 };
const DEATH_CLIP_TIME = 1.1;
const SINK_TIME = 0.5;

/** Riot trooper with a see-through shield that flashes when it blocks. */
export class ShieldOperatorView extends EnemyViewBase {
  private readonly animator: Animator;
  private readonly shield: Object3D;
  private readonly shieldMaterials: MeshToonMaterial[] = [];

  constructor(assets: AssetLibrary) {
    super(2.2);
    const model = this.addModel(assets, 'shieldOperator', (m) => {
      if (m.name === 'Swat') m.color.setHex(OPERATOR_NAVY);
    });
    this.animator = new Animator(model, assets.clips('shieldOperator'));
    this.animator.play(CLIP.idle);
    const shield = riotShield(assets);
    this.shield = shield.object;
    this.shieldMaterials.push(...shield.materials);
    this.body.add(this.shield);
  }

  protected animate(enemy: Enemy, dt: number, time: number): void {
    if (!(enemy instanceof ShieldOperator)) return;
    if (!enemy.stunned) {
      this.chooseAnimation(enemy);
      this.animator.update(dt);
    }
    this.shield.visible = enemy.shielded;
    this.placeShield(enemy);
    const blocking = enemy.blockFlash > 0;
    const warning = enemy.state === 'windup' && Math.floor(time * 12) % 2 === 0;
    for (const m of this.shieldMaterials) {
      m.emissive.setHex(blocking ? 0xffffff : warning ? 0xff5a3c : SHIELD_TINT);
      m.emissiveIntensity = blocking ? 1 : warning ? 0.8 : 0.25;
    }
  }

  protected override die(t: number, dt: number): boolean {
    this.shield.visible = false;
    this.animator.playOnce(CLIP.death);
    this.animator.update(dt);
    const sink = Math.max(0, t - DEATH_CLIP_TIME) / SINK_TIME;
    this.body.position.y = -1.6 * Math.min(1, sink);
    return sink < 1;
  }

  private chooseAnimation(op: ShieldOperator): void {
    if (op.state === 'shove') this.animator.play(CLIP.shove, 2, 0.05);
    else if (op.speed > RUN_ABOVE) this.animator.play(CLIP.run, op.speed / RUN_CLIP_SPEED);
    else if (op.speed > 0.3) this.animator.play(CLIP.walk, op.speed / WALK_CLIP_SPEED);
    else this.animator.play(CLIP.idle);
  }

  /** Pulls the shield back during the windup, then thrusts it out for the shove. */
  private placeShield(op: ShieldOperator): void {
    let pose = SHIELD_REST;
    let tilt = 0;
    if (op.state === 'windup') {
      const t = Math.min(1, op.windupProgress * 2);
      pose = { y: lerp(SHIELD_REST.y, SHIELD_BACK.y, t), z: lerp(SHIELD_REST.z, SHIELD_BACK.z, t) };
      tilt = -0.25 * t;
    } else if (op.state === 'shove') {
      pose = SHIELD_OUT;
    }
    this.shield.position.set(0.04, pose.y, pose.z);
    this.shield.rotation.x = tilt;
  }

  override dispose(): void {
    super.dispose();
    for (const m of this.shieldMaterials) m.dispose();
  }
}

/** CreativeTrio's riot shield with its lettering replaced by a flat, see-through tint. */
export function riotShield(assets: AssetLibrary): { object: Object3D; materials: MeshToonMaterial[] } {
  const object = assets.instance('riotShield', { uniqueMaterials: true });
  const materials: MeshToonMaterial[] = [];
  object.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const m = o.material as MeshToonMaterial;
    m.map = null;
    m.color.setHex(SHIELD_TINT);
    m.transparent = true;
    m.opacity = 0.6;
    m.needsUpdate = true;
    o.castShadow = false;
    materials.push(m);
  });
  return { object, materials };
}
