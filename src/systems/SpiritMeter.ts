/** Christmas Spirit (Design Doc §4.2): fills from combat and Rudolph's memories; a full meter buys Silent Night. */
export class SpiritMeter {
  static readonly MAX = 100;
  /** Spirit per point of damage Santa deals. */
  static readonly PER_DAMAGE = 0.08;
  static readonly PER_KILL = 6;

  value = 0;

  get full(): boolean {
    return this.value >= SpiritMeter.MAX;
  }

  get fraction(): number {
    return this.value / SpiritMeter.MAX;
  }

  add(amount: number): void {
    this.value = Math.min(SpiritMeter.MAX, this.value + Math.max(0, amount));
  }

  /** Empties the meter if it is full. Returns whether it was spent. */
  spend(): boolean {
    if (!this.full) return false;
    this.value = 0;
    return true;
  }
}
