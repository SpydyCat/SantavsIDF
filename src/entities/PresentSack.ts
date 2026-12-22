/** Santa's sack: one wrapped present can be thrown every `COOLDOWN` seconds (Design Doc §4.2: they explode on contact). */
export class PresentSack {
  static readonly COOLDOWN = 1.8;
  private cooldown = 0;

  get ready(): boolean {
    // Subtracting 1/60 s steps leaves float crumbs; they must not cost a whole step.
    return this.cooldown <= 1e-9;
  }

  /** 0 when a present is ready, rising to 1 right after a throw. For the HUD. */
  get cooldownFraction(): number {
    return this.cooldown / PresentSack.COOLDOWN;
  }

  update(dt: number): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
  }

  /** Starts the cooldown and returns true if a present can be thrown now. */
  trigger(): boolean {
    if (!this.ready) return false;
    this.cooldown = PresentSack.COOLDOWN;
    return true;
  }
}
