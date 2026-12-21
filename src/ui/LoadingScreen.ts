/** Full-screen loading overlay shown while models download. */
export class LoadingScreen {
  private readonly root: HTMLDivElement;
  private readonly fill: HTMLDivElement;
  private readonly status: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'loading';
    const title = document.createElement('div');
    title.className = 'loading-title';
    title.textContent = 'Santa VS the IDF';
    const track = document.createElement('div');
    track.className = 'loading-track';
    this.fill = document.createElement('div');
    this.fill.className = 'loading-fill';
    track.append(this.fill);
    this.status = document.createElement('div');
    this.status.className = 'loading-status';
    this.status.textContent = 'Wrapping presents…';
    this.root.append(title, track, this.status);
    parent.append(this.root);
  }

  setProgress(fraction: number): void {
    this.fill.style.width = `${Math.round(fraction * 100)}%`;
  }

  showError(message: string): void {
    this.status.textContent = message;
    this.root.classList.add('error');
  }

  dispose(): void {
    this.root.remove();
  }
}
