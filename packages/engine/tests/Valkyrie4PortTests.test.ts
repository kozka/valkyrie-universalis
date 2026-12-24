import { describe, expect, it } from 'vitest';
import { EditorComponentItem, PuzzleLock, PuzzlePipe, PuzzleRotate, TileSideData } from '../src/index.ts';

describe('Valkyrie 4 ported puzzles', () => {
  it('PuzzleLock solves when key reaches exit and round-trips via INI data', () => {
    const lock = new PuzzleLock(1);
    expect(lock.solved()).toBe(false);
    expect(lock.blocks.length).toBe(3);

    // Move blocking vertical pieces out of row 2
    expect(lock.moveBlock(1, -1)).toBe(true); // y: 1 -> 0 (wait: len 2 at y=0 occupies 0,1; row 2 is free!)
    expect(lock.moveBlock(2, 1)).toBe(true);
    expect(lock.moveBlock(2, 1)).toBe(true);
    expect(lock.moveBlock(2, 1)).toBe(true); // y: 0 -> 3 (occupies 3,4,5; row 2 is free!)

    for (let i = 0; i < 4; i++) {
      expect(lock.moveBlock(0, 1)).toBe(true);
    }
    expect(lock.solved()).toBe(true);

    const serialized = lock.toString('Test');
    const blocksLine = serialized.split('\n').find((l) => l.startsWith('blocks='))!;
    const restored = new PuzzleLock(new Map([['blocks', blocksLine.slice('blocks='.length).trim()]]));
    expect(restored.solved()).toBe(true);
    expect(restored.blocks.length).toBe(lock.blocks.length);
  });

  it('PuzzlePipe rotates cells and round-trips via INI data', () => {
    const pipe = new PuzzlePipe(1);
    expect(pipe.size).toBe(3);
    expect(pipe.solved()).toBe(false);

    const before = pipe.getEffectiveMask(0, 0);
    pipe.rotate(0, 0);
    pipe.rotate(0, 0);
    pipe.rotate(0, 0);
    pipe.rotate(0, 0);
    expect(pipe.getEffectiveMask(0, 0)).toBe(before);

    const serialized = pipe.toString('Pipe1');
    const lines = new Map(
      serialized
        .split('\n')
        .filter((l) => l.includes('='))
        .map((l) => {
          const idx = l.indexOf('=');
          return [l.slice(0, idx), l.slice(idx + 1).trim()];
        }),
    );
    const restored = new PuzzlePipe(lines);
    expect(restored.size).toBe(3);
    expect(restored.baseMasks).toEqual(pipe.baseMasks);
    expect(restored.rotations).toEqual(pipe.rotations);
  });

  it('PuzzleRotate rotates dials (including linked mode) and round-trips via INI data', () => {
    const rot = new PuzzleRotate(3, 4);
    expect(rot.dialCount).toBe(5);
    expect(rot.segments).toBe(4);
    expect(rot.linked).toBe(true);
    expect(rot.solved()).toBe(false);

    const before0 = rot.positions[0]!;
    const before1 = rot.positions[1]!;
    rot.rotateDial(0);
    expect(rot.positions[0]).toBe((before0 + 1) % 4);
    expect(rot.positions[1]).toBe((before1 + 1) % 4);

    const solvedData = new Map([
      ['dials', '3'],
      ['segments', '4'],
      ['linked', 'False'],
      ['positions', '0,0,0'],
    ]);
    const solved = new PuzzleRotate(solvedData);
    expect(solved.solved()).toBe(true);
  });

  it('TileSideData parses doors and gridSize', () => {
    const side = new TileSideData(
      'TileSideTest',
      new Map([
        ['pps', '100'],
        ['doors', 'N E:1.75'],
        ['size', '7 3.5'],
      ]),
      '/tmp',
    );
    expect(side.doors).toEqual(['N', 'E:1.75']);
    expect(side.getWorldSize(0)).toEqual({ x: 7, y: 3.5 });
    expect(side.getWorldSize(90)).toEqual({ x: 3.5, y: 7 });
  });
  it('TileSideData defaults pxPerSquare to 0 when Game.game is null', () => {
    const prevGame = Game.game;
    Game.game = null;
    try {
      const noPps = new TileSideData('TileSideNoPps', new Map(), '/tmp');
      expect(noPps.pxPerSquare).toBe(0);

      const relPps = new TileSideData('TileSideRelPps', new Map([['pps', '*2']]), '/tmp');
      expect(relPps.pxPerSquare).toBe(0);
    } finally {
      Game.game = prevGame;
    }
  });

  it('EditorComponentItem.countMatchingItems counts required traits and traitpool', async () => {
    const { Game } = await import('../src/Game.ts');
    const prevGame = Game.game;
    const items = [
      { containsTrait: (t: string) => t === 'weapon' || t === 'bladed' },
      { containsTrait: (t: string) => t === 'weapon' || t === 'firearm' },
      { containsTrait: (t: string) => t === 'tome' },
    ];
    Game.game = { cd: { values: () => items } } as unknown as Game;
    try {
      const q1 = new QuestData.QItem('QItemTest1');
      q1.traits = ['weapon'];
      expect(EditorComponentItem.countMatchingItems(q1)).toBe(2);

      q1.traitpool = ['bladed'];
      expect(EditorComponentItem.countMatchingItems(q1)).toBe(1);

      q1.traits = ['impossible'];
      expect(EditorComponentItem.countMatchingItems(q1)).toBe(0);
    } finally {
      Game.game = prevGame;
    }
  });
});

