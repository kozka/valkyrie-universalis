import { describe, expect, it } from 'vitest';
import {
  Application,
  ContentData,
  Directory,
  EditorComponentItem,
  EventManager,
  File,
  Game,
  HeadlessUI,
  LocalizationRead,
  Path,
  PuzzleLock,
  PuzzleLockWindow,
  PuzzlePipe,
  PuzzlePipeWindow,
  PuzzleRotate,
  PuzzleRotateWindow,
  Quest,
  QuestData,
  Random,
  TileSideData,
  VirtualFileSystem,
  setFileSystem,
} from '../src/index.ts';


function setupV4QuestEnvironment(): { game: Game; ui: HeadlessUI; questDir: string } {
  setFileSystem(new VirtualFileSystem());
  Application.applicationDataPath = '/AppData';
  Application.temporaryCachePath = '/Temp';
  Application.streamingAssetsPath = '/StreamingAssets';
  Directory.createDirectory('/AppData/Valkyrie/Content');
  Directory.createDirectory('/Temp/Valkyrie');
  Directory.createDirectory('/StreamingAssets/content');
  Directory.createDirectory('/StreamingAssets/Resources');
  LocalizationRead.dicts.clear();
  ContentData.textureCache = null;

  const game = new Game();
  game.version = '1.0.0';
  game.gameType.typeName = () => 'D2E';
  game.cd = new ContentData('/AppData/Valkyrie/Content');
  const ui = new HeadlessUI();
  game.ui = ui;
  Game.game = game;

  const questDir = '/AppData/Valkyrie/TestQuest';
  Directory.createDirectory(questDir);
  File.writeAllText(
    Path.combine(questDir, 'quest.ini'),
    '[Quest]\nformat=21\ntype=D2E\ndefaultlanguage=English\nminhero=1\nmaxhero=4\n\n[QuestText]\nLocalization.English.txt\n\n[QuestData]\nevents.ini\n',
  );
  File.writeAllText(
    Path.combine(questDir, 'Localization.English.txt'),
    '.,English\nquest.name,Test Quest\nEventPuzzle.text,Solve\nEventPuzzle.button1,Finish\n',
  );
  File.writeAllText(
    Path.combine(questDir, 'events.ini'),
    '[EventPuzzle]\ntrigger=EventPuzzle\nbuttons=1\n',
  );

  game.currentQuest = new Quest(new QuestData.Quest(questDir));
  return { game, ui, questDir };
}

function makeV4PuzzleEvent(
  name: string,
  props: Partial<{
    puzzleClass: string;
    puzzleLevel: number;
    puzzleAltLevel: number;
    puzzleSolution: string;
    imageType: string;
    fadeSpeed: string;
  }> = {},
): EventManager.Event {
  const qd = Game.get().currentQuest!.qd;
  const qp = new QuestData.Puzzle(name, new Map([['buttons', '1']]), 'puzzles.ini');
  qp.puzzleClass = props.puzzleClass ?? 'code';
  qp.puzzleLevel = props.puzzleLevel ?? 3;
  qp.puzzleAltLevel = props.puzzleAltLevel ?? 3;
  qp.puzzleSolution = props.puzzleSolution ?? '';
  qp.imageType = props.imageType ?? '';
  qp.fadeSpeed = props.fadeSpeed ?? '';
  qd.components.set(name, qp);

  const ev = new EventManager.Event(name);
  Game.get().currentQuest!.eManager.currentEvent = ev;
  return ev;
}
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

