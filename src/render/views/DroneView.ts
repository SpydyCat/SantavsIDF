import { Box3, Group, Mesh, MeshBasicMaterial, type Object3D, SphereGeometry, Vector3 } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import { dot, fromAngle } from '../../core/math';
import { DRONE, Drone } from '../../entities/Drone';
import type { Enemy } from '../../entities/Enemy';
import { EnemyViewBase } from './EnemyViews';

/** Node names of the four rotors in NateGazzard's "Drone". */
const ROTORS = ['Rotor_FL', 'Rotor_FR', 'Rotor_BL', 'Rotor_BR'];
const ROTOR_SPIN = 40;
const BOB_HEIGHT = 0.08;
const TILT_PER_SPEED = 0.06;
const FALL_TIME = 0.45;
const SINK_TIME = 0.4;

const beaconGeometry = new SphereGeometry(0.13, 10, 8);

/** Quadcopter hovering above the fight, rotors spinning, with a blinking red beacon. */
export class DroneView extends EnemyViewBase {
  private readonly hover = new Group();
  private readonly rotors: Object3D[] = [];
  private readonly beaconMaterial = new MeshBasicMaterial({ color: 0xff2d2d });
  private fallSpin = 0;

  constructor(assets: AssetLibrary) {
    super(DRONE.altitude + 0.5);
    const model = this.addModel(assets, 'drone');
    this.body.remove(model);
    this.hover.add(model);
    this.body.add(this.hover);
    for (const name of ROTORS) {
      const rotor = model.getObjectByName(name);
      if (rotor) this.rotors.push(pivotAroundCenter(rotor));
    }
    const beacon = new Mesh(beaconGeometry, this.beaconMaterial);
    beacon.position.set(0, -0.02, 0);
    beacon.userData.outlineParameters = { visible: false };
    this.hover.add(beacon);
  }

  protected animate(enemy: Enemy, dt: number, time: number): void {
    if (!(enemy instanceof Drone)) return;
    const spin = enemy.stunned ? ROTOR_SPIN * 0.15 : ROTOR_SPIN;
    for (const rotor of this.rotors) rotor.rotation.y += spin * dt;
    const sag = enemy.stunned ? -0.5 : 0;
    this.hover.position.y = DRONE.altitude + sag + Math.sin(time * 3 + enemy.id) * BOB_HEIGHT;
    // Leans into its flight direction.
    const forwardSpeed = dot(enemy.vel, fromAngle(enemy.facing));
    this.hover.rotation.x = forwardSpeed * TILT_PER_SPEED;
    this.beaconMaterial.color.setHex(Math.floor(time * 4) % 2 === 0 ? 0xff2d2d : 0x5a0a0a);
  }

  /** Drops out of the sky spinning, then sinks away. */
  protected override die(t: number, dt: number): boolean {
    const fall = Math.min(1, t / FALL_TIME);
    this.fallSpin += dt * 9;
    this.hover.rotation.set(0.6 * fall, this.fallSpin, 0.4 * fall);
    this.hover.position.y = DRONE.altitude * (1 - fall * fall);
    const sink = Math.max(0, t - FALL_TIME) / SINK_TIME;
    this.body.position.y = -0.6 * Math.min(1, sink);
    return sink < 1;
  }

  override dispose(): void {
    super.dispose();
    this.beaconMaterial.dispose();
  }
}

/**
 * The rotor meshes sit at the model's origin with their geometry offset, so
 * spinning them as-is would swing them around the body. This wraps one in a
 * pivot at its own center and returns the pivot to spin.
 */
function pivotAroundCenter(rotor: Object3D): Object3D {
  const parent = rotor.parent;
  if (!parent || !(rotor instanceof Mesh)) return rotor;
  rotor.updateMatrix();
  rotor.geometry.computeBoundingBox();
  const center = (rotor.geometry.boundingBox ?? new Box3()).getCenter(new Vector3());
  center.applyMatrix4(rotor.matrix);
  const pivot = new Group();
  pivot.position.copy(center);
  parent.add(pivot);
  rotor.position.sub(center);
  pivot.add(rotor);
  return pivot;
}
