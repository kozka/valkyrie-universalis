import { describe, expect, it } from 'vitest';
import { alphabetical } from '../src/editor/alphabetical.ts';

describe('alphabetical', () => {
  it('orders by what is read, numbers by their value, with none and the new ones first as they come', () => {
    const values = ['Event10', 'audioB', 'Event2', '{NEW:Tile}', 'AudioA', '', '{NEW:Door}'];
    expect(alphabetical(values, (v) => v)).toEqual(['{NEW:Tile}', '', '{NEW:Door}', 'AudioA', 'audioB', 'Event2', 'Event10']);
    expect(alphabetical(['red', 'blue'], (v) => v, (v) => (v === 'red' ? 'Colorado' : 'Marino'))).toEqual(['red', 'blue']);
    expect(alphabetical(['{will}', '{agility}'], (v) => v)).toEqual(['{agility}', '{will}']);
  });
});
