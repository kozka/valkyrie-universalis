// The shape (shape.ts) of the pictures the editor's map draws, read from them the first time the pointer is over each.
import type { Texture } from 'pixi.js';
import { shapeOf, type Shape } from './shape.ts';

/** The longest side of a shape: a pixel is about a twentieth of a square of the biggest tile. */
const LONGEST = 256;

/** Each picture's shape, read once; null when it has none to read. */
const shapes = new WeakMap<Texture, Shape | null>();

/** The shape of a piece's picture, or null for its whole rectangle: a schematic, or a picture that cannot be read. */
export function textureShape(texture: Texture): Shape | null {
  let shape = shapes.get(texture);
  if (shape === undefined) {
    shape = read(texture);
    shapes.set(texture, shape);
  }
  return shape;
}

function read(texture: Texture): Shape | null {
  const picture: unknown = texture.source.resource;
  // A schematic is drawn by the graphics card
  if (!(picture instanceof ImageBitmap)) return null;
  const { x, y, width, height } = texture.frame;
  const scale = Math.min(1, LONGEST / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context === null) return null;
  try {
    context.drawImage(picture, x, y, width, height, 0, 0, canvas.width, canvas.height);
    return shapeOf(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } catch {
    // The bitmap is gone with its board
    return null;
  }
}
