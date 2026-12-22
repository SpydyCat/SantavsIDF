import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import { angleOf, distance, sub } from '../../core/math';
import type { Enemy } from '../../entities/Enemy';
import { FPV, FpvDrone } from '../../entities/FpvDrone';
import { noOutline, toonMaterial } from '../toon';
import { EnemyViewBase } from './EnemyViews';

const ROTOR_SPIN = 60;
const BOB_HEIGHT = 0.05;
/** Nose-down pitch in the dive, in radians. */
const DIVE_PITCH = 0.7;
const FALL_TIME = 0.4;
/** Drawn a little larger than its hitbox, so the small drone still reads from the camera's height. */
const MODEL_SCALE = 1.35;

const armGeometry = new BoxGeometry(0.62, 0.03, 0.05);
const bodyGeometry = new BoxGeometry(0.2, 0.09, 0.28);
const noseGeometry = new BoxGeometry(0.1, 0.08, 0.06);
const rotorGeometry = new CylinderGeometry(0.13, 0.13, 0.012, 12);
const ledGeometry = new SphereGeometry(0.05, 8, 6);
const lineGeometry = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
const rotorMaterial = toonMaterial(0x2b2b30, { transparent: true, opacity: 0.55 });
const noseMaterial = toonMaterial(0x111114);

/** A small racing quad with a camera nose: it hovers, draws a red line on Santa, then dives. */
export class FpvDroneView extends EnemyViewBase {
  private readonly hover = new Group();
  private readonly rotors: Mesh[] = [];
  private readonly ledMaterial = new MeshBasicMaterial({ color: 0xff2d2d });
  private readonly lineMaterial = new MeshBasicMaterial({ color: 0xff2a2a, transparent: true, depthWrite: false });
  private readonly line = new Mesh(lineGeometry, this.lineMaterial);
  /** Blew itself up: the explosion is the death, so the view just goes. */
  private spent = false;
  /** Height when it was shot down, to fall from. */
  private lastAltitude: number = FPV.altitude;
  private fallSpin = 0;

  constructor() {
    super(FPV.altitude + 0.4);
    const frame = this.flashable(0x3d4046);
    for (const angle of [Math.PI / 4, -Math.PI / 4]) {
      const arm = new Mesh(armGeometry, frame);
      arm.rotation.y = angle;
      this.hover.add(arm);
    }
    this.hover.add(new Mesh(bodyGeometry, this.flashable(0x5a5f66)));
    const nose = new Mesh(noseGeometry, noseMaterial);
    nose.position.set(0, 0, 0.17);
    this.hover.add(nose);
    for (const [x, z] of [[0.22, 0.22], [-0.22, 0.22], [0.22, -0.22], [-0.22, -0.22]] as const) {
      const rotor = noOutline(new Mesh(rotorGeometry, rotorMaterial));
      rotor.position.set(x, 0.04, z);
      this.rotors.push(rotor);
      this.hover.add(rotor);
    }
    const led = noOutline(new Mesh(ledGeometry, this.ledMaterial));
    led.position.set(0, 0.06, -0.1);
    this.hover.add(led);
    this.hover.scale.setScalar(MODEL_SCALE);
    this.body.add(this.hover);
    noOutline(this.line);
    this.line.visible = false;
    this.root.add(this.line);
  }

  protected animate(enemy: Enemy, dt: number, time: number): void {
    if (!(enemy instanceof FpvDrone)) return;
    this.spent = enemy.spent;
    this.lastAltitude = enemy.altitude;
    const spin = enemy.stunned ? ROTOR_SPIN * 0.15 : ROTOR_SPIN;
    for (const rotor of this.rotors) rotor.rotation.y += spin * dt;
    const diving = enemy.state === 'dive';
    this.hover.position.y = enemy.altitude + (diving ? 0 : Math.sin(time * 5 + enemy.id) * BOB_HEIGHT);
    this.hover.rotation.x = diving ? DIVE_PITCH : 0;
    // The LED blinks faster as the lock closes.
    const rate = enemy.state === 'lock' ? 6 + 18 * enemy.lockProgress : 3;
    this.ledMaterial.color.setHex(Math.floor(time * rate) % 2 === 0 ? 0xff2d2d : 0x5a0a0a);
    this.updateLine(enemy);
  }

  /** The red line from the drone to Santa: faint at the start of the lock, solid by the dive. */
  private updateLine(drone: FpvDrone): void {
    const on = (drone.state === 'lock' || drone.state === 'dive') && !drone.stunned;
    this.line.visible = on;
    if (!on) return;
    const offset = sub(drone.target, drone.pos);
    const width = drone.state === 'dive' ? 0.07 : 0.035 + 0.035 * drone.lockProgress;
    this.line.position.set(0, drone.altitude, 0);
    this.line.rotation.set(0, angleOf(offset), 0);
    this.line.scale.set(width, width, Math.max(0.1, distance(drone.pos, drone.target)));
    this.lineMaterial.opacity = drone.state === 'dive' ? 1 : 0.35 + 0.6 * drone.lockProgress;
  }

  /** Shot down, it drops spinning; blown up, it is simply gone. */
  protected override die(t: number, dt: number): boolean {
    this.line.visible = false;
    if (this.spent) {
      this.root.visible = false;
      return false;
    }
    const fall = Math.min(1, t / FALL_TIME);
    this.fallSpin += dt * 12;
    this.hover.rotation.set(0.8 * fall, this.fallSpin, 0.5 * fall);
    this.hover.position.y = this.lastAltitude * (1 - fall * fall);
    return t < FALL_TIME + 0.2;
  }

  override dispose(): void {
    super.dispose();
    this.ledMaterial.dispose();
    this.lineMaterial.dispose();
  }
}
