// Ported from Valkyrie 4 (Apache-2.0): unity/Assets/Scripts/Quest/PuzzlePipe.cs
import { NewLine, intTryParse, split } from '../platform/CSharp.ts';
import { Random } from '../platform/Random.ts';
import { Puzzle } from './Puzzle.ts';

/** Rotatable grid pipe-connection puzzle from (0,0) West to (size-1,size-1) East. */
export class PuzzlePipe extends Puzzle {
  static readonly N = 1;
  static readonly E = 2;
  static readonly S = 4;
  static readonly W = 8;

  size: number;
  baseMasks: number[];
  rotations: number[];

  constructor(levelOrData: number | Map<string, string>) {
    super();
    if (typeof levelOrData === 'number') {
      const level = levelOrData;
      this.size = level >= 3 ? 4 : 3;
      this.baseMasks = new Array<number>(this.size * this.size).fill(0);
      this.rotations = new Array<number>(this.size * this.size).fill(0);

      let r = 0;
      let c = 0;
      this.baseMasks[0] |= PuzzlePipe.W;
      while (r < this.size - 1 || c < this.size - 1) {
        const goRight = c < this.size - 1 && (r === this.size - 1 || Random.range(0, 2) === 0);
        if (goRight) {
          this.baseMasks[r * this.size + c] |= PuzzlePipe.E;
          c++;
          this.baseMasks[r * this.size + c] |= PuzzlePipe.W;
        } else {
          this.baseMasks[r * this.size + c] |= PuzzlePipe.S;
          r++;
          this.baseMasks[r * this.size + c] |= PuzzlePipe.N;
        }
      }
      this.baseMasks[this.size * this.size - 1] |= PuzzlePipe.E;

      const defaults = [PuzzlePipe.N | PuzzlePipe.S, PuzzlePipe.N | PuzzlePipe.E, PuzzlePipe.N | PuzzlePipe.E | PuzzlePipe.S];
      for (let i = 0; i < this.baseMasks.length; i++) {
        if (this.baseMasks[i] === 0) {
          this.baseMasks[i] = defaults[Random.range(0, defaults.length)]!;
        }
      }

      for (let i = 0; i < this.rotations.length; i++) {
        this.rotations[i] = Random.range(0, 4);
      }
      if (this.solved()) {
        this.rotations[0] = (this.rotations[0]! + 1) % 4;
      }
      return;
    }

    const sizeParsed = intTryParse(levelOrData.get('size') ?? '');
    this.size = sizeParsed.ok && sizeParsed.value > 0 ? sizeParsed.value : 3;
    this.baseMasks = PuzzlePipe.parseIntArray(levelOrData.get('masks') ?? '', this.size * this.size);
    this.rotations = PuzzlePipe.parseIntArray(levelOrData.get('rotations') ?? '', this.size * this.size);
  }

  private static parseIntArray(csv: string, len: number): number[] {
    const arr = new Array<number>(len).fill(0);
    if (csv.length === 0) return arr;
    const parts = split(csv, ',');
    for (let i = 0; i < len && i < parts.length; i++) {
      const parsed = intTryParse(parts[i]!);
      if (parsed.ok) arr[i] = parsed.value;
    }
    return arr;
  }

  getEffectiveMask(r: number, c: number): number {
    const idx = r * this.size + c;
    let m = this.baseMasks[idx] ?? 0;
    const rot = (((this.rotations[idx] ?? 0) % 4) + 4) % 4;
    for (let i = 0; i < rot; i++) {
      let next = 0;
      if ((m & PuzzlePipe.N) !== 0) next |= PuzzlePipe.E;
      if ((m & PuzzlePipe.E) !== 0) next |= PuzzlePipe.S;
      if ((m & PuzzlePipe.S) !== 0) next |= PuzzlePipe.W;
      if ((m & PuzzlePipe.W) !== 0) next |= PuzzlePipe.N;
      m = next;
    }
    return m;
  }

  rotate(r: number, c: number): void {
    const idx = r * this.size + c;
    this.rotations[idx] = ((this.rotations[idx] ?? 0) + 1) % 4;
  }

  getConnectedCells(): boolean[] {
    const visited = new Array<boolean>(this.size * this.size).fill(false);
    if ((this.getEffectiveMask(0, 0) & PuzzlePipe.W) === 0) return visited;

    const q: number[] = [0];
    visited[0] = true;

    while (q.length > 0) {
      const idx = q.shift()!;
      const r = Math.floor(idx / this.size);
      const c = idx % this.size;
      const m = this.getEffectiveMask(r, c);

      if ((m & PuzzlePipe.N) !== 0 && r > 0 && !visited[(r - 1) * this.size + c] && (this.getEffectiveMask(r - 1, c) & PuzzlePipe.S) !== 0) {
        visited[(r - 1) * this.size + c] = true;
        q.push((r - 1) * this.size + c);
      }
      if ((m & PuzzlePipe.S) !== 0 && r < this.size - 1 && !visited[(r + 1) * this.size + c] && (this.getEffectiveMask(r + 1, c) & PuzzlePipe.N) !== 0) {
        visited[(r + 1) * this.size + c] = true;
        q.push((r + 1) * this.size + c);
      }
      if ((m & PuzzlePipe.W) !== 0 && c > 0 && !visited[r * this.size + c - 1] && (this.getEffectiveMask(r, c - 1) & PuzzlePipe.E) !== 0) {
        visited[r * this.size + c - 1] = true;
        q.push(r * this.size + c - 1);
      }
      if ((m & PuzzlePipe.E) !== 0 && c < this.size - 1 && !visited[r * this.size + c + 1] && (this.getEffectiveMask(r, c + 1) & PuzzlePipe.W) !== 0) {
        visited[r * this.size + c + 1] = true;
        q.push(r * this.size + c + 1);
      }
    }
    return visited;
  }

  solved(): boolean {
    const conn = this.getConnectedCells();
    return Boolean(conn[this.size * this.size - 1]) && (this.getEffectiveMask(this.size - 1, this.size - 1) & PuzzlePipe.E) !== 0;
  }

  override toString(id: string): string {
    const nl = NewLine;
    return `[PuzzlePipe${id}]${nl}size=${this.size}${nl}masks=${this.baseMasks.join(',')}${nl}rotations=${this.rotations.join(',')}${nl}`;
  }
}
