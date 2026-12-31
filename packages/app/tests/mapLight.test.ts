// How the editor's map is lit for what is chosen (editor/mapLight.ts).
import { describe, expect, it } from 'vitest';
import { lightOf, type Chosen, type LitPiece } from '../src/editor/mapLight.ts';

const tile = (name: string, x: number, rotation = 0): LitPiece => ({ name, tile: true, x, y: 0, rotation, width: 4, height: 8 });
const token = (name: string, x: number, y = 0): LitPiece => ({ name, tile: false, x, y, rotation: 0, width: 1, height: 1 });
const pieces = [tile('TileA', 0), tile('TileB', 4), token('TokenA', 0, 3), token('TokenB', 4)];
const choose = (name: string, more: Partial<Chosen> = {}): Chosen => ({ name, at: null, adds: [], removes: [], ...more });
const light = (chosen: Chosen, focus: 'off' | 'soft' | 'strong' = 'soft', of = pieces) => Object.fromEntries(lightOf(of, chosen, focus, 0.3).alpha);

describe('lightOf', () => {
  it('lights everything when nothing of the map is chosen', () => {
    expect(light(choose(''))).toEqual({ TileA: 1, TileB: 1, TokenA: 1, TokenB: 1 });
    expect(light(choose('EventX', { adds: ['TokenGone'] }), 'strong')).toEqual({ TileA: 1, TileB: 1, TokenA: 1, TokenB: 1 });
  });

  it('keeps what lies on the chosen tile lit, turned or not', () => {
    expect(light(choose('TileA', { at: { x: 0, y: 0 } }))).toEqual({ TileA: 1, TileB: 0.62, TokenA: 1, TokenB: 0.62 });
    // Turned a quarter it reaches the other's token, and no longer its own
    expect(light(choose('TileA'), 'soft', [tile('TileA', 0, 90), token('TokenA', 0, 3), token('TokenB', 4)])).toEqual({ TileA: 1, TokenA: 0.62, TokenB: 1 });
  });

  it('darkens the tile under the chosen thing less than the rest', () => {
    expect(light(choose('TokenA', { at: { x: 0, y: 3 } }))).toEqual({ TileA: 0.85, TileB: 0.62, TokenA: 1, TokenB: 0.62 });
    // A monster place has no piece, only its place
    expect(light(choose('MPlaceX', { at: { x: 4, y: 1 } }))).toEqual({ TileA: 0.62, TileB: 0.85, TokenA: 0.62, TokenB: 0.62 });
  });

  it('lights what an event adds and removes, and says which', () => {
    const chosen = choose('EventX', { adds: ['TileB', 'EventY'], removes: ['TokenA'] });
    expect(light(chosen)).toEqual({ TileA: 0.85, TileB: 1, TokenA: 1, TokenB: 0.62 });
    expect([...lightOf(pieces, chosen, 'soft', 0.3).marks]).toEqual([['TokenA', 'removed'], ['TileB', 'added']]);
  });

  it('goes as dark as Valkyrie, or not at all, and marks the same', () => {
    expect(light(choose('TokenA'), 'strong')).toEqual({ TileA: 0.65, TileB: 0.3, TokenA: 1, TokenB: 0.3 });
    const off = lightOf(pieces, choose('TokenA'), 'off', 0.3);
    expect([...off.alpha.values()]).toEqual([1, 1, 1, 1]);
    expect([...off.marks]).toEqual([['TokenA', 'chosen']]);
  });
});
