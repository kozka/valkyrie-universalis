// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/UnitTests/Editor/PuzzleTests.cs
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Application,
  ContentData,
  Directory,
  EventManager,
  File,
  Game,
  HeadlessUI,
  LocalizationRead,
  Path,
  Puzzle,
  PuzzleCode,
  PuzzleData,
  PuzzleImage,
  PuzzleImageWindow,
  PuzzleSlide,
  PuzzleSlideWindow,
  PuzzleTower,
  PuzzleTowerWindow,
  Quest,
  QuestData,
  QuestListMode,
  Random,
  setFileSystem,
  ValkyrieDebug,
  VirtualFileSystem,
} from '../src/index.ts';

function makePng(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    (width >> 24) & 0xff, (width >> 16) & 0xff, (width >> 8) & 0xff, width & 0xff,
    (height >> 24) & 0xff, (height >> 16) & 0xff, (height >> 8) & 0xff, height & 0xff,
    8, 6, 0, 0, 0, 0, 0, 0, 0,
  ]);
}

function setupQuestEnvironment(): { game: Game; ui: HeadlessUI; questDir: string } {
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

  File.writeAllText(
    '/StreamingAssets/Resources/slidepuzzles.txt',
    [
      '[Slide1]',
      'moves=1',
      'block0=False,1,0,4,2,True',
      'block1=True,0,1,0,0,False',
      '',
      '[Slide2]',
      'moves=2',
      'block0=False,1,0,3,2,True',
      'block1=True,0,1,5,1,False',
      '',
    ].join('\n'),
  );

  const game = new Game();
  game.version = '1.0.0';
  game.gameType.typeName = () => 'D2E';
  game.questsList = { quest_list_mode: QuestListMode.ONLINE } as unknown as Game['questsList'];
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

function makePuzzleEvent(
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

/** Creates a tower state from arrays of disc sizes */
function createTowerState(tower0: number[], tower1: number[], tower2: number[]): number[][] {
  return [[...tower0], [...tower1], [...tower2]];
}

/** Creates a PuzzleTower from a given state using the dictionary constructor */
function createPuzzleTowerFromState(state: number[][]): PuzzleTower {
  const data = new Map<string, string>([['moves', '0']]);

  for (let i = 0; i < state.length; i++) {
    if (state[i]!.length > 0) {
      data.set(i.toString(), state[i]!.join(' '));
    } else {
      data.set(i.toString(), '');
    }
  }

  return new PuzzleTower(data);
}

/**
 * Unit tests for Puzzle classes - PuzzleSlide, PuzzleTower, and PuzzleImage
 * Tests cover pure logic methods avoiding Unity-dependent code paths
 */
describe('PuzzleTests', () => {
  beforeEach(() => {
    // Disable ValkyrieDebug to prevent Unity logging during tests
    ValkyrieDebug.enabled = false;
  });

  afterEach(() => {
    ValkyrieDebug.enabled = true;
  });

  // PuzzleSlide.Block Tests

  it('Block_ConstructFromString_ParsesAllFieldsCorrectly', () => {
    const block = new PuzzleSlide.Block('True,2,1,3,4,False');

    expect(block.rotation).toBe(true);
    expect(block.xlen).toBe(2);
    expect(block.ylen).toBe(1);
    expect(block.xpos).toBe(3);
    expect(block.ypos).toBe(4);
    expect(block.target).toBe(false);
  });

  it('Block_ConstructFromString_TargetBlockParsesCorrectly', () => {
    const block = new PuzzleSlide.Block('False,1,0,0,2,True');

    expect(block.rotation).toBe(false);
    expect(block.xlen).toBe(1);
    expect(block.ylen).toBe(0);
    expect(block.xpos).toBe(0);
    expect(block.ypos).toBe(2);
    expect(block.target).toBe(true);
  });

  it('Block_ToString_ProducesCorrectFormat', () => {
    const block = new PuzzleSlide.Block('True,2,1,3,4,False');

    expect(block.toString()).toBe('True,2,1,3,4,False');
  });

  it('Block_CopyConstructor_CreatesIndependentCopy', () => {
    const original = new PuzzleSlide.Block('True,2,1,3,4,False');

    const copy = new PuzzleSlide.Block(original);
    copy.xpos = 99;

    expect(original.xpos).toBe(3);
    expect(copy.xpos).toBe(99);
    expect(copy.rotation).toBe(original.rotation);
    expect(copy.xlen).toBe(original.xlen);
    expect(copy.ylen).toBe(original.ylen);
  });

  it('Block_Blocks_SingleCell_ReturnsTrueForOverlappingPosition', () => {
    // 1x1 block at position (2, 2)
    const block = new PuzzleSlide.Block('False,0,0,2,2,False');

    expect(block.blocks(2, 2)).toBe(true);
    expect(block.blocks(1, 2)).toBe(false);
    expect(block.blocks(3, 2)).toBe(false);
    expect(block.blocks(2, 1)).toBe(false);
    expect(block.blocks(2, 3)).toBe(false);
  });

  it('Block_Blocks_HorizontalBlock_ReturnsTrueForAllCoveredPositions', () => {
    // 3x1 horizontal block (xlen=2) at position (1, 3)
    const block = new PuzzleSlide.Block('False,2,0,1,3,False');

    expect(block.blocks(1, 3)).toBe(true);
    expect(block.blocks(2, 3)).toBe(true);
    expect(block.blocks(3, 3)).toBe(true);
    expect(block.blocks(0, 3)).toBe(false);
    expect(block.blocks(4, 3)).toBe(false);
    expect(block.blocks(2, 2)).toBe(false);
  });

  it('Block_Blocks_VerticalBlock_ReturnsTrueForAllCoveredPositions', () => {
    // 1x3 vertical block (ylen=2) at position (4, 1)
    const block = new PuzzleSlide.Block('True,0,2,4,1,False');

    expect(block.blocks(4, 1)).toBe(true);
    expect(block.blocks(4, 2)).toBe(true);
    expect(block.blocks(4, 3)).toBe(true);
    expect(block.blocks(4, 0)).toBe(false);
    expect(block.blocks(4, 4)).toBe(false);
    expect(block.blocks(3, 2)).toBe(false);
  });

  it('Block_BlocksOtherBlock_ReturnsTrueWhenOverlapping', () => {
    const block1 = new PuzzleSlide.Block('False,2,0,1,2,False'); // Horizontal at (1,2) spanning to (3,2)
    const block2 = new PuzzleSlide.Block('True,0,2,2,1,False'); // Vertical at (2,1) spanning to (2,3)

    // they overlap at (2,2)
    expect(block1.blocks(block2)).toBe(true);
    expect(block2.blocks(block1)).toBe(true);
  });

  it('Block_BlocksOtherBlock_ReturnsFalseWhenNotOverlapping', () => {
    const block1 = new PuzzleSlide.Block('False,1,0,0,0,False'); // Horizontal at (0,0) to (1,0)
    const block2 = new PuzzleSlide.Block('False,1,0,3,3,False'); // Horizontal at (3,3) to (4,3)

    expect(block1.blocks(block2)).toBe(false);
    expect(block2.blocks(block1)).toBe(false);
  });

  it('Block_BlocksList_ReturnsTrueIfAnyBlockOverlaps', () => {
    const testBlock = new PuzzleSlide.Block('False,1,0,2,2,False'); // At (2,2) to (3,2)
    const blockList = [
      new PuzzleSlide.Block('False,0,0,0,0,False'), // At (0,0)
      new PuzzleSlide.Block('False,0,0,3,2,False'), // At (3,2) - overlaps!
      new PuzzleSlide.Block('False,0,0,5,5,False'), // At (5,5)
    ];

    expect(testBlock.blocks(blockList)).toBe(true);
  });

  it('Block_BlocksList_ReturnsFalseIfNoBlockOverlaps', () => {
    const testBlock = new PuzzleSlide.Block('False,0,0,2,2,False'); // At (2,2)
    const blockList = [
      new PuzzleSlide.Block('False,0,0,0,0,False'), // At (0,0)
      new PuzzleSlide.Block('False,0,0,4,4,False'), // At (4,4)
      new PuzzleSlide.Block('False,0,0,5,5,False'), // At (5,5)
    ];

    expect(testBlock.blocks(blockList)).toBe(false);
  });

  // PuzzleSlide Static Methods Tests

  it('PuzzleSlide_Empty_ReturnsFalseForNegativeCoordinates', () => {
    const emptyState: PuzzleSlide.Block[] = [];

    expect(PuzzleSlide.empty(emptyState, -1, 0)).toBe(false);
    expect(PuzzleSlide.empty(emptyState, 0, -1)).toBe(false);
    expect(PuzzleSlide.empty(emptyState, -1, -1)).toBe(false);
  });

  it('PuzzleSlide_Empty_ReturnsFalseForOutOfBoundsY', () => {
    const emptyState: PuzzleSlide.Block[] = [];

    expect(PuzzleSlide.empty(emptyState, 0, 6)).toBe(false); // y > 5
    expect(PuzzleSlide.empty(emptyState, 0, 5)).toBe(true); // y = 5 is valid
  });

  it('PuzzleSlide_Empty_AllowsExitOnlyOnRow2', () => {
    const emptyState: PuzzleSlide.Block[] = [];

    // x > 5 only allowed when y == 2 (exit row)
    expect(PuzzleSlide.empty(emptyState, 6, 0)).toBe(false); // y != 2
    expect(PuzzleSlide.empty(emptyState, 6, 1)).toBe(false); // y != 2
    expect(PuzzleSlide.empty(emptyState, 6, 2)).toBe(true); // y == 2, exit allowed
    expect(PuzzleSlide.empty(emptyState, 7, 2)).toBe(true); // y == 2, still in exit
    expect(PuzzleSlide.empty(emptyState, 8, 2)).toBe(false); // x > 7, beyond exit
    expect(PuzzleSlide.empty(emptyState, 6, 3)).toBe(false); // y != 2
  });

  it('PuzzleSlide_Empty_ReturnsFalseWhenBlockOccupiesPosition', () => {
    const state = [
      new PuzzleSlide.Block('False,1,0,2,2,True'), // Block at (2,2) to (3,2)
    ];

    expect(PuzzleSlide.empty(state, 2, 2)).toBe(false);
    expect(PuzzleSlide.empty(state, 3, 2)).toBe(false);
    expect(PuzzleSlide.empty(state, 1, 2)).toBe(true);
    expect(PuzzleSlide.empty(state, 4, 2)).toBe(true);
  });

  it('PuzzleSlide_HardCodedPuzzle_ReturnsValidPuzzleData', () => {
    const puzzleData = PuzzleSlide.hardCodedPuzzle();

    expect(puzzleData).not.toBeNullable();
    expect(puzzleData.has('moves')).toBe(true);
    expect(puzzleData.has('block0')).toBe(true);
    expect(puzzleData.get('moves')).toBe('0');
    expect(puzzleData.get('block0')).toBe('False,1,0,0,2,True'); // Target block
  });

  // PuzzleSlide Instance Tests

  it('PuzzleSlide_Loadpuzzle_LoadsBlocksAndMoves', () => {
    const data = new Map([
      ['moves', '5'],
      ['block0', 'False,1,0,0,2,True'],
      ['block1', 'True,0,1,3,0,False'],
    ]);

    const puzzle = new PuzzleSlide(data);

    expect(puzzle.moves).toBe(5);
    expect(puzzle.puzzle.length).toBe(2);
  });

  it('PuzzleSlide_Solved_ReturnsTrueWhenTargetAtExit', () => {
    // Target block at x=6 (exit position)
    const data = new Map([
      ['moves', '0'],
      ['block0', 'False,1,0,6,2,True'], // Target at exit
    ]);

    const puzzle = new PuzzleSlide(data);

    expect(puzzle.solved()).toBe(true);
  });

  it('PuzzleSlide_Solved_ReturnsFalseWhenTargetNotAtExit', () => {
    // Target block not at exit
    const data = new Map([
      ['moves', '0'],
      ['block0', 'False,1,0,0,2,True'], // Target at x=0
    ]);

    const puzzle = new PuzzleSlide(data);

    expect(puzzle.solved()).toBe(false);
  });

  it('PuzzleSlide_ToString_ProducesValidSaveFormat', () => {
    const data = new Map([
      ['moves', '3'],
      ['block0', 'False,1,0,0,2,True'],
    ]);
    const puzzle = new PuzzleSlide(data);

    const result = puzzle.toString('TestPuzzle');

    expect(result).toContain('[PuzzleSlideTestPuzzle]');
    expect(result).toContain('moves=3');
    expect(result).toContain('block0=');
  });

  // PuzzleTower Tests

  it('PuzzleTower_MoveOK_ReturnsFalseForInvalidFromTower', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([3, 2, 1], [], []));

    expect(puzzle.moveOK(-1, 1)).toBe(false);
    expect(puzzle.moveOK(3, 1)).toBe(false);
    expect(puzzle.moveOK(10, 1)).toBe(false);
  });

  it('PuzzleTower_MoveOK_ReturnsFalseForInvalidToTower', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([3, 2, 1], [], []));

    expect(puzzle.moveOK(0, -1)).toBe(false);
    expect(puzzle.moveOK(0, 3)).toBe(false);
    expect(puzzle.moveOK(0, 10)).toBe(false);
  });

  it('PuzzleTower_MoveOK_ReturnsFalseForEmptyFromTower', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([], [3, 2, 1], []));

    expect(puzzle.moveOK(0, 1)).toBe(false); // Tower 0 is empty
  });

  it('PuzzleTower_MoveOK_ReturnsTrueForMoveToEmptyTower', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([3, 2, 1], [], []));

    expect(puzzle.moveOK(0, 1)).toBe(true); // Move from tower with discs to empty tower
    expect(puzzle.moveOK(0, 2)).toBe(true);
  });

  it('PuzzleTower_MoveOK_ReturnsTrueForSmallerOntoLarger', () => {
    // Tower 0 has disc 1 (small), Tower 1 has disc 3 (large)
    const puzzle = createPuzzleTowerFromState(createTowerState([1], [3], []));

    expect(puzzle.moveOK(0, 1)).toBe(true); // Small (1) onto large (3)
  });

  it('PuzzleTower_MoveOK_ReturnsFalseForLargerOntoSmaller', () => {
    // Tower 0 has disc 3 (large), Tower 1 has disc 1 (small)
    const puzzle = createPuzzleTowerFromState(createTowerState([3], [1], []));

    expect(puzzle.moveOK(0, 1)).toBe(false); // Large (3) onto small (1)
  });

  it('PuzzleTower_Move_MovesDiscCorrectly', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([3, 2, 1], [], []));

    puzzle.move(0, 1);

    expect(puzzle.puzzle[0]!.length).toBe(2);
    expect(puzzle.puzzle[1]!.length).toBe(1);
    expect(puzzle.puzzle[1]![0]).toBe(1); // Disc 1 moved to tower 1
  });

  it('PuzzleTower_Move_DoesNothingForInvalidMove', () => {
    // Tower 0 has large disc, Tower 1 has small disc
    const puzzle = createPuzzleTowerFromState(createTowerState([3], [1], []));

    puzzle.move(0, 1); // Invalid: larger onto smaller

    // state unchanged
    expect(puzzle.puzzle[0]!.length).toBe(1);
    expect(puzzle.puzzle[0]![0]).toBe(3);
    expect(puzzle.puzzle[1]!.length).toBe(1);
    expect(puzzle.puzzle[1]![0]).toBe(1);
  });

  it('PuzzleTower_Solved_ReturnsTrueWhenAllDiscsOnOneTowerInOrder', () => {
    // All 8 discs on tower 0, largest to smallest
    const puzzle = createPuzzleTowerFromState(createTowerState([7, 6, 5, 4, 3, 2, 1, 0], [], []));

    expect(puzzle.solved()).toBe(true);
  });

  it('PuzzleTower_Solved_ReturnsFalseWhenDiscsSpreadAcrossTowers', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([7, 6, 5, 4], [3, 2, 1, 0], []));

    expect(puzzle.solved()).toBe(false);
  });

  it('PuzzleTower_Solved_ReturnsFalseWhenDiscsOutOfOrder', () => {
    // Discs on one tower but out of order (larger on smaller)
    const puzzle = createPuzzleTowerFromState(createTowerState([1, 2, 3], [], []));

    expect(puzzle.solved()).toBe(false);
  });

  it('PuzzleTower_CopyState_CreatesIndependentCopy', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([3, 2, 1], [5, 4], []));

    const copy = puzzle.copyState(puzzle.puzzle);
    copy[0]!.push(99);
    copy[1]!.splice(0, 1);

    // original unchanged
    expect(puzzle.puzzle[0]!.length).toBe(3);
    expect(puzzle.puzzle[1]!.length).toBe(2);
  });

  it('PuzzleTower_ReverseMoveOK_ReturnsFalseForInvalidTower', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([3, 2, 1], [], []));

    expect(puzzle.reverseMoveOK(-1, puzzle.puzzle)).toBe(false);
    expect(puzzle.reverseMoveOK(3, puzzle.puzzle)).toBe(false);
  });

  it('PuzzleTower_ReverseMoveOK_ReturnsFalseForEmptyTower', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([], [3, 2, 1], []));

    expect(puzzle.reverseMoveOK(0, puzzle.puzzle)).toBe(false);
  });

  it('PuzzleTower_ReverseMoveOK_ReturnsTrueForSingleDisc', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([3], [], []));

    expect(puzzle.reverseMoveOK(0, puzzle.puzzle)).toBe(true);
  });

  it('PuzzleTower_ReverseMoveOK_ReturnsTrueWhenTopSmallerThanBase', () => {
    // Properly stacked: 3 (bottom), 1 (top)
    const puzzle = createPuzzleTowerFromState(createTowerState([3, 1], [], []));

    expect(puzzle.reverseMoveOK(0, puzzle.puzzle)).toBe(true);
  });

  it('PuzzleTower_ToString_ProducesValidSaveFormat', () => {
    const puzzle = createPuzzleTowerFromState(createTowerState([3, 2, 1], [5, 4], []));
    puzzle.moves = 7;

    const result = puzzle.toString('TestTower');

    expect(result).toContain('[PuzzleTowerTestTower]');
    expect(result).toContain('moves=7');
    expect(result).toContain('0=3 2 1');
    expect(result).toContain('1=5 4');
  });

  it('PuzzleTower_Loadpuzzle_RestoresStateCorrectly', () => {
    const data = new Map([
      ['moves', '15'],
      ['0', '7 6 5'],
      ['1', '4 3'],
      ['2', '2 1 0'],
    ]);

    const puzzle = new PuzzleTower(data);

    expect(puzzle.moves).toBe(15);
    expect(puzzle.puzzle[0]!.length).toBe(3);
    expect(puzzle.puzzle[0]![0]).toBe(7);
    expect(puzzle.puzzle[1]!.length).toBe(2);
    expect(puzzle.puzzle[2]!.length).toBe(3);
  });

  // PuzzleImage.TilePosition Tests

  it('TilePosition_ConstructFromInts_SetsCoordinatesCorrectly', () => {
    const pos = new PuzzleImage.TilePosition(3, 5);

    expect(pos.x).toBe(3);
    expect(pos.y).toBe(5);
  });

  it('TilePosition_ConstructFromString_ParsesCorrectly', () => {
    const pos = new PuzzleImage.TilePosition('4 7');

    expect(pos.x).toBe(4);
    expect(pos.y).toBe(7);
  });

  it('TilePosition_ToString_ProducesCorrectFormat', () => {
    const pos = new PuzzleImage.TilePosition(2, 8);

    expect(pos.toString()).toBe('2 8');
  });

  it('TilePosition_RoundTrip_PreservesValues', () => {
    const original = new PuzzleImage.TilePosition(6, 3);

    const serialized = original.toString();
    const restored = new PuzzleImage.TilePosition(serialized);

    expect(restored.x).toBe(original.x);
    expect(restored.y).toBe(original.y);
  });

  // PuzzleImage Tests

  it('PuzzleImage_Solved_ReturnsTrueWhenAllTilesInPlace', () => {
    // Create a solved puzzle state manually
    const data = new Map([
      ['moves', '0'],
      ['state', '0 0,0 0:0 1,0 1:1 0,1 0:1 1,1 1'],
    ]);

    const puzzle = new PuzzleImage(data);

    expect(puzzle.solved()).toBe(true);
  });

  it('PuzzleImage_Solved_ReturnsFalseWhenTilesSwapped', () => {
    // Create puzzle with swapped tiles
    const data = new Map([
      ['moves', '5'],
      ['state', '0 0,0 1:0 1,0 0:1 0,1 0:1 1,1 1'], // First two tiles swapped
    ]);

    const puzzle = new PuzzleImage(data);

    expect(puzzle.solved()).toBe(false);
  });

  it('PuzzleImage_LoadFromDictionary_RestoresMoves', () => {
    const data = new Map([
      ['moves', '42'],
      ['state', '0 0,0 0'],
    ]);

    const puzzle = new PuzzleImage(data);

    expect(puzzle.moves).toBe(42);
  });

  it('PuzzleImage_ToString_ProducesValidSaveFormat', () => {
    const data = new Map([
      ['moves', '10'],
      ['state', '0 0,0 0:0 1,0 1'],
    ]);
    const puzzle = new PuzzleImage(data);

    const result = puzzle.toString('TestImage');

    expect(result).toContain('[PuzzleImageTestImage]');
    expect(result).toContain('moves=10');
    expect(result).toContain('state=');
  });
});

