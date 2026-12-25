// Ported from Valkyrie 4 (Apache-2.0): unity/Assets/Scripts/Quest/PuzzleRotate.cs
import { NewLine, boolTryParse, intTryParse, split } from '../platform/CSharp.ts';
import { Random } from '../platform/Random.ts';
import { Puzzle } from './Puzzle.ts';

/** Rotating-dial alignment puzzle where all dials must align to 0. */
export class PuzzleRotate extends Puzzle {
  dialCount: number;
  segments: number;
  linked: boolean;
  positions: number[];

  constructor(levelOrData: number | Map<string, string>, altLevel = 0) {
    super();
    if (typeof levelOrData === 'number') {
      const level = levelOrData;
      this.dialCount = Math.max(3, Math.min(6, level + 2));
      this.segments = Math.max(4, Math.min(8, altLevel > 0 ? altLevel : 4));
      this.linked = level >= 3;
      this.positions = new Array<number>(this.dialCount).fill(0);

      for (let s = 0; s < this.dialCount * 2; s++) {
        this.rotateDial(Random.range(0, this.dialCount));
      }
      if (this.solved()) {
        this.rotateDial(0);
      }
      return;
    }

    const d = intTryParse(levelOrData.get('dials') ?? '');
    const s = intTryParse(levelOrData.get('segments') ?? '');
    const l = boolTryParse(levelOrData.get('linked') ?? '');
    this.dialCount = d.ok && d.value > 0 ? d.value : 3;
    this.segments = s.ok && s.value > 0 ? s.value : 4;
    this.linked = l.ok ? l.value : false;
    this.positions = new Array<number>(this.dialCount).fill(0);
    const p = levelOrData.get('positions') ?? '';
    if (p.length > 0) {
      const parts = split(p, ',');
      for (let i = 0; i < this.dialCount && i < parts.length; i++) {
        const val = intTryParse(parts[i]!);
        if (val.ok) this.positions[i] = val.value;
      }
    }
  }

  rotateDial(index: number): void {
    if (index < 0 || index >= this.dialCount) return;
    this.positions[index] = ((this.positions[index] ?? 0) + 1) % this.segments;
    if (this.linked) {
      const next = (index + 1) % this.dialCount;
      this.positions[next] = ((this.positions[next] ?? 0) + 1) % this.segments;
    }
  }

  solved(): boolean {
    for (let i = 0; i < this.dialCount; i++) {
      if (this.positions[i] !== 0) return false;
    }
    return true;
  }

  override toString(id: string): string {
    const nl = NewLine;
    return `[PuzzleRotate${id}]${nl}dials=${this.dialCount}${nl}segments=${this.segments}${nl}linked=${this.linked ? 'True' : 'False'}${nl}positions=${this.positions.join(',')}${nl}`;
  }
}
