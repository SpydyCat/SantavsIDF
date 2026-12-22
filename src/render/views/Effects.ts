import { BoxGeometry, type BufferGeometry, type Material, Mesh, type Object3D, RingGeometry, SphereGeometry } from 'three';
import type { Vec2 } from '../../core/math';
import { SHOT_HEIGHT } from '../../game/aim';
import { toonMaterial } from '../toon';

interface Effect {
  readonly root: Object3D;
  /** Frees the effect's own materials when it ends. */
  readonly dispose: () => void;
  age: number;
  readonly duration: number;
  /** `t` runs 0 → 1 over the effect's life. */
  readonly animate: (t: number) => void;
}

const blastGeometry = new SphereGeometry(1, 16, 12);
const ringGeometry = new RingGeometry(0.85, 1, 48);
ringGeometry.rotateX(-Math.PI / 2);
const confettiGeometry = new BoxGeometry(0.13, 0.02, 0.13);
const sparkGeometry = new BoxGeometry(0.07, 0.07, 0.07);
const CONFETTI_COLORS = [0xd62828, 0x2a9d8f, 0xf1c453, 0xf4efe6];
const CONFETTI_PIECES = 8;
const SPARK_COLORS = [0xffffff, 0xd9fbff];
const GLINT_COLORS = [0xf1c453, 0xfff3c4];

/** Small pieces thrown out from one point, falling under gravity as they fade. */
interface Scatter {
  geometry: BufferGeometry;
  colors: readonly number[];
  count: number;
  /** Outward speed, in units per second. */
  speed: number;
  /** Upward speed at the start; gravity pulls it down. */
  lift: number;
  duration: number;
  /** Glowing pieces (sparks, glints) rather than painted ones (confetti). */
  glow: boolean;
}

const CONFETTI: Scatter = { geometry: confettiGeometry, colors: CONFETTI_COLORS, count: CONFETTI_PIECES, speed: 2.2, lift: 1.6, duration: 0.7, glow: false };
const SPARKS: Scatter = { geometry: sparkGeometry, colors: SPARK_COLORS, count: 6, speed: 4, lift: 1.2, duration: 0.25, glow: true };
const GLINTS: Scatter = { geometry: sparkGeometry, colors: GLINT_COLORS, count: 5, speed: 1.2, lift: 2.2, duration: 0.45, glow: true };

/** Short-lived visual effects (explosions, shockwaves). Purely cosmetic. */
export class Effects {
  private readonly active: Effect[] = [];

  constructor(private readonly parent: Object3D) {}

  explosion(pos: Vec2, radius: number): void {
    const material = toonMaterial(0xffd166, { emissive: 0xff9f1c, emissiveIntensity: 0.8, transparent: true });
    const mesh = new Mesh(blastGeometry, material);
    mesh.position.set(pos.x, SHOT_HEIGHT * 0.8, pos.z);
    this.add(mesh, material, 0.28, (t) => {
      mesh.scale.setScalar(radius * (0.35 + 0.65 * Math.sqrt(t)));
      material.opacity = 1 - t;
    });
  }

  /** A flat ring expanding along the ground. */
  shockwave(pos: Vec2, radius: number, color: number, duration: number): void {
    const material = toonMaterial(color, { emissive: color, emissiveIntensity: 0.7, transparent: true });
    const mesh = new Mesh(ringGeometry, material);
    mesh.position.set(pos.x, 0.05, pos.z);
    this.add(mesh, material, duration, (t) => {
      mesh.scale.setScalar(Math.max(0.01, radius * t));
      material.opacity = 1 - t;
    });
  }

  /** An EMP pulse: a cyan ring and a faint dome spreading to `radius` over `expandTime`, then fading. */
  empWave(pos: Vec2, radius: number, expandTime: number): void {
    const fade = 0.3;
    const grown = expandTime / (expandTime + fade);
    const reach = (t: number) => Math.max(0.01, radius * Math.min(1, t / grown));
    const opacity = (t: number, max: number) => (t < grown ? max : max * (1 - (t - grown) / (1 - grown)));

    const ringMaterial = toonMaterial(0x7df9ff, { emissive: 0x4cc9ff, emissiveIntensity: 0.9, transparent: true });
    const ring = new Mesh(ringGeometry, ringMaterial);
    ring.position.set(pos.x, 0.06, pos.z);
    this.add(ring, ringMaterial, expandTime + fade, (t) => {
      ring.scale.setScalar(reach(t));
      ringMaterial.opacity = opacity(t, 0.95);
    });

    const domeMaterial = toonMaterial(0x4cc9ff, { emissive: 0x4cc9ff, emissiveIntensity: 0.6, transparent: true });
    const dome = new Mesh(blastGeometry, domeMaterial);
    dome.position.set(pos.x, 0, pos.z);
    this.add(dome, domeMaterial, expandTime + fade, (t) => {
      const r = reach(t);
      dome.scale.set(r, r * 0.45, r);
      domeMaterial.opacity = opacity(t, 0.12);
    });
  }