describe('Quest Puzzles', () => {
  let savedGame: Game | null;
  let savedFatalErrors: typeof Application.fatalErrors;

  beforeEach(() => {
    ValkyrieDebug.enabled = false;
    savedGame = Game.game;
    savedFatalErrors = Application.fatalErrors;
    Application.fatalErrors = [];
    Random.initState(12345);
  });

  afterEach(() => {
    Game.game = savedGame;
    Application.fatalErrors = savedFatalErrors;
    ContentData.textureCache = null;
    ValkyrieDebug.enabled = true;
  });

  describe('Puzzle base', () => {
    it('returns empty string from toString', () => {
      expect(new Puzzle().toString('0')).toBe('');
    });
  });

  describe('PuzzleImageWindow', () => {
    it('throws when texture file is missing', () => {
      setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzImgMissing', {
        puzzleClass: 'image',
        puzzleLevel: 2,
        puzzleAltLevel: 2,
        imageType: 'missing.png',
      });
      expect(() => new PuzzleImageWindow(ev)).toThrow();
    });

    it('throws when quest.puzzle holds a different puzzle type', () => {
      const { game } = setupQuestEnvironment();
      game.currentQuest!.puzzle.set('PuzImgWrong', new PuzzleCode(2, 2));
      const ev = makePuzzleEvent('PuzImgWrong', { imageType: 'pic.png' });
      expect(() => new PuzzleImageWindow(ev)).toThrow();
    });

    it('loads landscape texture with width > height', () => {
      const { questDir } = setupQuestEnvironment();
      File.writeAllBytes(Path.combine(questDir, 'land.png'), makePng(20, 10));
      const ev = makePuzzleEvent('PuzImgLand', {
        puzzleClass: 'image',
        puzzleLevel: 2,
        puzzleAltLevel: 2,
        imageType: 'land.png',
      });
      const win = new PuzzleImageWindow(ev);
      expect(win.width).toBeGreaterThan(win.height);
    });

    it('computes pieceRect for tile coordinates', () => {
      const { questDir } = setupQuestEnvironment();
      File.writeAllBytes(Path.combine(questDir, 'land.png'), makePng(20, 10));
      const ev = makePuzzleEvent('PuzImgLand', {
        puzzleClass: 'image',
        puzzleLevel: 2,
        puzzleAltLevel: 2,
        imageType: 'land.png',
      });
      const win = new PuzzleImageWindow(ev);
      expect(win.pieceRect(1, 0)).toEqual({ x: 10, y: 5, width: 10, height: 5 });
    });

    it('loads portrait texture from PuzzleData in game.cd with height > width', () => {
      const { game } = setupQuestEnvironment();
      File.writeAllBytes('/AppData/Valkyrie/Content/port.png', makePng(10, 20));
      game.cd.addContent(
        PuzzleData,
        'PuzzlePort',
        new PuzzleData('PuzzlePort', new Map([['image', 'port.png']]), '/AppData/Valkyrie/Content', null),
      );
      const ev = makePuzzleEvent('PuzImgPort', {
        puzzleClass: 'image',
        puzzleLevel: 2,
        puzzleAltLevel: 2,
        imageType: 'PuzzlePort',
      });
      const win = new PuzzleImageWindow(ev);
      expect(win.height).toBeGreaterThan(win.width);
    });

    it.each([
      ['slow', false, 0.5],
      ['slow', true, null],
      ['instant', false, null],
      ['normal', false, 1],
    ])('returns fadeSpeed(%s, %s) -> %s', (fadeSpeed, immediate, expected) => {
      const { questDir } = setupQuestEnvironment();
      File.writeAllBytes(Path.combine(questDir, 'land.png'), makePng(20, 10));
      const ev = makePuzzleEvent('PuzImgFade', {
        puzzleClass: 'image',
        puzzleLevel: 2,
        puzzleAltLevel: 2,
        imageType: 'land.png',
        fadeSpeed,
      });
      const win = new PuzzleImageWindow(ev);
      expect(win.fadeSpeed(immediate)).toBe(expected);
    });

    it.each([
      [0, 0, -5, -5, 0, 0],
      [0, 0, 100, 1, 1, 0],
      [0, 0, 1, 100, 0, 1],
      [1, 1, 5, 5, 0, 0],
      [1, 1, -100, 0, -1, 0],
      [1, 1, 0, -100, 0, -1],
    ])('clamps dragOffset for tile (%i,%i) delta (%i,%i)', (tx, ty, dx, dy, wx, wy) => {
      const { questDir } = setupQuestEnvironment();
      File.writeAllBytes(Path.combine(questDir, 'land.png'), makePng(20, 10));
      const ev = makePuzzleEvent('PuzImgDrag', {
        puzzleClass: 'image',
        puzzleLevel: 2,
        puzzleAltLevel: 2,
        imageType: 'land.png',
      });
      const win = new PuzzleImageWindow(ev);
      expect(win.dragOffset(new PuzzleImage.TilePosition(tx, ty), dx, dy)).toEqual({
        x: wx * win.width,
        y: wy * win.height,
      });
    });

    it('keeps moves unchanged when releasing with zero offset', () => {
      const { questDir } = setupQuestEnvironment();
      File.writeAllBytes(Path.combine(questDir, 'land.png'), makePng(20, 10));
      const ev = makePuzzleEvent('PuzImgRel0', {
        puzzleClass: 'image',
        puzzleLevel: 2,
        puzzleAltLevel: 2,
        imageType: 'land.png',
      });
      const win = new PuzzleImageWindow(ev);
      const before = win.puzzle.moves;
      win.release(new PuzzleImage.TilePosition(0, 0), { x: 0, y: 0 });
      expect(win.puzzle.moves).toBe(before);
    });

    it('swaps tiles and increments moves when releasing with valid shift', () => {
      const { questDir } = setupQuestEnvironment();
      File.writeAllBytes(Path.combine(questDir, 'land.png'), makePng(20, 10));
      const ev = makePuzzleEvent('PuzImgRel', {
        puzzleClass: 'image',
        puzzleLevel: 2,
        puzzleAltLevel: 2,
        imageType: 'land.png',
      });
      const win = new PuzzleImageWindow(ev);
      const before = win.puzzle.moves;
      const tile00 = [...win.puzzle.state.keys()].find((k) => k.x === 0 && k.y === 0)!;
      win.release(tile00, { x: win.width, y: 0 });
      expect({ moves: win.puzzle.moves, x: tile00.x }).toEqual({ moves: before + 1, x: 1 });
    });

    it('throws when releasing onto a missing tile coordinate', () => {
      const { questDir } = setupQuestEnvironment();
      File.writeAllBytes(Path.combine(questDir, 'land.png'), makePng(20, 10));
      const ev = makePuzzleEvent('PuzImgBadRel', {
        puzzleClass: 'image',
        puzzleLevel: 2,
        puzzleAltLevel: 2,
        imageType: 'land.png',
      });
      const win = new PuzzleImageWindow(ev);
      expect(() => win.release(new PuzzleImage.TilePosition(9, 9), { x: win.width, y: 0 })).toThrow();
    });

    it('persists moves across close and reopen and clears on finished', () => {
      const { game, questDir } = setupQuestEnvironment();
      File.writeAllBytes(Path.combine(questDir, 'land.png'), makePng(20, 10));
      const ev = makePuzzleEvent('PuzImgLife', {
        puzzleClass: 'image',
        puzzleLevel: 2,
        puzzleAltLevel: 2,
        imageType: 'land.png',
      });
      const win = new PuzzleImageWindow(ev);
      const initialMoves = win.puzzle.moves;
      const tile00 = [...win.puzzle.state.keys()].find((k) => k.x === 0 && k.y === 0)!;
      win.release(tile00, { x: win.width, y: 0 });
      win.close();

      game.currentQuest!.eManager.currentEvent = ev;
      const winReopen = new PuzzleImageWindow(ev);
      const reopenedMoves = winReopen.previousMoves;
      winReopen.finished();
      expect({ reopenedMoves, hasPuzzleAfterFinish: game.currentQuest!.puzzle.has('PuzImgLife') }).toEqual({
        reopenedMoves: initialMoves + 1,
        hasPuzzleAfterFinish: false,
      });
    });
  });

  describe('PuzzleSlide extra coverage', () => {
    it.each([
      [0, true, false],
      [1, false, false],
    ])('constructs seeded Block(%i) with rotation=%s target=%s', (seed, rotation, target) => {
      const b = new PuzzleSlide.Block(seed);
      expect({ rotation: b.rotation, target: b.target }).toEqual({ rotation, target });
    });

    it.each([
      ['False,1,0,1,0,False', true],
      ['False,1,0,3,3,False', false],
    ])('checks blocks(list) overlap for %s -> %s', (spec, expected) => {
      const list = [new PuzzleSlide.Block('False,1,0,0,0,False')];
      expect(new PuzzleSlide.Block(spec).blocks(list)).toBe(expected);
    });

    it('computes getMove offsets for vertical and horizontal blocks', () => {
      const vBlock = new PuzzleSlide.Block(0);
      const hBlock = new PuzzleSlide.Block(1);
      expect({
        vPos: vBlock.getMove(1, 2).y,
        vNeg: vBlock.getMove(-1, 2).y,
        hPos: hBlock.getMove(1, 2).x,
        hNeg: hBlock.getMove(-1, 2).x,
      }).toEqual({
        vPos: vBlock.ypos + vBlock.ylen + 2,
        vNeg: vBlock.ypos - 2,
        hPos: hBlock.xpos + hBlock.xlen + 2,
        hNeg: hBlock.xpos - 2,
      });
    });

    it.each([
      [6, 0, false],
      [8, 2, false],
      [6, 2, true],
    ])('checks empty(%i, %i) -> %s', (x, y, expected) => {
      expect(PuzzleSlide.empty([], x, y)).toBe(expected);
    });

    it('clamps depth < 1 to minimal puzzle and records slide-puzzle-missing when depth reaches 0', () => {
      setupQuestEnvironment();
      const s0 = new PuzzleSlide(0);
      expect({
        moves: s0.moves,
        blockCount: s0.puzzle.length,
        fatalErrors: Application.fatalErrors,
      }).toEqual({
        moves: 0,
        blockCount: 2,
        fatalErrors: expect.arrayContaining([expect.objectContaining({ reason: 'slide-puzzle-missing' })]),
      });
    });

    it('falls back to available puzzle when depth exceeds available moves', () => {
      setupQuestEnvironment();
      const sMissing = new PuzzleSlide(99);
      expect(sMissing.puzzle.length).toBe(2);
    });

    it('throws when slidepuzzles.txt is missing', () => {
      setupQuestEnvironment();
      File.delete('/StreamingAssets/Resources/slidepuzzles.txt');
      expect(() => new PuzzleSlide(1)).toThrow();
    });
  });

  describe('PuzzleSlideWindow', () => {
    it('throws when quest.puzzle holds a different puzzle type', () => {
      const { game } = setupQuestEnvironment();
      game.currentQuest!.puzzle.set('PuzSlideWrong', new PuzzleCode(2, 2));
      const ev = makePuzzleEvent('PuzSlideWrong', { puzzleLevel: 1 });
      expect(() => new PuzzleSlideWindow(ev)).toThrow();
    });

    it('computes negative and positive movement limits for blocks', () => {
      setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzSlide', { puzzleClass: 'slide', puzzleLevel: 1 });
      const win = new PuzzleSlideWindow(ev);
      const target = win.puzzle.puzzle[0]!;
      const vert = win.puzzle.puzzle[1]!;
      const limits = {
        vertNeg: win.getNegativeLimit(vert),
        vertPos: win.getPositiveLimit(vert),
        targetNeg: win.getNegativeLimit(target),
        targetPos: win.getPositiveLimit(target),
      };
      target.xpos = 5;
      vert.xpos = 4;
      vert.ypos = 2;
      expect({ ...limits, targetNegAt5Blocked: win.getNegativeLimit(target) }).toEqual({
        vertNeg: 0,
        vertPos: 4,
        targetNeg: 0,
        targetPos: 6,
        targetNegAt5Blocked: 6,
      });
    });

    it.each([
      [1, -5, 0],
      [1, 10, 4],
      [1, 1.5, 1.5],
      [0, -10, 0],
      [0, 10, 6],
      [0, -0.2, 4],
      [0, -0.5, 3.5],
    ])('clamps and snaps dragPosition for block %i with input %d -> %d', (blockIndex, input, expected) => {
      setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzSlide', { puzzleClass: 'slide', puzzleLevel: 1 });
      const win = new PuzzleSlideWindow(ev);
      expect(win.dragPosition(win.puzzle.puzzle[blockIndex]!, input)).toBe(expected);
    });

    it('keeps moves unchanged when releasing at same position', () => {
      setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzSlide', { puzzleClass: 'slide', puzzleLevel: 1 });
      const win = new PuzzleSlideWindow(ev);
      win.release(win.puzzle.puzzle[0]!, 4);
      expect(win.puzzle.moves).toBe(0);
    });

    it('increments moves and updates positions on horizontal and vertical release', () => {
      setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzSlide', { puzzleClass: 'slide', puzzleLevel: 1 });
      const win = new PuzzleSlideWindow(ev);
      const target = win.puzzle.puzzle[0]!;
      const vert = win.puzzle.puzzle[1]!;
      win.release(target, 3);
      win.release(vert, 2);
      expect({ moves: win.puzzle.moves, targetX: target.xpos, vertY: vert.ypos }).toEqual({
        moves: 2,
        targetX: 3,
        vertY: 2,
      });
    });

    it('persists moves across close and reopen and clears on finished', () => {
      const { game } = setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzSlide', { puzzleClass: 'slide', puzzleLevel: 1 });
      const win = new PuzzleSlideWindow(ev);
      win.release(win.puzzle.puzzle[0]!, 3);
      win.close();
      game.currentQuest!.eManager.currentEvent = ev;
      const winReopen = new PuzzleSlideWindow(ev);
      const lastMoves = winReopen.lastMoves;
      winReopen.finished();
      expect({ lastMoves, hasPuzzleAfterFinish: game.currentQuest!.puzzle.has('PuzSlide') }).toEqual({
        lastMoves: 1,
        hasPuzzleAfterFinish: false,
      });
    });
  });

  describe('PuzzleTowerWindow', () => {
    it('throws when quest.puzzle holds a different puzzle type', () => {
      const { game } = setupQuestEnvironment();
      game.currentQuest!.puzzle.set('PuzTowerWrong', new PuzzleCode(2, 2));
      const ev = makePuzzleEvent('PuzTowerWrong', { puzzleLevel: 3 });
      expect(() => new PuzzleTowerWindow(ev)).toThrow();
    });

    it('ignores hover and release before click', () => {
      setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzTower', { puzzleClass: 'tower', puzzleLevel: 3 });
      const win = new PuzzleTowerWindow(ev);
      win.hover(1);
      win.release();
      expect(win.puzzle.moves).toBe(0);
    });

    it.each([-1, 3])('ignores out-of-range click(%i)', (index) => {
      setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzTower', { puzzleClass: 'tower', puzzleLevel: 3 });
      const win = new PuzzleTowerWindow(ev);
      win.click(index);
      expect(win.startDragTower).toBe(-1);
    });

    it('moves disc on valid drag-hover-release sequence', () => {
      setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzTower', { puzzleClass: 'tower', puzzleLevel: 3 });
      const win = new PuzzleTowerWindow(ev);
      win.puzzle.puzzle = [[3, 2, 1], [], []];
      win.puzzleDisplay = win.puzzle.copyState(win.puzzle.puzzle);

      win.click(0);
      win.hover(0);
      win.hover(1);
      const midHover = win.hoverTower;
      win.hover(-1);
      const clearedHover = win.hoverTower;
      win.hover(2);
      win.release();
      expect({ midHover, clearedHover, moves: win.puzzle.moves, startDragTower: win.startDragTower }).toEqual({
        midHover: 1,
        clearedHover: -1,
        moves: 1,
        startDragTower: -1,
      });
    });

    it('rejects placing larger disc onto smaller disc', () => {
      setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzTower', { puzzleClass: 'tower', puzzleLevel: 3 });
      const win = new PuzzleTowerWindow(ev);
      win.puzzle.puzzle = [[3, 2], [], [1]];
      win.puzzleDisplay = win.puzzle.copyState(win.puzzle.puzzle);
      win.click(0);
      win.hover(2);
      win.release();
      expect(win.puzzle.moves).toBe(0);
    });

    it('ignores clicks after close and when already solved', () => {
      const { game } = setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzTower', { puzzleClass: 'tower', puzzleLevel: 3 });
      const win = new PuzzleTowerWindow(ev);
      win.puzzle.puzzle = [[3, 2], [], [1]];
      win.close();
      win.click(0);
      const afterCloseStart = win.startDragTower;

      game.currentQuest!.eManager.currentEvent = ev;
      const winReopen = new PuzzleTowerWindow(ev);
      winReopen.puzzle.puzzle = [[], [], [8, 7, 6, 5, 4, 3, 2, 1]];
      winReopen.click(2);
      expect({ afterCloseStart, afterSolvedStart: winReopen.startDragTower }).toEqual({
        afterCloseStart: -1,
        afterSolvedStart: -1,
      });
    });

    it('persists moves across close and reopen and clears on finished', () => {
      const { game } = setupQuestEnvironment();
      const ev = makePuzzleEvent('PuzTower', { puzzleClass: 'tower', puzzleLevel: 3 });
      const win = new PuzzleTowerWindow(ev);
      win.puzzle.puzzle = [[3, 2, 1], [], []];
      win.puzzleDisplay = win.puzzle.copyState(win.puzzle.puzzle);
      win.click(0);
      win.hover(2);
      win.release();
      win.close();

      game.currentQuest!.eManager.currentEvent = ev;
      const winReopen = new PuzzleTowerWindow(ev);
      const lastMoves = winReopen.lastMoves;
      winReopen.finished();
      expect({ lastMoves, hasPuzzleAfterFinish: game.currentQuest!.puzzle.has('PuzTower') }).toEqual({
        lastMoves: 1,
        hasPuzzleAfterFinish: false,
      });
    });
  });
});
