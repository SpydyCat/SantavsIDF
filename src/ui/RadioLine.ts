/** Seconds a line stays up, and the fade at its end. */
const LIFETIME = 3.5;
const FADE = 0.5;

/**
 * Enemy radio traffic Santa listens in on (a squad calling a drone), shown
 * whether or not the speaker is on screen: it is the warning that a drone is coming.
 */
export class RadioLine {
  private readonly root: HTMLDivElement;
  private readonly text: HTMLSpanElement;
  private age = LIFETIME;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'radio-line';
    const label = document.createElement('span');
    label.className = 'radio-label';
    label.textContent = 'RADIO';
    this.text = document.createElement('span');
    this.root.append(label, this.text);
    this.root.style.opacity = '0';
    parent.append(this.root);
  }

  show(text: string): void {
    this.text.textContent = text;
    this.age = 0;
  }

  update(dt: number): void {
    if (this.age >= LIFETIME) return;
    this.age += dt;
    this.root.style.opacity = String(Math.max(0, Math.min(1, (LIFETIME - this.age) / FADE)));
  }

  /** The line showing, or null (for tests). */
  get current(): string | null {
    return this.age < LIFETIME ? this.text.textContent : null;
  }

  dispose(): void {
    this.root.remove();
  }
}