describe('Valkyrie 4 puzzle coverage', () => {
  describe('PuzzleLock', () => {
    it.each([
      [1, 3],
      [2, 5],
      [3, 7],
    ])('generates level %i with %i blocks', (level, expectedCount) => {
      expect(new PuzzleLock(level).blocks.length).toBe(expectedCount);
    });

    it('starts unsolved for generated levels', () => {
      expect(new PuzzleLock(1).solved()).toBe(false);
    });

    it.each([
      ['empty blocks', ''],
      ['invalid blocks', 'bad;1,2,3'],
    ])('falls back to default key block on %s', (_label, blocks) => {
      const lock = new PuzzleLock(new Map([['blocks', blocks]]));
      expect(lock.blocks).toEqual([{ x: 0, y: 2, len: 2, horizontal: true }]);
    });

    it.each([
      [-1, 1],
      [99, 1],
      [0, 0],
      [0, 2],
      [0, -1],
      [0, 1],
    ])('disallows invalid or blocked move (%i, %i)', (idx, dir) => {
      const lock = new PuzzleLock(new Map([['blocks', '0,2,2,True;2,2,2,False;5,4,2,False;4,5,2,True']]));
      expect(lock.canMove(idx, dir)).toBe(false);
    });

    it('returns false from moveBlock when blocked', () => {
      const lock = new PuzzleLock(new Map([['blocks', '0,2,2,True;2,2,2,False']]));
      expect(lock.moveBlock(0, 1)).toBe(false);
    });

    it('moves vertical block up until top boundary', () => {
      const lock = new PuzzleLock(new Map([['blocks', '0,2,2,True;2,2,2,False']]));
      lock.moveBlock(1, -1);
      lock.moveBlock(1, -1);
      expect(lock.canMove(1, -1)).toBe(false);
    });

    it('blocks vertical block at bottom boundary', () => {
      const lock = new PuzzleLock(new Map([['blocks', '0,2,2,True;5,4,2,False']]));
      expect(lock.canMove(1, 1)).toBe(false);
    });

    it('blocks horizontal block at right boundary', () => {
      const lock = new PuzzleLock(new Map([['blocks', '0,2,2,True;4,5,2,True']]));
      expect(lock.canMove(1, 1)).toBe(false);
    });

    it('marks puzzle solved when key block reaches exit x=4', () => {
      const lock = new PuzzleLock(new Map([['blocks', '0,2,2,True']]));
      for (let i = 0; i < 4; i++) lock.moveBlock(0, 1);
      expect(lock.solved()).toBe(true);
    });

    it('serializes section header and block positions', () => {
      const lock = new PuzzleLock(new Map([['blocks', '0,2,2,True']]));
      for (let i = 0; i < 4; i++) lock.moveBlock(0, 1);
      expect(lock.toString('1')).toMatch(/\[PuzzleLock1\][\s\S]*blocks=4,2,2,True/);
    });
  });

  describe('PuzzleLockWindow', () => {
    it('creates a PuzzleLock instance', () => {
      setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzLock', { puzzleClass: 'lock', puzzleLevel: 1 });
      expect(new PuzzleLockWindow(ev).puzzle).toBeInstanceOf(PuzzleLock);
    });

    it('updates block position on valid moveBlock', () => {
      setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzLock', { puzzleClass: 'lock', puzzleLevel: 1 });
      const win = new PuzzleLockWindow(ev);
      win.moveBlock(0, -1);
      win.moveBlock(1, -1);
      win.moveBlock(0, 1);
      expect(win.puzzle.blocks[0]!.x).toBe(1);
    });

    it('restores initial block position on reset', () => {
      setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzLock', { puzzleClass: 'lock', puzzleLevel: 1 });
      const win = new PuzzleLockWindow(ev);
      win.moveBlock(1, -1);
      win.moveBlock(0, 1);
      win.reset();
      expect(win.puzzle.blocks[0]!.x).toBe(0);
    });

    it('persists puzzle in quest.puzzle on close and restores on reopen', () => {
      const { game } = setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzLock', { puzzleClass: 'lock', puzzleLevel: 1 });
      const win = new PuzzleLockWindow(ev);
      win.close();
      game.currentQuest!.eManager.currentEvent = ev;
      expect(new PuzzleLockWindow(ev).puzzle).toBe(win.puzzle);
    });

    it('removes puzzle from quest.puzzle on finished', () => {
      const { game } = setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzLock', { puzzleClass: 'lock', puzzleLevel: 1 });
      const win = new PuzzleLockWindow(ev);
      win.close();
      game.currentQuest!.eManager.currentEvent = ev;
      win.finished();
      expect(game.currentQuest!.puzzle.has('PuzLock')).toBe(false);
    });
  });

  describe('PuzzleRotate', () => {
    it('generates level 1 with 3 unlinked 4-segment dials and unsolved state across seeds', () => {
      const allUnsolved = Array.from({ length: 20 }, (_, i) => {
        Random.initState(i + 1);
        const r = new PuzzleRotate(1, 0);
        return r.dialCount === 3 && r.segments === 4 && !r.linked && !r.solved();
      }).every(Boolean);
      expect(allUnsolved).toBe(true);
    });

    it('generates unsolved level 2 puzzles across seeds', () => {
      const allUnsolved = Array.from({ length: 1500 }, (_, i) => {
        Random.initState(i + 1);
        return !new PuzzleRotate(2, 4).solved();
      }).every(Boolean);
      expect(allUnsolved).toBe(true);
    });

    it('generates level 3 with 5 linked 6-segment dials', () => {
      expect(new PuzzleRotate(3, 6)).toMatchObject({ dialCount: 5, segments: 6, linked: true });
    });

    it('serializes linked=False for empty map', () => {
      expect(new PuzzleRotate(new Map()).toString('0')).toContain('linked=False');
    });

    it('falls back to default dimensions and solved=true for zero/non-numeric map', () => {
      const defMap = new PuzzleRotate(new Map([['dials', '0'], ['segments', '0'], ['positions', 'abc,0,0']]));
      expect({ dialCount: defMap.dialCount, segments: defMap.segments, solved: defMap.solved() }).toEqual({
        dialCount: 3,
        segments: 4,
        solved: true,
      });
    });

    it('solves linked dials on rotateDial and ignores out-of-range indices', () => {
      const custom = new PuzzleRotate(
        new Map([
          ['dials', '3'],
          ['segments', '4'],
          ['linked', 'True'],
          ['positions', '3,3,0'],
        ]),
      );
      custom.rotateDial(-1);
      custom.rotateDial(99);
      custom.rotateDial(0);
      expect(custom.solved()).toBe(true);
    });

    it('serializes state with toString', () => {
      const custom = new PuzzleRotate(
        new Map([
          ['dials', '3'],
          ['segments', '4'],
          ['linked', 'True'],
          ['positions', '3,3,0'],
        ]),
      );
      custom.rotateDial(0);
      expect(custom.toString('2')).toMatch(/\[PuzzleRotate2\][\s\S]*linked=True[\s\S]*positions=0,0,0/);
    });
  });

  describe('PuzzleRotateWindow', () => {
    it('advances dial position modulo segments on rotateDial', () => {
      setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzRot', { puzzleClass: 'rotate', puzzleLevel: 1, puzzleAltLevel: 4 });
      const win = new PuzzleRotateWindow(ev);
      const before = win.puzzle.positions[0]!;
      win.rotateDial(0);
      expect(win.puzzle.positions[0]).toBe((before + 1) % win.puzzle.segments);
    });

    it('persists puzzle on close and restores on reopen', () => {
      const { game } = setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzRot', { puzzleClass: 'rotate', puzzleLevel: 1, puzzleAltLevel: 4 });
      const win = new PuzzleRotateWindow(ev);
      win.close();
      game.currentQuest!.eManager.currentEvent = ev;
      expect(new PuzzleRotateWindow(ev).puzzle).toBe(win.puzzle);
    });

    it('removes puzzle from quest.puzzle on finished', () => {
      const { game } = setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzRot', { puzzleClass: 'rotate', puzzleLevel: 1, puzzleAltLevel: 4 });
      const win = new PuzzleRotateWindow(ev);
      win.close();
      game.currentQuest!.eManager.currentEvent = ev;
      win.finished();
      expect(game.currentQuest!.puzzle.has('PuzRot')).toBe(false);
    });
  });

  describe('PuzzlePipe', () => {
    it('generates unsolved 3x3 puzzles for level 1 across seeds', () => {
      const allValid = Array.from({ length: 8 }, (_, i) => {
        Random.initState(i + 1);
        const p = new PuzzlePipe(1);
        return p.size === 3 && !p.solved();
      }).every(Boolean);
      expect(allValid).toBe(true);
    });

    it('generates 4x4 puzzle for level 3', () => {
      expect(new PuzzlePipe(3).size).toBe(4);
    });

    it('defaults empty map to 3x3 unsolved puzzle', () => {
      const emptyPipe = new PuzzlePipe(new Map());
      expect({ size: emptyPipe.size, solved: emptyPipe.solved() }).toEqual({ size: 3, solved: false });
    });

    it('solves pipe puzzle when rotating misaligned cell', () => {
      const pipe = new PuzzlePipe(
        new Map([
          ['size', '2'],
          ['masks', `${PuzzlePipe.W | PuzzlePipe.E},${PuzzlePipe.W | PuzzlePipe.S},${PuzzlePipe.S | PuzzlePipe.E},${PuzzlePipe.N | PuzzlePipe.E}`],
          ['rotations', '0,0,0,3'],
        ]),
      );
      pipe.rotate(1, 1);
      expect(pipe.solved()).toBe(true);
    });

    it('normalizes negative rotation in getEffectiveMask', () => {
      const single = new PuzzlePipe(new Map([['size', '1'], ['masks', String(PuzzlePipe.N | PuzzlePipe.E)], ['rotations', '-1']]));
      expect(single.getEffectiveMask(0, 0)).toBe(PuzzlePipe.W | PuzzlePipe.N);
    });

    it('computes connected cells across N/S/E/W BFS traversal', () => {
      const snake = new PuzzlePipe(
        new Map([
          ['size', '2'],
          [
            'masks',
            [
              PuzzlePipe.W | PuzzlePipe.S,
              PuzzlePipe.S | PuzzlePipe.E,
              PuzzlePipe.N | PuzzlePipe.E,
              PuzzlePipe.W | PuzzlePipe.N,
            ].join(','),
          ],
          ['rotations', '0,0,0,0'],
        ]),
      );
      expect(snake.getConnectedCells()).toEqual([true, true, true, true]);
    });

    it('serializes section header in toString', () => {
      const snake = new PuzzlePipe(new Map([['size', '1'], ['masks', String(PuzzlePipe.W | PuzzlePipe.E)], ['rotations', '0']]));
      expect(snake.toString('3')).toContain('[PuzzlePipe3]');
    });
  });

  describe('PuzzlePipeWindow', () => {
    it('advances cell rotation modulo 4 on rotate', () => {
      setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzPipe', { puzzleClass: 'pipe', puzzleLevel: 1 });
      const win = new PuzzlePipeWindow(ev);
      const prevRot = win.puzzle.rotations[0]!;
      win.rotate(0, 0);
      expect(win.puzzle.rotations[0]).toBe((prevRot + 1) % 4);
    });

    it('persists puzzle on close and restores on reopen', () => {
      const { game } = setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzPipe', { puzzleClass: 'pipe', puzzleLevel: 1 });
      const win = new PuzzlePipeWindow(ev);
      win.close();
      game.currentQuest!.eManager.currentEvent = ev;
      expect(new PuzzlePipeWindow(ev).puzzle).toBe(win.puzzle);
    });

    it('removes puzzle from quest.puzzle on finished', () => {
      const { game } = setupV4QuestEnvironment();
      const ev = makeV4PuzzleEvent('PuzPipe', { puzzleClass: 'pipe', puzzleLevel: 1 });
      const win = new PuzzlePipeWindow(ev);
      win.close();
      game.currentQuest!.eManager.currentEvent = ev;
      win.finished();
      expect(game.currentQuest!.puzzle.has('PuzPipe')).toBe(false);
    });
  });
});

