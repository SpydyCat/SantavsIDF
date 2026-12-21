export class Health {
  current: number;

  constructor(readonly max: number) {
    this.current = max;
  }

  get dead(): boolean {
    return this.current <= 0;
  }

  get fraction(): number {
    return this.current / this.max;
  }

  /** Removes up to `amount` health and returns how much was actually removed. */
  damage(amount: number): number {
    const dealt = Math.min(this.current, Math.max(0, amount));
    this.current -= dealt;
    return dealt;
  }

  /** Restores up to `amount` health (never above max) and returns how much was restored. */
  heal(amount: number): number {
    const healed = Math.min(this.max - this.current, Math.max(0, amount));
    this.current += healed;
    return healed;
  }
}
