import { type AnimationAction, type AnimationClip, AnimationMixer, LoopOnce, LoopRepeat, type Object3D } from 'three';

/** Plays named animation clips on one model with short crossfades. */
export class Animator {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<string, AnimationAction>();
  private current: AnimationAction | null = null;

  constructor(root: Object3D, clips: readonly AnimationClip[]) {
    this.mixer = new AnimationMixer(root);
    for (const clip of clips) this.actions.set(clip.name, this.mixer.clipAction(clip));
  }

  has(name: string): boolean {
    return this.actions.has(name);
  }

  /** Loops `name`, crossfading from whatever was playing. Repeated calls only update the speed. */
  play(name: string, timeScale = 1, fade = 0.15): void {
    const next = this.actions.get(name);
    if (!next) return;
    next.setEffectiveTimeScale(timeScale);
    if (next === this.current) return;
    next.reset();
    next.setLoop(LoopRepeat, Infinity);
    next.setEffectiveTimeScale(timeScale).fadeIn(fade).play();
    this.current?.fadeOut(fade);
    this.current = next;
  }

  /** Plays `name` once and holds its last frame. */
  playOnce(name: string, fade = 0.1): void {
    const next = this.actions.get(name);
    if (!next || next === this.current) return;
    next.reset();
    next.setLoop(LoopOnce, 1);
    next.clampWhenFinished = true;
    next.fadeIn(fade).play();
    this.current?.fadeOut(fade);
    this.current = next;
  }

  update(dt: number): void {
    this.mixer.update(dt);
  }
}
