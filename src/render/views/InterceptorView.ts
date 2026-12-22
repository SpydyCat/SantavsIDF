import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { angleOf, length, lerp, lerpVec, sub } from '../../core/math';
import { SHOT_HEIGHT } from '../../game/aim';
import { INTERCEPTOR, type Interceptor } from '../../systems/interception';
import { makeMissile } from './missile';
import type { EntityView } from './ViewPool';
import { noOutline } from '../toon';

const trailGeometry = new BoxGeometry(0.05, 0.05, 1.4).translate(0, 0, -0.95);
const trailMaterial = new MeshBasicMaterial({ color: 0xf4efe6, transparent: true, opacity: 0.55, depthWrite: false });
/** Interceptors leave the pods high and dive to the height presents fly at. */
const LAUNCH_HEIGHT = 2.2;
const DIVE_TIME = 0.15;

/** A small white interceptor with a smoke streak, chasing a present. */
export class InterceptorView implements EntityView {
  readonly root = new Group();

  constructor() {
    const trail = new Mesh(trailGeometry, trailMaterial);
    noOutline(trail);
    this.root.add(makeMissile(0.6, 0xf2f2f2, 0x4cc9ff), trail);
  }

  update(interceptor: Interceptor, alpha: number): void {
    const p = lerpVec(interceptor.prevPos, interceptor.pos, alpha);
    const age = INTERCEPTOR.life - interceptor.life;
    this.root.position.set(p.x, lerp(LAUNCH_HEIGHT, SHOT_HEIGHT, Math.min(1, age / DIVE_TIME)), p.z);
    const heading = sub(interceptor.pos, interceptor.prevPos);
    if (length(heading) > 1e-6) this.root.rotation.y = angleOf(heading);
  }
}
