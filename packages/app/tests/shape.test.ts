// What is under the pointer on the editor's map: what is seen of a piece, turned as it is, not its picture's rectangle.
import { describe, expect, it } from 'vitest';
import { onPiece, shapeOf } from '../src/editor/shape.ts';

/** A picture of 4 × 2 squares: an L, seen on the whole left and along the bottom. */
function ell() {
  const pixels = new Uint8ClampedArray(4 * 2 * 4);
  for (const [x, y] of [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1]] as const) pixels[(y * 4 + x) * 4 + 3] = 255;
  return shapeOf(pixels, 4, 2)!;
}

describe('the shape of a piece', () => {
  it('is what is seen of it, not its rectangle', () => {
    const placed = [10, 5, 0, 4, 2];
    expect(onPiece(ell(), placed, { x: 8.5, y: 5.5 }, 0)).toBe(true);
    expect(onPiece(ell(), placed, { x: 11.5, y: 4.5 }, 0)).toBe(true);
    expect(onPiece(ell(), placed, { x: 11.5, y: 5.5 }, 0)).toBe(false);
    expect(onPiece(ell(), placed, { x: 14, y: 4.5 }, 0)).toBe(false);
  });

  it('turns with the piece', () => {
    // A quarter turn to the left: its left is at the bottom and its bottom at the right
    const placed = [0, 0, 90, 4, 2];
    expect(onPiece(ell(), placed, { x: 0.5, y: 1.5 }, 0)).toBe(true);
    expect(onPiece(ell(), placed, { x: -0.5, y: -1.5 }, 0)).toBe(true);
    expect(onPiece(ell(), placed, { x: -0.5, y: 1.5 }, 0)).toBe(false);
  });

  it('reaches a margin beyond what is seen', () => {
    const placed = [0, 0, 0, 4, 2];
    expect(onPiece(ell(), placed, { x: 1.5, y: 0.2 }, 0)).toBe(false);
    expect(onPiece(ell(), placed, { x: 1.5, y: 0.2 }, 0.3)).toBe(true);
    expect(onPiece(ell(), placed, { x: 1.5, y: 0.8 }, 0.3)).toBe(false);
  });

  it('has none when nothing is seen, as an invisible token', () => {
    expect(shapeOf(new Uint8ClampedArray(16), 2, 2)).toBeNull();
  });
});
