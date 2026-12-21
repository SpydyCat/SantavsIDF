const SNOWFLAKES = 70;

/** The title screen's night sky: a dark gradient, a faint glow on the horizon and falling snow. Pure CSS. */
export class TitleBackdrop {
  private readonly root: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'title-backdrop';
    for (let i = 0; i < SNOWFLAKES; i++) this.root.append(snowflake());
    parent.append(this.root);
  }

  dispose(): void {
    this.root.remove();
  }
}

function snowflake(): HTMLSpanElement {
  const flake = document.createElement('span');
  flake.className = 'snowflake';
  const size = 2 + Math.random() * 4;
  const duration = 7 + Math.random() * 9;
  flake.style.left = `${Math.random() * 100}%`;
  flake.style.width = `${size}px`;
  flake.style.height = `${size}px`;
  flake.style.opacity = (0.35 + Math.random() * 0.55).toFixed(2);
  flake.style.animationDuration = `${duration.toFixed(1)}s`;
  // A negative delay starts each flake partway down, so the screen is not empty at first.
  flake.style.animationDelay = `${(-Math.random() * duration).toFixed(1)}s`;
  return flake;
}
