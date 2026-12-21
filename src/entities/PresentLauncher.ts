/** Santa's primary weapon: an automatic present launcher with a fixed fire interval. */
export class PresentLauncher {
  static readonly INTERVAL = 0.21;
  private cooldown = 0;

  get ready(): boolean {
    return this.cooldown <= 0;
  }

  update(dt: number): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
  }

  /** Starts the cooldown and returns true if a shot can be fired now. */
  trigger(): boolean {
    if (!this.ready) return false;
    this.cooldown = PresentLauncher.INTERVAL;
    return true;
  }
}
