import { type Camera, PCFShadowMap, type Scene, WebGLRenderer } from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';

/** Outline thickness and color shared by every mesh (Design Doc §6: thick outlines). */
const OUTLINE_THICKNESS = 0.007;
const OUTLINE_COLOR: [number, number, number] = [0.07, 0.05, 0.07];

/** Owns the WebGL context and draws scenes with the cel-shaded outline pass. */
export class GameRenderer {
  readonly webgl: WebGLRenderer;
  private readonly outline: OutlineEffect;

  constructor(canvas: HTMLCanvasElement) {
    this.webgl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.webgl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = PCFShadowMap;
    this.outline = new OutlineEffect(this.webgl, {
      defaultThickness: OUTLINE_THICKNESS,
      defaultColor: OUTLINE_COLOR,
    });
  }

  /** Resizes the drawing buffer; the canvas element itself is sized by CSS. */
  setSize(width: number, height: number): void {
    this.webgl.setSize(width, height, false);
  }

  render(scene: Scene, camera: Camera): void {
    this.outline.render(scene, camera);
  }
}
