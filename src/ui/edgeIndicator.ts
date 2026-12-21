/**
 * Where an indicator for an off-screen point goes: on the screen border,
 * pulled in by `inset` (normalized device units), on the line from the
 * screen center toward the point. Returns null when the point is on screen.
 * Coordinates are normalized device coordinates: x right, y up, ±1 at the edges.
 */
export function edgeIndicator(ndcX: number, ndcY: number, inset: number): { x: number; y: number } | null {
  const reach = Math.max(Math.abs(ndcX), Math.abs(ndcY));
  if (reach <= 1) return null;
  const s = (1 - inset) / reach;
  return { x: ndcX * s, y: ndcY * s };
}

/** Normalized device coordinates to CSS pixels (y down). */
export function ndcToPixels(x: number, y: number, width: number, height: number): { x: number; y: number } {
  return { x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height };
}