  /** A scrambled shot that never made it out (a fizzled present, a jammed round): a sad grey puff. */
  fizzle(pos: Vec2): void {
    const material = toonMaterial(0x9a9a9a, { transparent: true });
    const mesh = new Mesh(blastGeometry, material);
    mesh.position.set(pos.x, SHOT_HEIGHT, pos.z);
    this.add(mesh, material, 0.35, (t) => {
      mesh.scale.setScalar(0.18 + 0.25 * t);
      mesh.position.y = SHOT_HEIGHT + 0.4 * t;
      material.opacity = 0.8 * (1 - t);
    });
  }

  /** A present shot out of the air: a grey burst and a scatter of wrapping paper. */
  intercept(pos: Vec2): void {
    this.puff(pos, SHOT_HEIGHT, 0.5);
    this.scatter(pos, SHOT_HEIGHT, CONFETTI);
  }

  /** A hit glancing off a shield: a quick spray of white sparks. */
  sparks(pos: Vec2): void {
    this.scatter(pos, SHOT_HEIGHT, SPARKS);
  }

  /** Gold glints where Santa dashed from, or a pickup was taken. */
  glints(pos: Vec2): void {
    this.scatter(pos, 0.6, GLINTS);
  }

  /** A small puff of grey smoke: an interceptor or missile leaving its launcher. */
  puff(pos: Vec2, height: number, size = 0.35): void {
    const material = toonMaterial(0xcfcfcf, { transparent: true });
    const mesh = new Mesh(blastGeometry, material);
    this.add(mesh, material, 0.4, (t) => {
      mesh.position.set(pos.x, height + 0.3 * t, pos.z);
      mesh.scale.setScalar(size * (0.5 + t));
      material.opacity = 0.7 * (1 - t);
    });
  }

  /** A piece of something (a broken shield) knocked loose: it tumbles away and sinks into the ground. */
  debris(object: Object3D, pos: Vec2, facing: number): void {
    const away = { x: Math.sin(facing), z: Math.cos(facing) };
    object.position.set(pos.x, 0, pos.z);
    object.rotation.y = facing;
    this.parent.add(object);
    this.active.push({
      root: object,
      dispose: () => disposeMaterials(object),
      age: 0,
      duration: 1.1,
      animate: (t) => {
        const fly = Math.min(1, t / 0.4);
        object.position.set(pos.x + away.x * 0.9 * fly, 0.6 * Math.sin(Math.PI * fly) - Math.max(0, t - 0.6) * 2, pos.z + away.z * 0.9 * fly);
        object.rotation.x = (Math.PI / 2) * fly;
      },
    });
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const effect = this.active[i]!;
      effect.age += dt;
      const t = Math.min(1, effect.age / effect.duration);
      effect.animate(t);
      if (t >= 1) {
        this.parent.remove(effect.root);
        effect.dispose();
        this.active.splice(i, 1);
      }
    }
  }

  private scatter(pos: Vec2, height: number, kind: Scatter): void {
    const turn = Math.random() * Math.PI * 2;
    for (let i = 0; i < kind.count; i++) {
      const heading = turn + (i / kind.count) * Math.PI * 2;
      const vx = Math.sin(heading) * kind.speed;
      const vz = Math.cos(heading) * kind.speed;
      const color = kind.colors[i % kind.colors.length]!;
      const material = toonMaterial(color, kind.glow ? { emissive: color, emissiveIntensity: 0.9, transparent: true } : { transparent: true });
      const mesh = new Mesh(kind.geometry, material);
      this.add(mesh, material, kind.duration, (t) => {
        const s = t * kind.duration;
        mesh.position.set(pos.x + vx * s, height + kind.lift * s - 4 * s * s, pos.z + vz * s);
        mesh.rotation.set(s * 12 + i, s * 9, 0);
        material.opacity = 1 - t * t;
      });
    }
  }

  private add(root: Mesh, material: Material & { opacity: number }, duration: number, animate: (t: number) => void): void {
    root.renderOrder = 10;
    material.depthWrite = false;
    // Outlines on flat rings and fading blasts read as artifacts, not ink lines.
    material.userData.outlineParameters = { visible: false };
    animate(0);
    this.parent.add(root);
    this.active.push({ root, dispose: () => material.dispose(), age: 0, duration, animate });
  }
}

/** Disposes the materials of every mesh under `object` (geometries are shared and kept). */
function disposeMaterials(object: Object3D): void {
  object.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
  });
}
