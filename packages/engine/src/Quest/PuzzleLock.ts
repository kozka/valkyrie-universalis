// Ported from Valkyrie 4 (Apache-2.0): unity/Assets/Scripts/Quest/PuzzleLock.cs
import { NewLine, boolTryParse, intTryParse, split } from '../platform/CSharp.ts';
import { Puzzle } from './Puzzle.ts';

export interface LockBlock {
  x: number;
  y: number;
  len: number;
  horizontal: boolean;
}

/** 6x6 Klotski / sliding-block lock puzzle where block 0 (key) must reach x=4 on row 2. */
export class PuzzleLock extends Puzzle {
  static readonly GridSize = 6;
  static readonly ExitRow = 2;

  blocks: LockBlock[] = [];

  constructor(levelOrData: number | Map<string, string>) {
    super();
    if (typeof levelOrData === 'number') {
      const level = levelOrData;
      this.blocks.push({ x: 0, y: PuzzleLock.ExitRow, len: 2, horizontal: true });
      this.blocks.push({ x: 2, y: 1, len: 2, horizontal: false });
      this.blocks.push({ x: 3, y: 0, len: 3, horizontal: false });
      if (level >= 2) {
        this.blocks.push({ x: 2, y: 3, len: 2, horizontal: true });
        this.blocks.push({ x: 4, y: 2, len: 2, horizontal: false });
      }
      if (level >= 3) {
        this.blocks.push({ x: 0, y: 0, len: 2, horizontal: false });
        this.blocks.push({ x: 3, y: 4, len: 3, horizontal: true });
      }
      return;
    }

    const raw = levelOrData.get('blocks') ?? '';
    if (raw.length > 0) {
      for (const item of split(raw, ';')) {
        const p = split(item, ',');
        if (p.length === 4) {
          const x = intTryParse(p[0]!);
          const y = intTryParse(p[1]!);
          const len = intTryParse(p[2]!);
          const horiz = boolTryParse(p[3]!);
          if (x.ok && y.ok && len.ok && horiz.ok) {
            this.blocks.push({ x: x.value, y: y.value, len: len.value, horizontal: horiz.value });
          }
        }
      }
    }
    if (this.blocks.length === 0) {
      this.blocks.push({ x: 0, y: PuzzleLock.ExitRow, len: 2, horizontal: true });
    }
  }

  canMove(index: number, delta: number): boolean {
    if (index < 0 || index >= this.blocks.length || (delta !== -1 && delta !== 1)) return false;
    const b = this.blocks[index]!;
    const nx = b.horizontal ? b.x + delta : b.x;
    const ny = b.horizontal ? b.y : b.y + delta;

    if (nx < 0 || ny < 0) return false;
    if (b.horizontal && nx + b.len > PuzzleLock.GridSize) return false;
    if (!b.horizontal && ny + b.len > PuzzleLock.GridSize) return false;

    for (let i = 0; i < this.blocks.length; i++) {
      if (i === index) continue;
      if (PuzzleLock.overlaps(nx, ny, b.len, b.horizontal, this.blocks[i]!)) return false;
    }
    return true;
  }

  moveBlock(index: number, delta: number): boolean {
    if (!this.canMove(index, delta)) return false;
    const b = this.blocks[index]!;
    if (b.horizontal) b.x += delta;
    else b.y += delta;
    return true;
  }

  private static overlaps(ax: number, ay: number, alen: number, aHoriz: boolean, b: LockBlock): boolean {
    for (let i = 0; i < alen; i++) {
      const cx = aHoriz ? ax + i : ax;
      const cy = aHoriz ? ay : ay + i;
      for (let j = 0; j < b.len; j++) {
        const bx = b.horizontal ? b.x + j : b.x;
        const by = b.horizontal ? b.y : b.y + j;
        if (cx === bx && cy === by) return true;
      }
    }
    return false;
  }

  solved(): boolean {
    return this.blocks.length > 0 && this.blocks[0]!.x >= PuzzleLock.GridSize - this.blocks[0]!.len && this.blocks[0]!.y === PuzzleLock.ExitRow;
  }

  override toString(id: string): string {
    const nl = NewLine;
    const parts = this.blocks.map((b) => `${b.x},${b.y},${b.len},${b.horizontal ? 'True' : 'False'}`);
    return `[PuzzleLock${id}]${nl}blocks=${parts.join(';')}${nl}`;
  }
}
