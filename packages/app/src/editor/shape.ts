// The shape of a piece of the editor's map, from the pixels its picture shows: what is under the pointer is what is
// seen there, not the rectangle of a picture with empty corners. The same edge the outline follows (outline.ts). Not in
// Valkyrie, whose editor selects nothing on the map.

/** Where a picture can be seen, a byte a pixel, from its top left corner. */
export interface Shape {
  width: number;
  height: number;
  seen: Uint8Array;
}

/** From this alpha on, of 255, a pixel is seen: the middle of the outline's edge. */
const SEEN = 108;

/** The shape in a picture's RGBA pixels, or null when nothing of it is seen: then its rectangle is all there is to press. */
export function shapeOf(pixels: Uint8ClampedArray, width: number, height: number): Shape | null {
  const seen = new Uint8Array(width * height);
  let any = false;
  for (let i = 0; i < seen.length; i++) {
    if (pixels[i * 4 + 3]! < SEEN) continue;
    seen[i] = 1;
    any = true;
  }
  return any ? { width, height, seen } : null;
}

/** Whether the shape is there: u from left to right and v from top to bottom, 0 to 1. */
export function seenAt(shape: Shape, u: number, v: number): boolean {
  if (u < 0 || v < 0 || u > 1 || v > 1) return false;
  const x = Math.min(shape.width - 1, Math.floor(u * shape.width));
  const y = Math.min(shape.height - 1, Math.floor(v * shape.height));
  return shape.seen[y * shape.width + x] === 1;
}

/**
 * Whether a board point is on a piece placed as placeQuad takes it, or within a margin of it, in board units: a small
 * token need not be hit to the pixel.
 */
export function onPiece(shape: Shape, placed: readonly number[], point: { x: number; y: number }, margin: number): boolean {
  const [x, y, rotation, width, height] = placed as [number, number, number, number, number];
  const radians = (rotation * Math.PI) / 180;
  const dx = point.x - x;
  const dy = point.y - y;
  const localX = dx * Math.cos(radians) + dy * Math.sin(radians);
  const localY = -dx * Math.sin(radians) + dy * Math.cos(radians);
  const at = (mx: number, my: number) => seenAt(shape, (localX + mx) / width + 0.5, 0.5 - (localY + my) / height);
  if (at(0, 0)) return true;
  if (margin === 0) return false;
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const mx = Math.cos(angle) * margin;
    const my = Math.sin(angle) * margin;
    if (at(mx, my) || at(mx / 2, my / 2)) return true;
  }
  return false;
}
