/**
 * The boss bar: the boss's name, one segment per phase (the current one
 * draining as it takes damage), the phase name, and what the boss has spent
 * so far. Writes to the DOM only when something changed.
 */
export class BossHud {
  private readonly root: HTMLDivElement;
  private readonly fills: HTMLDivElement[] = [];
  private readonly phaseLabel: HTMLDivElement;
  private readonly spendLabel: HTMLDivElement;
  private shown = '';

  constructor(
    parent: HTMLElement,
    name: string,
    private readonly phaseNames: readonly string[],
  ) {
    this.root = div('boss-hud');
    const title = div('boss-name');
    title.textContent = name;
    const bar = div('boss-bar');
    for (let i = 0; i < phaseNames.length; i++) {
      const segment = div('boss-segment');
      const fill = div('boss-fill');
      segment.append(fill);
      bar.append(segment);
      this.fills.push(fill);
    }
    const meta = div('boss-meta');
    this.phaseLabel = div('boss-phase');
    this.spendLabel = div('boss-spend');
    meta.append(this.phaseLabel, this.spendLabel);
    this.root.append(title, bar, meta);
    parent.append(this.root);
  }

  /** `phase` counts from 1; past the last phase the bar goes away. `health` is 0 → 1 for the current phase. */
  dispose(): void {
    this.root.remove();
  }

  update(phase: number, health: number, spend: number): void {
    const percent = Math.round(health * 1000) / 10;
    const key = `${phase}|${percent}|${spend}`;
    if (key === this.shown) return;
    this.shown = key;
    this.root.hidden = phase > this.phaseNames.length;
    this.fills.forEach((fill, i) => {
      const value = i + 1 < phase ? 0 : i + 1 > phase ? 100 : percent;
      fill.style.width = `${value}%`;
    });
    this.phaseLabel.textContent = `PHASE ${phase}/${this.phaseNames.length} · ${this.phaseNames[phase - 1] ?? ''}`;
    this.spendLabel.textContent = `INTERCEPTOR SPEND $${spend.toLocaleString('en-US')}`;
  }
}

function div(className: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  return el;
}