import { Game, QuestData, PuzzleLockWindow, PuzzlePipeWindow, PuzzleRotateWindow } from '../src/index.ts';

describe('Valkyrie 4 puzzle windows and quest tableMat', () => {
  it('QuestData.Quest parses tablemat= from INI', () => {
    const prevGame = Game.game;
    Game.game = null;
    try {
      const q = new QuestData.Quest(
        'test',
        new Map([
          ['format', '21'],
          ['type', 'MoM'],
          ['tablemat', 'velvet'],
        ]),
      );
      expect(q.valid).toBe(true);
      expect(q.tableMat).toBe('velvet');
    } finally {
      Game.game = prevGame;
    }
  });

  it('PuzzleLockWindow, PuzzlePipeWindow, and PuzzleRotateWindow manage state and finish/close', () => {
    let closedCalled = false;
    let endedCalled = false;
    let uiCalls = 0;
    const puzzleMap = new Map();
    const fakeUi = {
      puzzleLockWindow: () => uiCalls++,
      puzzlePipeWindow: () => uiCalls++,
      puzzleRotateWindow: () => uiCalls++,
      destroyTag: () => {},
      findTag: () => false,
    };
    const fakeQuest = {
      puzzle: puzzleMap,
      eManager: {
        currentEvent: {} as unknown,
        triggerEvent: () => {
          closedCalled = true;
        },
        endEvent: () => {
          endedCalled = true;
        },
      },
    };
    const prevGame = Game.game;
    Game.game = { currentQuest: fakeQuest, ui: fakeUi } as unknown as Game;
    try {
      const makeEvent = (cls: string, name: string) =>
        ({
          qEvent: { sectionName: name, puzzleClass: cls, puzzleLevel: 1, puzzleAltLevel: 4 },
          getButtons: () => [{ getLabel: () => ({ translate: () => 'Done' }) }],
        }) as unknown as ConstructorParameters<typeof PuzzleLockWindow>[0];

      const lockWin = new PuzzleLockWindow(makeEvent('lock', 'PuzLock'));
      expect(uiCalls).toBe(1);
      lockWin.moveBlock(1, -1);
      lockWin.reset();
      lockWin.close();
      expect(closedCalled).toBe(true);
      expect(puzzleMap.has('PuzLock')).toBe(true);
      lockWin.finished();
      expect(endedCalled).toBe(true);
      expect(puzzleMap.has('PuzLock')).toBe(false);

      const pipeWin = new PuzzlePipeWindow(makeEvent('pipe', 'PuzPipe'));
      pipeWin.rotate(0, 0);
      pipeWin.close();
      expect(puzzleMap.has('PuzPipe')).toBe(true);
      pipeWin.finished();
      expect(puzzleMap.has('PuzPipe')).toBe(false);

      const rotWin = new PuzzleRotateWindow(makeEvent('rotate', 'PuzRot'));
      rotWin.rotateDial(0);
      rotWin.close();
      expect(puzzleMap.has('PuzRot')).toBe(true);
      rotWin.finished();
      expect(puzzleMap.has('PuzRot')).toBe(false);
    } finally {
      Game.game = prevGame;
    }
  });

  it('EditorComponentItem.countMatchingItems counts required traits and traitpool', async () => {
    const { Game } = await import('../src/Game.ts');
    const prevGame = Game.game;
    const items = [
      { containsTrait: (t: string) => t === 'weapon' || t === 'bladed' },
      { containsTrait: (t: string) => t === 'weapon' || t === 'firearm' },
      { containsTrait: (t: string) => t === 'tome' },
    ];
    Game.game = { cd: { values: () => items } } as unknown as Game;
    try {
      const q1 = new QuestData.QItem('QItemTest1');
      q1.traits = ['weapon'];
      expect(EditorComponentItem.countMatchingItems(q1)).toBe(2);

      q1.traitpool = ['bladed'];
      expect(EditorComponentItem.countMatchingItems(q1)).toBe(1);

      q1.traits = ['impossible'];
      expect(EditorComponentItem.countMatchingItems(q1)).toBe(0);
    } finally {
      Game.game = prevGame;
    }
  });
});
