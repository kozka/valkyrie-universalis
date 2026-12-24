import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Application,
  AttackData,
  AudioData,
  ContentData,
  DictionaryI18n,
  Directory,
  EditorComponentActivation,
  EditorComponentCustomMonster,
  EditorComponentEvent,
  EditorComponentItem,
  EditorComponentPuzzle,
  EditorComponentSpawn,
  EditorComponentTile,
  EditorComponentToken,
  EditorComponentVarTestsUtil,
  ExtractManager,
  File,
  Game,
  GameStateManager,
  HeadlessUI,
  HeroData,
  ItemData,
  LocalizationRead,
  MonsterData,
  NoGameType,
  Path,
  PerilData,
  PuzzleData,
  QUEST_SELECTION,
  Quest,
  QuestButtonAction,
  QuestButtonData,
  QuestData,
  QuestEditSelection,
  QuestEditor,
  QuestEditorVersions,
  QuestsManager,
  ReorderComponents,
  SelectionTraits,
  StringKey,
  TileSideData,
  TokenData,
  VarOperation,
  VarTests,
  VarTestsLogicalOperator,
  VarTestsParenthesis,
  VirtualFileSystem,
  componentItem,
  contentItem,
  fileItem,
  newComponentItem,
  setFileSystem,
} from '../src/index.ts';

class TestGameType extends NoGameType {
  private readonly kind: 'MoM' | 'D2E';
  constructor(kind: 'MoM' | 'D2E') {
    super();
    this.kind = kind;
  }
  override typeName(): string {
    return this.kind;
  }
  override baseContentPackId(): string {
    return this.kind === 'MoM' ? 'MoMBase' : 'D2EBase';
  }
  override tileRound(): number {
    return this.kind === 'MoM' ? 1 : 0.5;
  }
}

function setupEditorEnv(kind: 'MoM' | 'D2E' = 'MoM'): { game: Game; questDir: string } {
  const vfs = new VirtualFileSystem();
  setFileSystem(vfs);
  Application.applicationDataPath = '/AppData';
  Application.temporaryCachePath = '/Temp';
  Application.streamingAssetsPath = '/StreamingAssets';
  Application.fatalErrors.length = 0;

  Directory.createDirectory('/AppData/Valkyrie/Content');
  Directory.createDirectory(`/AppData/Valkyrie/${kind}/Editor`);
  Directory.createDirectory('/Temp/Valkyrie');
  Directory.createDirectory('/StreamingAssets/content');

  LocalizationRead.dicts.clear();
  LocalizationRead.dicts.set(
    'val',
    new DictionaryI18n(
      [
        '.,English',
        'BASE,Base',
        'base,Base',
        'SOURCE,Source',
        'TRAITS,Traits',
        'TYPE,Type',
        'NEW,New',
        'FILE,File',
        'NEW_X,New {0}',
        'CONTINUE,Continue',
        'BUTTON,Button ',
        'NAME,Name',
        'INFO,Info',
        'D2E_QUEST_NAME,Quest',
        'MOM_QUEST_NAME,Scenario',
      ],
      'English',
    ),
  );
  LocalizationRead.dicts.set('qst', new DictionaryI18n(['.,English', 'quest.name,Test'], 'English'));

  const game = new Game();
  game.version = '1.0.0';
  game.currentLang = 'English';
  game.gameType = new TestGameType(kind);
  game.cd = new ContentData('/AppData/Valkyrie/Content');
  game.questsList = { unloadLocalQuests() {} } as unknown as QuestsManager;
  game.ui = new HeadlessUI();
  Game.game = game;

  const questDir = `/AppData/Valkyrie/${kind}/Editor/TestQuest`;
  Directory.createDirectory(questDir);
  File.writeAllText(
    Path.combine(questDir, 'quest.ini'),
    `[Quest]\nformat=21\ntype=${kind}\ndefaultlanguage=English\nminhero=1\nmaxhero=4\n\n[QuestText]\nLocalization.English.txt\n\n[QuestData]\nevents.ini\n`,
  );
  File.writeAllText(Path.combine(questDir, 'Localization.English.txt'), '.,English\nquest.name,Test\n');
  File.writeAllText(Path.combine(questDir, 'events.ini'), '[Event0]\ntrigger=EventStart\n');

  game.currentQuest = new Quest(new QuestData.Quest(questDir));
  return { game, questDir };
}

function addEvent(game: Game, name: string, source = 'events.ini'): QuestData.Event {
  const ev = new QuestData.Event(name);
  ev.source = source;
  game.currentQuest!.qd.components.set(name, ev);
  return ev;
}

describe('QuestEditor component coverage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Application.fatalErrors.length = 0;
  });

  describe('EditorComponentActivation', () => {
    beforeEach(() => setupEditorEnv('D2E'));

    it('initializes VarTests when tests is null', () => {
      const act = new QuestData.Activation('Activation0');
      act.tests = null;
      EditorComponentActivation.givenTests(act);
      expect(act.tests).toBeInstanceOf(VarTests);
    });

    it('preserves existing VarTests instance in givenTests', () => {
      const act = new QuestData.Activation('Activation0');
      act.tests = null;
      EditorComponentActivation.givenTests(act);
      const existing = act.tests;
      EditorComponentActivation.givenTests(act);
      expect(act.tests).toBe(existing);
    });

    it('updates activation localization keys via updateText', () => {
      const act = new QuestData.Activation('Activation0');
      EditorComponentActivation.updateText(act, 'ability', 'Special');
      EditorComponentActivation.updateText(act, 'movebutton', 'Sprint');
      EditorComponentActivation.updateText(act, 'master', 'Attack');
      EditorComponentActivation.updateText(act, 'minion', 'Move');
      EditorComponentActivation.updateText(act, 'move', '2 spaces');

      const qst = LocalizationRead.dicts.get('qst')!;
      expect([
        qst.getValue(act.ability_key),
        qst.getValue(act.movebutton_key),
        qst.getValue(act.master_key),
        qst.getValue(act.minion_key),
        qst.getValue(act.move_key),
      ]).toEqual(['Special', 'Sprint', 'Attack', 'Move', '2 spaces']);
    });

    it('keeps ability text when updated with empty string', () => {
      const act = new QuestData.Activation('Activation0');
      EditorComponentActivation.updateText(act, 'ability', 'Special');
      EditorComponentActivation.updateText(act, 'ability', '');
      expect(LocalizationRead.dicts.get('qst')!.getValue(act.ability_key)).toBe('Special');
    });

    it.each([
      ['movebutton', (a: QuestData.Activation) => a.movebutton_key],
      ['master', (a: QuestData.Activation) => a.master_key],
      ['minion', (a: QuestData.Activation) => a.minion_key],
      ['move', (a: QuestData.Activation) => a.move_key],
    ] as const)('removes %s localization key when updated with empty string', (field, getKey) => {
      const act = new QuestData.Activation('Activation0');
      EditorComponentActivation.updateText(act, field, 'Initial');
      EditorComponentActivation.updateText(act, field, '');
      expect(LocalizationRead.dicts.get('qst')!.keyExists(getKey(act))).toBe(false);
    });

    it('toggles masterFirst flag', () => {
      const act = new QuestData.Activation('Activation0');
      const before = act.masterFirst;
      EditorComponentActivation.toggleMasterFirst(act);
      expect(act.masterFirst).toBe(!before);
    });

    it('toggles minionFirst flag', () => {
      const act = new QuestData.Activation('Activation0');
      const before = act.minionFirst;
      EditorComponentActivation.toggleMinionFirst(act);
      expect(act.minionFirst).toBe(!before);
    });
  });

  describe('EditorComponentItem', () => {
    function setupItems() {
      const { game } = setupEditorEnv('MoM');
      const itemA = new ItemData('ItemKnife', new Map([['traits', 'weapon blade']]), '/tmp');
      const itemB = new ItemData('ItemTome', new Map([['traits', 'book']]), '/tmp');
      game.cd.addOrReplace(ItemData, itemA.sectionName, itemA);
      game.cd.addOrReplace(ItemData, itemB.sectionName, itemB);

      const qItem1 = new QuestData.QItem('QItem1');
      qItem1.traits = [];
      qItem1.itemName = ['ItemKnife'];
      const qItem2 = new QuestData.QItem('QItem2');
      qItem2.traits = ['blade'];
      qItem2.itemName = ['ItemTome'];
      game.currentQuest!.qd.components.set('QItem1', qItem1);
      game.currentQuest!.qd.components.set('QItem2', qItem2);
      return { game, qItem1, qItem2 };
    }

    it('toggles starting flag and initializes tests when null', () => {
      const { qItem1 } = setupItems();
      qItem1.tests = null;
      EditorComponentItem.toggleStarting(qItem1);
      const afterEnable = { starting: qItem1.starting, hasTests: (qItem1.tests as unknown) instanceof VarTests };
      EditorComponentItem.toggleStarting(qItem1);
      expect({ ...afterEnable, afterDisable: qItem1.starting }).toEqual({
        starting: true,
        hasTests: true,
        afterDisable: false,
      });
    });

    it('lists itemChoices with used flags', () => {
      setupItems();
      expect(EditorComponentItem.itemChoices()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ key: 'ItemKnife', used: true }),
          expect.objectContaining({ key: 'ItemTome', used: false }),
        ]),
      );
    });

    it('adds, replaces, and removes item names on QItem', () => {
      const { qItem1 } = setupItems();
      EditorComponentItem.selectAddItem(qItem1, -1, 'ItemTome');
      EditorComponentItem.selectAddItem(qItem1, 0, 'ItemOther');
      EditorComponentItem.removeItem(qItem1, 0);
      expect(qItem1.itemName).toEqual(['ItemTome']);
    });

    it('collects unique traitChoices from all items', () => {
      setupItems();
      expect(EditorComponentItem.traitChoices()).toEqual(['weapon', 'blade', 'book']);
    });

    it('removes traits and traitpool entries', () => {
      const { qItem1 } = setupItems();
      EditorComponentItem.selectAddTrait(qItem1, false, 'weapon');
      EditorComponentItem.selectAddTrait(qItem1, true, 'blade');
      EditorComponentItem.selectAddTrait(qItem1, true, 'book');
      EditorComponentItem.removeTrait(qItem1, 0);
      EditorComponentItem.removeTraitPool(qItem1, 1);
      expect({
        traits: qItem1.traits,
        traitpool: qItem1.traitpool,
      }).toEqual({
        traits: [],
        traitpool: ['blade'],
      });
    });

    it('includes {NEW:Event} first and existing events in inspectChoices', () => {
      setupItems();
      const list = EditorComponentItem.inspectChoices();
      expect({ firstKey: list[0]!.key, hasEvent0: list.some((i) => i.key === 'Event0') }).toEqual({
        firstKey: '{NEW:Event}',
        hasEvent0: true,
      });
    });

    it('creates next sequential event when selecting {NEW:Event} for inspect', () => {
      const { qItem1 } = setupItems();
      const created = EditorComponentItem.selectInspectEvent(qItem1, '{NEW:Event}');
      expect({ created, inspect: qItem1.inspect }).toEqual({ created: 'Event1', inspect: 'Event1' });
    });

    it('assigns existing event name in selectInspectEvent', () => {
      const { qItem1 } = setupItems();
      expect(EditorComponentItem.selectInspectEvent(qItem1, 'Event0')).toBe('Event0');
    });
  });

  describe('EditorComponentPuzzle', () => {
    it('includes code in classChoices', () => {
      setupEditorEnv('MoM');
      expect(EditorComponentPuzzle.classChoices()).toContain('code');
    });

    it('clears symbol imageType when selecting code class', () => {
      setupEditorEnv('MoM');
      const puzzle = new QuestData.Puzzle('Puzzle0');
      EditorComponentPuzzle.selectImage(puzzle, 'symbol');
      EditorComponentPuzzle.selectClass(puzzle, 'code');
      expect(puzzle.imageType).toBe('');
    });

    it('preserves element imageType when selecting code class again', () => {
      setupEditorEnv('MoM');
      const puzzle = new QuestData.Puzzle('Puzzle0');
      EditorComponentPuzzle.selectClass(puzzle, 'code');
      EditorComponentPuzzle.selectImage(puzzle, 'element');
      EditorComponentPuzzle.selectClass(puzzle, 'code');
      expect(puzzle.imageType).toBe('element');
    });

    it('includes {lore} in skillChoices and sets puzzle skill', () => {
      setupEditorEnv('MoM');
      const puzzle = new QuestData.Puzzle('Puzzle0');
      EditorComponentPuzzle.selectSkill(puzzle, '{lore}');
      expect({
        hasLore: EditorComponentPuzzle.skillChoices().includes('{lore}'),
        skill: puzzle.skill,
      }).toEqual({ hasLore: true, skill: '{lore}' });
    });

    it('generates solutionExample from level and altLevel', () => {
      setupEditorEnv('MoM');
      const puzzle = new QuestData.Puzzle('Puzzle0');
      EditorComponentPuzzle.updateLevel(puzzle, '3');
      EditorComponentPuzzle.updateAltLevel(puzzle, '2');
      expect(EditorComponentPuzzle.solutionExample(puzzle)).toBe('1 2 1');
    });

    it('accepts valid puzzleSolution', () => {
      setupEditorEnv('MoM');
      const puzzle = new QuestData.Puzzle('Puzzle0');
      EditorComponentPuzzle.updateLevel(puzzle, '3');
      EditorComponentPuzzle.updateAltLevel(puzzle, '2');
      const ok = EditorComponentPuzzle.updatePuzzleSolution(puzzle, '1 2 1');
      expect({ ok, puzzleSolution: puzzle.puzzleSolution }).toEqual({ ok: true, puzzleSolution: '1 2 1' });
    });

    it.each(['1 2', '1 a 1', '0 2 1', '1 3 1'])('rejects invalid puzzleSolution "%s"', (bad) => {
      setupEditorEnv('MoM');
      const puzzle = new QuestData.Puzzle('Puzzle0');
      EditorComponentPuzzle.updateLevel(puzzle, '3');
      EditorComponentPuzzle.updateAltLevel(puzzle, '2');
      expect(EditorComponentPuzzle.updatePuzzleSolution(puzzle, bad)).toBe(false);
    });

    it('defaults puzzleLevel and puzzleAltLevel to 0 on non-numeric input', () => {
      setupEditorEnv('MoM');
      const puzzle = new QuestData.Puzzle('Puzzle0');
      EditorComponentPuzzle.updateLevel(puzzle, 'bad');
      EditorComponentPuzzle.updateAltLevel(puzzle, 'bad');
      expect({ level: puzzle.puzzleLevel, altLevel: puzzle.puzzleAltLevel }).toEqual({ level: 0, altLevel: 0 });
    });

    it('returns codeImageChoices and PuzzleData imageChoices', () => {
      const { game } = setupEditorEnv('MoM');
      const puzzleArt = new PuzzleData('PuzzleArt', new Map(), '/tmp', null);
      game.cd.addOrReplace(PuzzleData, puzzleArt.sectionName, puzzleArt);
      expect({
        codeChoices: EditorComponentPuzzle.codeImageChoices(),
        hasArt: EditorComponentPuzzle.imageChoices().some((i) => i.key === 'PuzzleArt'),
      }).toEqual({
        codeChoices: ['', 'symbol', 'element'],
        hasArt: true,
      });
    });
  });

  describe('EditorComponentTile', () => {
    function setupSides(game: Game) {
      const sideA = new TileSideData('SideA', new Map([['reverse', 'SideB']]), '/tmp');
      const sideB = new TileSideData('SideB', new Map([['reverse', 'SideA']]), '/tmp');
      game.cd.addOrReplace(TileSideData, sideA.sectionName, sideA);
      game.cd.addOrReplace(TileSideData, sideB.sectionName, sideB);
    }

    it('leaves tileSideName empty on clearCustomImage when no TileSideData exists', () => {
      setupEditorEnv('MoM');
      const tile = new QuestData.Tile('Tile0');
      EditorComponentTile.clearCustomImage(tile);
      expect(tile.tileSideName).toBe('');
    });

    it('marks used tile sides and their reverses in tileSideChoices', () => {
      const { game } = setupEditorEnv('MoM');
      setupSides(game);
      const tileMissingSide = new QuestData.Tile('TileMissing');
      tileMissingSide.tileSideName = 'UnknownSide';
      const tileValidSide = new QuestData.Tile('TileValid');
      tileValidSide.tileSideName = 'SideA';
      game.currentQuest!.qd.components.set('TileMissing', tileMissingSide);
      game.currentQuest!.qd.components.set('TileValid', tileValidSide);

      expect(EditorComponentTile.tileSideChoices()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ key: 'SideA', used: true }),
          expect.objectContaining({ key: 'SideB', used: true }),
        ]),
      );
    });

    it('selects tile side from labeled choice', () => {
      setupEditorEnv('MoM');
      const tile = new QuestData.Tile('Tile0');
      EditorComponentTile.selectTileSide(tile, 'SideA (Front)');
      expect(tile.tileSideName).toBe('SideA');
    });

    it('sets customImage while clearing tileSideName, and clears customImage on {NONE}', () => {
      setupEditorEnv('MoM');
      const tile = new QuestData.Tile('Tile0');
      tile.tileSideName = 'SideA';
      EditorComponentTile.selectCustomImage(tile, 'img/map.png');
      const afterSet = { customImage: tile.customImage, tileSideName: tile.tileSideName };
      EditorComponentTile.selectCustomImage(tile, '{NONE}');
      expect({ ...afterSet, afterNone: tile.customImage }).toEqual({
        customImage: 'img/map.png',
        tileSideName: '',
        afterNone: '',
      });
    });

    it('restores first TileSideData on clearCustomImage', () => {
      const { game } = setupEditorEnv('MoM');
      setupSides(game);
      const tile = new QuestData.Tile('Tile0');
      EditorComponentTile.clearCustomImage(tile);
      expect(tile.tileSideName).toBe('SideA');
    });

    it('cycles tile rotation through 90, 180, 270, 0', () => {
      setupEditorEnv('MoM');
      const tile = new QuestData.Tile('Tile0');
      tile.rotation = 0;
      const rotations: number[] = [];
      for (let i = 0; i < 4; i++) {
        EditorComponentTile.tileRotate(tile);
        rotations.push(tile.rotation);
      }
      expect(rotations).toEqual([90, 180, 270, 0]);
    });

    it('parses numeric top/left offsets and defaults invalid values to 0', () => {
      setupEditorEnv('MoM');
      const tile = new QuestData.Tile('Tile0');
      EditorComponentTile.setTop(tile, '1.5');
      EditorComponentTile.setLeft(tile, '2.5');
      const valid = { top: tile.top, left: tile.left };
      EditorComponentTile.setTop(tile, 'nope');
      EditorComponentTile.setLeft(tile, 'nope');
      expect({ valid, invalidTop: tile.top, invalidLeft: tile.left }).toEqual({
        valid: { top: 1.5, left: 2.5 },
        invalidTop: 0,
        invalidLeft: 0,
      });
    });
  });

  describe('EditorComponentToken', () => {
    function setupTokens(game: Game) {
      game.cd.addOrReplace(TokenData, 'TokenSearch', new TokenData('TokenSearch', new Map(), '/tmp'));
      game.cd.addOrReplace(MonsterData, 'MonsterCultist', new MonsterData('MonsterCultist', new Map(), '/tmp'));
    }

    it('rotates token from 270 to 0 and then 90', () => {
      setupEditorEnv('MoM');
      const token = new QuestData.Token('Token0');
      token.rotation = 270;
      EditorComponentToken.rotate(token);
      const first = token.rotation;
      EditorComponentToken.rotate(token);
      expect([first, token.rotation]).toEqual([0, 90]);
    });

    it('includes TokenData and MonsterData in typeChoices', () => {
      const { game } = setupEditorEnv('MoM');
      setupTokens(game);
      expect(EditorComponentToken.typeChoices()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ key: 'TokenSearch' }),
          expect.objectContaining({ key: 'MonsterCultist' }),
        ]),
      );
    });

    it('sets tokenName from labeled choice in selectType', () => {
      setupEditorEnv('MoM');
      const token = new QuestData.Token('Token0');
      EditorComponentToken.selectType(token, 'MonsterCultist (Base)');
      expect(token.tokenName).toBe('MonsterCultist');
    });

    it('returns sizeChoices and updates tokenSize', () => {
      setupEditorEnv('MoM');
      const token = new QuestData.Token('Token0');
      EditorComponentToken.selectSize(token, 'huge');
      expect({
        choices: EditorComponentToken.sizeChoices(),
        selected: token.tokenSize,
      }).toEqual({
        choices: ['small', 'medium', 'huge', 'massive', 'Original'],
        selected: 'huge',
      });
    });

    it('toggles enableClick', () => {
      setupEditorEnv('MoM');
      const token = new QuestData.Token('Token0');
      const before = token.enableClick;
      EditorComponentToken.toggleClickEffect(token);
      expect(token.enableClick).toBe(!before);
    });

    it('sets customImage and resets tokenName/tokenSize, and clears on {NONE}', () => {
      setupEditorEnv('MoM');
      const token = new QuestData.Token('Token0');
      EditorComponentToken.selectCustomImage(token, 'img/clue.png');
      const afterSet = { customImage: token.customImage, tokenName: token.tokenName, tokenSize: token.tokenSize };
      EditorComponentToken.selectCustomImage(token, '{NONE}');
      expect({ ...afterSet, afterNone: token.customImage }).toEqual({
        customImage: 'img/clue.png',
        tokenName: 'TokenSearch',
        tokenSize: 'Original',
        afterNone: '',
      });
    });

    it('resets customImage and tokenName on clearCustomImage', () => {
      setupEditorEnv('MoM');
      const token = new QuestData.Token('Token0');
      EditorComponentToken.selectType(token, 'MonsterCultist');
      EditorComponentToken.selectCustomImage(token, 'img/clue.png');
      EditorComponentToken.clearCustomImage(token);
      expect({ customImage: token.customImage, tokenName: token.tokenName }).toEqual({
        customImage: '',
        tokenName: 'TokenSearch',
      });
    });
  });

  describe('ReorderComponents & SelectionTraits', () => {
    it('excludes PerilData sources from ReorderComponents.sources', () => {
      const { game } = setupEditorEnv('MoM');
      const peril = new PerilData('PerilTest', new Map());
      peril.source = 'perils.ini';
      game.currentQuest!.qd.components.set('PerilTest', peril);
      expect(ReorderComponents.sources()).toEqual(['events.ini']);
    });

    it('reorders components within a source via incComponent', () => {
      const { game } = setupEditorEnv('MoM');
      addEvent(game, 'Event1', 'events.ini');
      const before = ReorderComponents.componentsOf('events.ini');
      ReorderComponents.incComponent('Event1');
      expect({ before, after: ReorderComponents.componentsOf('events.ini') }).toEqual({
        before: ['Event0', 'Event1'],
        after: ['Event1', 'Event0'],
      });
    });

    it('creates fileItem and componentItem with expected keys', () => {
      const { game } = setupEditorEnv('MoM');
      const ev1 = addEvent(game, 'Event1', 'events.ini');
      expect([fileItem('img/a.png').key, componentItem(ev1).key]).toEqual(['img/a.png', 'Event1']);
    });

    it('resolves sourceOf as Base when sets is empty and pack name otherwise', () => {
      const withSet = new ItemData('WithSet', new Map(), '/tmp');
      withSet.sets = ['ExpPack'];
      expect([
        SelectionTraits.sourceOf(new ItemData('NoSet', new Map(), '/tmp')),
        SelectionTraits.sourceOf(withSet),
      ]).toEqual(['Base', 'ExpPack']);
    });

    it('ignores toggles for unknown groups or traits', () => {
      setupEditorEnv('MoM');
      const itemA = new ItemData('ItemA', new Map([['traits', 'weapon']]), '/tmp');
      const st = new SelectionTraits([contentItem(itemA)]);
      st.toggleSelected('NoGroup', 'NoTrait');
      st.toggleExcluded('NoGroup', 'NoTrait');
      expect({
        selected: st.isSelected('NoGroup', 'NoTrait'),
        excluded: st.isExcluded('NoGroup', 'NoTrait'),
      }).toEqual({ selected: false, excluded: false });
    });

    it('filters active items and computes group counts when trait is selected', () => {
      setupEditorEnv('MoM');
      const itemAData = new ItemData('ItemA', new Map([['traits', 'weapon']]), '/tmp');
      itemAData.sets = [''];
      const itemBData = new ItemData('ItemB', new Map([['traits', 'book']]), '/tmp');
      itemBData.sets = ['ExpPack'];
      const itemBase = contentItem(itemAData);
      const itemExp = contentItem(itemBData);
      const st = new SelectionTraits([itemBase, itemExp, newComponentItem('Event')]);

      st.toggleSelected('Traits', 'weapon');
      expect({
        hasTraitsGroup: st.groups.some((g) => g.name === 'Traits'),
        selected: st.isSelected('Traits', 'weapon'),
        excluded: st.isExcluded('Traits', 'weapon'),
        activeBase: st.active(itemBase),
        activeExp: st.active(itemExp),
        baseCount: st.count('Source', 'Base'),
        weaponCount: st.count('Traits', 'weapon'),
      }).toEqual({
        hasTraitsGroup: true,
        selected: true,
        excluded: false,
        activeBase: true,
        activeExp: false,
        baseCount: 1,
        weaponCount: 1,
      });
    });

    it('excludes traits and filters visible items by search string', () => {
      setupEditorEnv('MoM');
      const itemAData = new ItemData('ItemA', new Map([['traits', 'weapon']]), '/tmp');
      itemAData.sets = [''];
      const itemBData = new ItemData('ItemB', new Map([['traits', 'book']]), '/tmp');
      itemBData.sets = ['ExpPack'];
      const st = new SelectionTraits([contentItem(itemAData), contentItem(itemBData), newComponentItem('Event')]);

      st.toggleExcluded('Traits', 'book');
      expect({
        allVisible: st.visible('', true).map((i) => i.key),
        filteredVisible: st.visible('itema', false).map((i) => i.key),
      }).toEqual({
        allVisible: ['{NEW:Event}', 'ItemA'],
        filteredVisible: ['ItemA'],
      });
    });
  });

  describe('EditorComponentSpawn', () => {
    function setupSpawn() {
      const { game } = setupEditorEnv('MoM');
      const ghoul = new MonsterData('MonsterGhoul', new Map([['traits', 'undead']]), '/tmp');
      const deepOne = new MonsterData('MonsterDeepOne', new Map([['traits', 'aquatic']]), '/tmp');
      game.cd.addOrReplace(MonsterData, ghoul.sectionName, ghoul);
      game.cd.addOrReplace(MonsterData, deepOne.sectionName, deepOne);

      const spawn = new QuestData.Spawn('Spawn0');
      spawn.mTypes = ['MonsterGhoul'];
      spawn.placement = [[], [], [], [], []];
      game.currentQuest!.qd.components.set('Spawn0', spawn);
      game.currentQuest!.qd.components.set('MPlace0', new QuestData.MPlace('MPlace0'));
      return { game, spawn };
    }

    it('toggles activated flag', () => {
      const { spawn } = setupSpawn();
      EditorComponentSpawn.activatedToggle(spawn);
      expect(spawn.activated).toBe(true);
    });

    it('enables unique and stores uniqueTitle and uniqueText while ignoring empty updates', () => {
      const { spawn } = setupSpawn();
      EditorComponentSpawn.uniqueToggle(spawn);
      EditorComponentSpawn.updateUniqueTitle(spawn, 'Boss');
      EditorComponentSpawn.updateUniqueTitle(spawn, '');
      EditorComponentSpawn.updateUniqueText(spawn, 'Strong');
      EditorComponentSpawn.updateUniqueText(spawn, '');
      const qst = LocalizationRead.dicts.get('qst')!;
      expect({
        unique: spawn.unique,
        title: qst.getValue(spawn.uniquetitle_key),
        text: qst.getValue(spawn.uniquetext_key),
      }).toEqual({
        unique: true,
        title: 'Boss',
        text: 'Strong',
      });
    });

    it('clears unique localization keys when uniqueToggle turns off', () => {
      const { spawn } = setupSpawn();
      EditorComponentSpawn.uniqueToggle(spawn);
      EditorComponentSpawn.updateUniqueTitle(spawn, 'Boss');
      EditorComponentSpawn.uniqueToggle(spawn);
      expect({
        unique: spawn.unique,
        titleExists: LocalizationRead.dicts.get('qst')!.keyExists(spawn.uniquetitle_key),
      }).toEqual({ unique: false, titleExists: false });
    });

    it('updates uniqueHealthBase and uniqueHealthHero', () => {
      const { spawn } = setupSpawn();
      EditorComponentSpawn.updateHealth(spawn, '5.5');
      EditorComponentSpawn.updateHealthHero(spawn, '2');
      expect({ base: spawn.uniqueHealthBase, hero: spawn.uniqueHealthHero }).toEqual({ base: 5.5, hero: 2 });
    });

    it('includes existing spawns in monsterTypeChoices', () => {
      setupSpawn();
      expect(EditorComponentSpawn.monsterTypeChoices()).toContainEqual(expect.objectContaining({ key: 'Spawn0' }));
    });

    it('keeps last monster type when no traits exist', () => {
      const { spawn } = setupSpawn();
      EditorComponentSpawn.monsterTypeRemove(spawn, 0);
      expect(spawn.mTypes).toEqual(['MonsterGhoul']);
    });

    it('adds, replaces, and removes extra monster types', () => {
      const { spawn } = setupSpawn();
      EditorComponentSpawn.selectMonsterType(spawn, 'MonsterDeepOne (Base)', 1, false);
      EditorComponentSpawn.selectMonsterType(spawn, 'MonsterGhoul (Base)', 1, true);
      EditorComponentSpawn.monsterTypeRemove(spawn, 1);
      expect(spawn.mTypes).toEqual(['MonsterGhoul']);
    });

    it('lists traitChoices from monster data', () => {
      setupSpawn();
      expect(EditorComponentSpawn.traitChoices()).toEqual(['undead', 'aquatic']);
    });

    it('adds and replaces required and pool monster traits', () => {
      const { spawn } = setupSpawn();
      EditorComponentSpawn.selectMonsterTrait(spawn, false, 'undead');
      EditorComponentSpawn.selectMonsterTrait(spawn, true, 'aquatic');
      EditorComponentSpawn.selectMonsterTraitReplace(spawn, 0, false, 'aquatic');
      EditorComponentSpawn.selectMonsterTraitReplace(spawn, 0, true, 'undead');
      expect({ required: spawn.mTraitsRequired, pool: spawn.mTraitsPool }).toEqual({
        required: ['aquatic'],
        pool: ['undead'],
      });
    });

    it('removes monster traits while preserving at least one type or trait', () => {
      const { spawn } = setupSpawn();
      EditorComponentSpawn.selectMonsterTrait(spawn, false, 'undead');
      EditorComponentSpawn.selectMonsterTrait(spawn, true, 'aquatic');
      EditorComponentSpawn.monsterTraitsRemove(spawn, 0, false);
      EditorComponentSpawn.monsterTraitsRemove(spawn, 0, true);
      EditorComponentSpawn.monsterTraitsRemove(spawn, 0, false);
      expect(spawn.mTypes).toEqual(['MonsterGhoul']);
    });

    it('manages placement choices, additions, replacements, and removals', () => {
      const { spawn } = setupSpawn();
      const hasPlace0 = EditorComponentSpawn.placeChoices().some((p) => p.key === 'MPlace0');
      const created = EditorComponentSpawn.monsterPlaceAddSelection(spawn, 1, -1, '{NEW:MPlace}');
      const replaced = EditorComponentSpawn.monsterPlaceAddSelection(spawn, 1, 0, 'MPlace0');
      const beforeRemove = [...spawn.placement[1]!];
      EditorComponentSpawn.monsterPlaceRemove(spawn, 1, 0);
      expect({
        hasPlace0,
        created,
        replaced,
        beforeRemove,
        afterRemove: spawn.placement[1],
      }).toEqual({
        hasPlace0: true,
        created: 'MPlace1',
        replaced: 'MPlace0',
        beforeRemove: ['MPlace0'],
        afterRemove: [],
      });
    });
  });

  describe('EditorComponentCustomMonster', () => {
    function setupCM() {
      const { game } = setupEditorEnv('MoM');
      const cultist = new MonsterData('MonsterCultist', new Map([['traits', 'humanoid']]), '/tmp');
      const bite = new AttackData('AttackBite', new Map([['attacktype', 'melee']]), '/tmp');
      game.cd.addOrReplace(MonsterData, cultist.sectionName, cultist);
      game.cd.addOrReplace(AttackData, bite.sectionName, bite);
      game.currentQuest!.qd.components.set('Activation0', new QuestData.Activation('Activation0'));

      const cm = new QuestData.CustomMonster('CustomMonster0');
      game.currentQuest!.qd.components.set('CustomMonster0', cm);
      return { game, cm };
    }

    it('lists baseChoices and sets or clears baseMonster while marking stats defined', () => {
      const { cm } = setupCM();
      const hasCultist = EditorComponentCustomMonster.baseChoices().some((c) => c.key === 'MonsterCultist');
      EditorComponentCustomMonster.selectSetBase(cm, 'MonsterCultist (Base)');
      const afterSet = cm.baseMonster;
      EditorComponentCustomMonster.selectSetBase(cm, '{NONE}');
      EditorComponentCustomMonster.selectSetBase(cm, '{NONE}');
      expect({
        hasCultist,
        afterSet,
        baseMonster: cm.baseMonster,
        healthDefined: cm.healthDefined,
        horrorDefined: cm.horrorDefined,
        awarenessDefined: cm.awarenessDefined,
      }).toEqual({
        hasCultist: true,
        afterSet: 'MonsterCultist',
        baseMonster: '',
        healthDefined: true,
        horrorDefined: true,
        awarenessDefined: true,
      });
    });

    it('updates and clears monster name and info in localization', () => {
      const { cm } = setupCM();
      EditorComponentCustomMonster.updateName(cm, 'Elder');
      EditorComponentCustomMonster.updateName(cm, '');
      EditorComponentCustomMonster.updateInfo(cm, 'Ancient');
      EditorComponentCustomMonster.updateInfo(cm, '');
      const qst = LocalizationRead.dicts.get('qst')!;
      const saved = { name: qst.getValue(cm.monstername_key), info: qst.getValue(cm.info_key) };
      EditorComponentCustomMonster.clearName(cm);
      EditorComponentCustomMonster.clearInfo(cm);
      expect({
        saved,
        nameExists: qst.keyExists(cm.monstername_key),
        infoExists: qst.keyExists(cm.info_key),
      }).toEqual({
        saved: { name: 'Elder', info: 'Ancient' },
        nameExists: false,
        infoExists: false,
      });
    });

    it('manages D2E activations via activationChoices, selectAddActivation, and removeActivation', () => {
      const { cm } = setupCM();
      const hasAct0 = EditorComponentCustomMonster.activationChoices().some((c) => c.key === 'Activation0');
      const created = EditorComponentCustomMonster.selectAddActivation(cm, -1, '{NEW:Activation}');
      const replaced = EditorComponentCustomMonster.selectAddActivation(cm, 0, 'Activation0');
      const during = [...cm.activations];
      EditorComponentCustomMonster.removeActivation(cm, 0);
      expect({ hasAct0, created, replaced, during, afterRemove: cm.activations }).toEqual({
        hasAct0: true,
        created: 'Activation1',
        replaced: 'Activation0',
        during: ['0'],
        afterRemove: [],
      });
    });

    it('manages MoM activation events via mansionsActivationChoices and selectSetActivation', () => {
      const { cm } = setupCM();
      const hasEvent0 = EditorComponentCustomMonster.mansionsActivationChoices().some((c) => c.key === 'Event0');
      const created = EditorComponentCustomMonster.selectSetActivation(cm, '{NEW:Event}');
      const cleared = EditorComponentCustomMonster.selectSetActivation(cm, '');
      expect({ hasEvent0, created, cleared, activations: cm.activations }).toEqual({
        hasEvent0: true,
        created: 'Event1',
        cleared: '',
        activations: [],
      });
    });

    it('adds and removes traits', () => {
      const { cm } = setupCM();
      const choices = EditorComponentCustomMonster.traitChoices();
      EditorComponentCustomMonster.selectAddTraits(cm, 'humanoid');
      const added = [...cm.traits];
      EditorComponentCustomMonster.removeTrait(cm, 0);
      expect({ choices, added, afterRemove: cm.traits }).toEqual({
        choices: ['humanoid'],
        added: ['humanoid'],
        afterRemove: [],
      });
    });

    it('updates and clears health, horror, and awareness stats', () => {
      const { cm } = setupCM();
      EditorComponentCustomMonster.updateHealth(cm, '4');
      EditorComponentCustomMonster.updateHealthHero(cm, '1.5');
      EditorComponentCustomMonster.updateHorror(cm, '3');
      EditorComponentCustomMonster.updateAwareness(cm, '2');
      const setStats = {
        healthBase: cm.healthBase,
        healthPerHero: cm.healthPerHero,
        horror: cm.horror,
        awareness: cm.awareness,
      };
      EditorComponentCustomMonster.clearHealth(cm);
      EditorComponentCustomMonster.clearHorror(cm);
      EditorComponentCustomMonster.clearAwareness(cm);
      expect({
        setStats,
        healthDefined: cm.healthDefined,
        horrorDefined: cm.horrorDefined,
        awarenessDefined: cm.awarenessDefined,
      }).toEqual({
        setStats: { healthBase: 4, healthPerHero: 1.5, horror: 3, awareness: 2 },
        healthDefined: false,
        horrorDefined: false,
        awarenessDefined: false,
      });
    });

    it('creates, updates, and removes investigator attacks by index and key', () => {
      const { cm } = setupCM();
      const types = EditorComponentCustomMonster.attackTypeChoices();
      const atk1 = EditorComponentCustomMonster.newInvestigatorAttack(cm, 'melee');
      const atk2 = EditorComponentCustomMonster.newInvestigatorAttack(cm, 'melee');
      EditorComponentCustomMonster.updateAttack(cm, 'melee', 0, 'Slash');
      EditorComponentCustomMonster.updateAttack(cm, 'melee', 1, '');
      const countAfterEmpty = cm.investigatorAttacks.get('melee')!.length;
      EditorComponentCustomMonster.updateAttack(cm, 'melee', 0, '');
      const hasAfterAllEmpty = cm.investigatorAttacks.has('melee');

      const atk3 = EditorComponentCustomMonster.newInvestigatorAttack(cm, 'melee');
      EditorComponentCustomMonster.removeInvestigatorAttack(cm, 'melee', atk2);
      EditorComponentCustomMonster.removeInvestigatorAttack(cm, 'melee', atk3);
      const afterKeyRemove = [...(cm.investigatorAttacks.get('melee') ?? [])];
      EditorComponentCustomMonster.removeInvestigatorAttackType(cm, 'melee');

      expect({
        types,
        atk1HasPrefix: atk1.key.includes('Attack_melee_1'),
        countAfterEmpty,
        hasAfterAllEmpty,
        afterKeyRemove,
        hasAfterTypeRemove: cm.investigatorAttacks.has('melee'),
      }).toEqual({
        types: ['melee'],
        atk1HasPrefix: true,
        countAfterEmpty: 1,
        hasAfterAllEmpty: false,
        afterKeyRemove: [],
        hasAfterTypeRemove: false,
      });
    });

    it('sets and clears imagePath and imagePlace', () => {
      const { cm } = setupCM();
      EditorComponentCustomMonster.selectImage(cm, 'img/m.png');
      EditorComponentCustomMonster.clearImage(cm);
      EditorComponentCustomMonster.selectImagePlace(cm, 'img/p.png');
      EditorComponentCustomMonster.clearImagePlace(cm);
      expect({ imagePath: cm.imagePath, imagePlace: cm.imagePlace }).toEqual({ imagePath: '', imagePlace: '' });
    });

    it('assigns new and existing evade and horror events', () => {
      const { cm } = setupCM();
      const hasEvent0 = EditorComponentCustomMonster.eventChoices().some((c) => c.key === 'Event0');
      expect({
        hasEvent0,
        newEvade: EditorComponentCustomMonster.selectSetEvade(cm, '{NEW:Event}'),
        existingEvade: EditorComponentCustomMonster.selectSetEvade(cm, 'Event0'),
        newHorror: EditorComponentCustomMonster.selectSetHorror(cm, '{NEW:Event}'),
        existingHorror: EditorComponentCustomMonster.selectSetHorror(cm, 'Event0'),
      }).toEqual({
        hasEvent0: true,
        newEvade: 'Event1',
        existingEvade: 'Event0',
        newHorror: 'Event2',
        existingHorror: 'Event0',
      });
    });
  });

  describe('EditorComponentEvent', () => {
    function setupEventEnv(kind: 'MoM' | 'D2E' = 'MoM') {
      const { game, questDir } = setupEditorEnv(kind);
      game.cd.addOrReplace(MonsterData, 'MonsterRat', new MonsterData('MonsterRat', new Map(), '/tmp'));
      game.cd.addOrReplace(AudioData, 'AudioScream', new AudioData('AudioScream', new Map(), '/tmp', null));
      File.writeAllBytes(Path.combine(questDir, 'music/theme.ogg'), new Uint8Array([1, 2, 3]));

      const ev = game.currentQuest!.qd.components.get('Event0') as QuestData.Event;
      game.currentQuest!.qd.components.set('Custom0', new QuestData.CustomMonster('Custom0'));
      game.currentQuest!.qd.components.set('Spawn0', new QuestData.Spawn('Spawn0'));
      const tile = new QuestData.Tile('Tile0');
      tile.tileSideName = 'MissingSide';
      game.currentQuest!.qd.components.set('Tile0', tile);
      game.currentQuest!.qd.components.set('UI0', new QuestData.UI('UI0'));
      return { game, ev };
    }

    it('updates dialogText, enables display, and creates default button on updateText', () => {
      const { ev } = setupEventEnv();
      EditorComponentEvent.updateText(ev, 'Line1\\n{c:Tile0}');
      expect({
        dialogText: EditorComponentEvent.dialogText(ev),
        display: ev.display,
        buttonCount: ev.buttons.length,
      }).toEqual({
        dialogText: 'Line1\\n{c:Tile0}',
        display: true,
        buttonCount: 1,
      });
    });

    it('formats preview text and falls back to #FFFFFF for invalid button color', () => {
      const { ev } = setupEventEnv();
      EditorComponentEvent.updateText(ev, 'Line1\\n{c:Tile0}');
      EditorComponentEvent.updateText(ev, 'Line1\\nLine2');
      ev.buttons[0]!.color = 'notacolor';
      const prev = EditorComponentEvent.preview(ev);
      expect({ text: prev.text, colour: prev.buttons[0]!.colour }).toEqual({
        text: 'Line1\nLine2',
        colour: '#FFFFFF',
      });
    });

    it('disables display when updateText receives empty string', () => {
      const { ev } = setupEventEnv();
      EditorComponentEvent.updateText(ev, 'Line1');
      EditorComponentEvent.updateText(ev, '');
      expect(ev.display).toBe(false);
    });

    it('includes Mythos, Var flags, and Defeated triggers in MoM triggerChoices', () => {
      const { ev } = setupEventEnv('MoM');
      ev.operations = [Object.assign(new VarOperation(), { var: '@flag', operation: '=', value: '1' })];
      expect(EditorComponentEvent.triggerChoices()).toEqual(
        expect.arrayContaining(
          ['Mythos', 'Varflag', 'DefeatedCustom0', 'DefeatedSpawn0'].map((value) => expect.objectContaining({ value })),
        ),
      );
    });

    it('includes DefeatedUnique triggers in D2E triggerChoices', () => {
      const { game } = setupEventEnv('D2E');
      game.gameType = new TestGameType('D2E');
      expect(EditorComponentEvent.triggerChoices().some((t) => t.value.startsWith('DefeatedUnique'))).toBe(true);
    });

    it('sets event trigger via selectEventTrigger', () => {
      const { ev } = setupEventEnv();
      EditorComponentEvent.selectEventTrigger(ev, 'StartRound');
      expect(ev.trigger).toBe('StartRound');
    });

    it('lists music files and AudioData in audioChoices and sets event audio', () => {
      const { ev } = setupEventEnv();
      const audios = EditorComponentEvent.audioChoices();
      EditorComponentEvent.selectEventAudio(ev, 'AudioScream');
      expect({
        hasTheme: audios.some((a) => a.value.endsWith('theme.ogg')),
        hasScream: audios.some((a) => a.value === 'AudioScream'),
        selected: ev.audio,
      }).toEqual({ hasTheme: true, hasScream: true, selected: 'AudioScream' });
    });

    it('adds and removes music entries', () => {
      const { ev } = setupEventEnv();
      EditorComponentEvent.selectMusic(ev, 0, 'theme.ogg');
      const afterAdd = [...ev.music];
      EditorComponentEvent.removeMusic(ev, 0);
      expect({ afterAdd, afterRemove: ev.music }).toEqual({
        afterAdd: ['theme.ogg'],
        afterRemove: [],
      });
    });

    it('sets heroListName, maxHeroes, and minHeroes', () => {
      const { ev } = setupEventEnv();
      EditorComponentEvent.selectEventHighlight(ev, 'Event0');
      EditorComponentEvent.selectEventHeroCount(ev, true, '4');
      EditorComponentEvent.selectEventHeroCount(ev, false, '2');
      expect({ heroListName: ev.heroListName, maxHeroes: ev.maxHeroes, minHeroes: ev.minHeroes }).toEqual({
        heroListName: 'Event0',
        maxHeroes: 4,
        minHeroes: 2,
      });
    });

    it('manages visibilityChoices and adds/removes visible and hidden components', () => {
      const { game, ev } = setupEventEnv('MoM');
      const hasBoard = EditorComponentEvent.visibilityChoices(false).some((v) => v.value === '#boardcomponents');
      EditorComponentEvent.selectAddVisibility(ev, true, -1, '{NEW:Tile}');
      EditorComponentEvent.selectAddVisibility(ev, true, 0, '{NEW:Token}');
      EditorComponentEvent.selectAddVisibility(ev, false, -1, '{NEW:UI}');
      EditorComponentEvent.selectAddVisibility(ev, false, -1, '{NEW:QItem}');
      EditorComponentEvent.removeVisibility(ev, 0, true);
      EditorComponentEvent.removeVisibility(ev, 0, false);

      game.gameType = new TestGameType('D2E');
      const hasDoor = EditorComponentEvent.visibilityChoices(true).some((v) => v.value === '{NEW:Door}');
      EditorComponentEvent.selectAddVisibility(ev, true, -1, '{NEW:Door}');
      expect({
        hasBoard,
        hasDoor,
        addCount: ev.addComponents.length,
        removeCount: ev.removeComponents.length,
      }).toEqual({ hasBoard: true, hasDoor: true, addCount: 1, removeCount: 1 });
    });

    it('toggles randomEvents', () => {
      const { ev } = setupEventEnv();
      EditorComponentEvent.toggleRandom(ev);
      expect(ev.randomEvents).toBe(true);
    });

    it('sets numeric quota, quotaVar, and resets quotaVar with setQuotaInt', () => {
      const { ev } = setupEventEnv();
      EditorComponentEvent.setQuota(ev, '3');
      const quota = ev.quota;
      EditorComponentEvent.selectQuotaVar(ev, 'qVar');
      const quotaVar = ev.quotaVar;
      EditorComponentEvent.setQuotaInt(ev);
      expect({ quota, quotaVar, afterInt: ev.quotaVar }).toEqual({
        quota: 3,
        quotaVar: 'qVar',
        afterInt: '',
      });
    });

    it.each([
      ['!!!', ''],
      ['%pct', '%pct'],
      ['@at', '@at'],
      ['1num', 'var1num'],
    ] as const)('sanitizes newQuotaVar("%s") to "%s"', (input, expected) => {
      const { ev } = setupEventEnv();
      EditorComponentEvent.newQuotaVar(ev, input);
      expect(ev.quotaVar).toBe(expected);
    });

    it('adds buttons, sets colour, updates labels, and manages next events', () => {
      const { ev } = setupEventEnv();
      EditorComponentEvent.addButton(ev);
      const hasColours = EditorComponentEvent.colourChoices().length > 0;
      EditorComponentEvent.selectButtonColour(ev, 2, 'red');
      EditorComponentEvent.updateButtonLabel(ev, 2, 'Go');
      EditorComponentEvent.updateButtonLabel(ev, 2, '');
      const hasPuzzleNew = EditorComponentEvent.nextEventChoices().some((c) => c.value === '{NEW:Puzzle}');
      EditorComponentEvent.selectAddEvent(ev, 0, 2, false, '{NEW:Event}');
      EditorComponentEvent.selectAddEvent(ev, 0, 2, false, '{NEW:Spawn}');
      EditorComponentEvent.selectAddEvent(ev, 0, 2, false, '{NEW:Puzzle}');
      EditorComponentEvent.selectAddEvent(ev, 0, 2, true, 'Event0');
      const colorBeforeRemove = ev.buttons[1]!.color;
      EditorComponentEvent.removeEvent(ev, 0, 2);
      EditorComponentEvent.removeButton(ev);
      expect({ hasColours, hasPuzzleNew, colorBeforeRemove, buttonCount: ev.buttons.length }).toEqual({
        hasColours: true,
        hasPuzzleNew: true,
        colorBeforeRemove: 'red',
        buttonCount: 1,
      });
    });

    it('sets conditionFailedAction only when button has VarTests', () => {
      setupEventEnv();
      const btn = new QuestButtonData(StringKey.NULL);
      EditorComponentEvent.setConditionFailedAction(btn, QuestButtonAction.HIDE);
      const whenEmpty = btn.rawConditionFailedAction;
      btn.tests.add(new VarOperation());
      EditorComponentEvent.setConditionFailedAction(btn, QuestButtonAction.HIDE);
      expect({ whenEmpty, whenHasTests: btn.rawConditionFailedAction }).toEqual({
        whenEmpty: null,
        whenHasTests: QuestButtonAction.HIDE,
      });
    });

    it('toggles spawnLocationType between HIGHLIGHT and UNUSED', () => {
      const { game } = setupEventEnv();
      const spawn = game.currentQuest!.qd.components.get('Spawn0') as QuestData.Spawn;
      const initial = EditorComponentEvent.spawnLocationType(spawn);
      EditorComponentEvent.spawnPositionTypeCycle(spawn);
      expect([initial, EditorComponentEvent.spawnLocationType(spawn)]).toEqual(['HIGHLIGHT', 'UNUSED']);
    });

    it('cycles event locationType through CAMERA, HIGHLIGHT, MIN_CAM, MAX_CAM, UNUSED', () => {
      const { ev } = setupEventEnv();
      const states: string[] = [EditorComponentEvent.locationType(ev)];
      for (let i = 0; i < 5; i++) {
        EditorComponentEvent.positionTypeCycle(ev);
        states.push(EditorComponentEvent.locationType(ev));
      }
      expect(states).toEqual(['UNUSED', 'CAMERA', 'HIGHLIGHT', 'MIN_CAM', 'MAX_CAM', 'UNUSED']);
    });
  });

  describe('EditorComponentVarTestsUtil', () => {
    function setupVarEnv() {
      const { game } = setupEditorEnv('D2E');
      game.cd.addOrReplace(HeroData, 'HeroGrisban', new HeroData('HeroGrisban', new Map(), '/tmp'));
      game.cd.allPacks.push({ id: 'PackA' } as never);
      const peril = new PerilData('Peril0', new Map());
      peril.operations = [Object.assign(new VarOperation(), { var: '$perilVar', operation: '=', value: '1' })];
      game.cd.addOrReplace(PerilData, peril.sectionName, peril);
      return { game };
    }

    it('extracts operation vars when event tests is null', () => {
      const { game } = setupVarEnv();
      const ev = game.currentQuest!.qd.components.get('Event0') as QuestData.Event;
      ev.operations = [
        Object.assign(new VarOperation(), { var: 'score', operation: '=', value: 'otherVar' }),
        Object.assign(new VarOperation(), { var: 'x', operation: '=', value: '#round' }),
      ];
      ev.tests = null;
      expect(EditorComponentVarTestsUtil.extractVarsFromEvent(ev)).toEqual(new Set(['score', 'otherVar', 'x']));
    });

    it('extracts VarTests and quotaVar while excluding # built-ins', () => {
      const { game } = setupVarEnv();
      const ev = game.currentQuest!.qd.components.get('Event0') as QuestData.Event;
      ev.operations = [Object.assign(new VarOperation(), { var: 'score', operation: '=', value: 'otherVar' })];
      ev.tests = new VarTests();
      ev.tests.add(Object.assign(new VarOperation(), { var: 'flag', operation: '==', value: 'rhsVar' }));
      ev.tests.add(new VarTestsLogicalOperator());
      ev.tests.add(Object.assign(new VarOperation(), { var: '#monsters', operation: '>', value: '-1' }));
      ev.quotaVar = 'qLimit';
      expect(EditorComponentVarTestsUtil.extractVarsFromEvent(ev)).toEqual(
        new Set(['score', 'otherVar', 'flag', 'rhsVar', 'qLimit']),
      );
    });

    it('includes peril vars, pack hashes, heroes, and sentinel options in choice lists', () => {
      setupVarEnv();
      expect({
        hasPerilVar: EditorComponentVarTestsUtil.questVars().includes('$perilVar'),
        hasPackHash: EditorComponentVarTestsUtil.hashValues().includes('#PackA'),
        hasHeroHash: EditorComponentVarTestsUtil.testVarChoices().includes('#HeroGrisban'),
        hasNewAssign: EditorComponentVarTestsUtil.assignVarChoices().includes('{NEW}'),
        hasNumberVal: EditorComponentVarTestsUtil.valueChoices().includes('{NUMBER}'),
      }).toEqual({
        hasPerilVar: true,
        hasPackHash: true,
        hasHeroHash: true,
        hasNewAssign: true,
        hasNumberVal: true,
      });
    });

    it('sanitizes variable names in newVar for tests and operations', () => {
      setupVarEnv();
      const testable = new QuestData.Event('TestOps');
      testable.tests = new VarTests();
      EditorComponentVarTestsUtil.newVar('!!!', testable, true);
      EditorComponentVarTestsUtil.newVar('%pct', testable, true);
      EditorComponentVarTestsUtil.newVar('@at', testable, true);
      EditorComponentVarTestsUtil.newVar('1bad', testable, false);
      expect({
        testCount: testable.tests.varTestsComponents.length,
        opCount: testable.operations.length,
      }).toEqual({ testCount: 3, opCount: 1 });
    });

    it('updates VarOperation operator and numeric/#rand values', () => {
      setupVarEnv();
      const op = new VarOperation('x,=,0');
      EditorComponentVarTestsUtil.selectSetOp(op, '+');
      EditorComponentVarTestsUtil.selectSetValue(op, 'foo');
      EditorComponentVarTestsUtil.setNumValue(op, '#rand0');
      const randZero = op.value;
      EditorComponentVarTestsUtil.setNumValue(op, '#rand6');
      const randSix = op.value;
      EditorComponentVarTestsUtil.setNumValue(op, '2.5');
      expect({ operator: op.operation, randZero, randSix, numeric: op.value }).toEqual({
        operator: '+',
        randZero: '#rand1',
        randSix: '#rand6',
        numeric: '2.5',
      });
    });

    it('ignores missing op and removes matching op in removeAssignOp', () => {
      setupVarEnv();
      const testable = new QuestData.Event('TestOps');
      const op = new VarOperation('x,=,1');
      testable.operations.push(op);
      EditorComponentVarTestsUtil.removeAssignOp(testable, new VarOperation());
      const afterMiss = testable.operations.length;
      EditorComponentVarTestsUtil.removeAssignOp(testable, op);
      expect({ afterMiss, afterRemove: testable.operations.length }).toEqual({ afterMiss: 1, afterRemove: 0 });
    });

    it.each([
      [0, { up: false, down: false }],
      [1, { up: false, down: true }],
      [2, { up: false, down: false }],
      [3, { up: true, down: false }],
      [4, { up: false, down: false }],
    ] as const)('computes moves(%i) in VarTests', (idx, expected) => {
      setupVarEnv();
      const vt = new VarTests();
      vt.varTestsComponents.push(
        new VarTestsParenthesis('('),
        Object.assign(new VarOperation(), { var: 'a', operation: '>', value: '0' }),
        new VarTestsLogicalOperator(),
        Object.assign(new VarOperation(), { var: 'b', operation: '>', value: '0' }),
        new VarTestsParenthesis(')'),
      );
      expect(EditorComponentVarTestsUtil.moves(vt, idx)).toEqual(expected);
    });

    it('adds parentheses and handles out-of-range and valid removeOp', () => {
      setupVarEnv();
      const testable = new QuestData.Event('TestOps');
      testable.tests = new VarTests();
      EditorComponentVarTestsUtil.selectAddParenthesis(testable);
      EditorComponentVarTestsUtil.removeOp(testable.tests, 99);
      EditorComponentVarTestsUtil.removeOp(testable.tests, 1);
      expect(testable.tests.varTestsComponents.length).toBe(0);
    });
  });

  describe('QuestEditSelection', () => {
    it('returns a Map from copyList', () => {
      setupEditorEnv('MoM');
      expect(QuestEditSelection.copyList()).toBeInstanceOf(Map);
    });

    it('creates Editor directory when missing and copies external quest', () => {
      setupEditorEnv('MoM');
      const srcOutside = '/AppData/Valkyrie/MoM/OutsideQuest';
      Directory.createDirectory(srcOutside);
      File.writeAllText(
        Path.combine(srcOutside, 'quest.ini'),
        '[Quest]\nname=Outside\nformat=21\ntype=MoM\ndefaultlanguage=English\n',
      );
      Directory.delete('/AppData/Valkyrie/MoM/Editor', true);

      const copy0 = new QuestEditSelection().copy(srcOutside);
      expect(Directory.exists(copy0)).toBe(true);
    });

    it.each([
      ['', true],
      ['bad/name', true],
      ['TestQuest', true],
      ['FreshQuest', false],
    ] as const)('validates newQuestError("%s")', (name, expectError) => {
      setupEditorEnv('MoM');
      expect(QuestEditSelection.newQuestError(name, null) !== null).toBe(expectError);
    });

    it('returns null for invalid quest name and creates hidden quest.ini for valid name', () => {
      setupEditorEnv('MoM');
      const sel = new QuestEditSelection();
      const invalid = sel.tryCreateQuest('', 'Name');
      const created = sel.tryCreateQuest('FreshQuest', '', '/AppData/Valkyrie/MoM/Campaigns/C1');
      expect({
        invalid,
        created,
        ini: File.readAllText(created! + '/quest.ini'),
      }).toEqual({
        invalid: null,
        created: '/AppData/Valkyrie/MoM/Campaigns/C1/FreshQuest',
        ini: expect.stringContaining('hidden=True'),
      });
    });

    it('copies quest with (Copy) suffix and subdirectories', () => {
      const { questDir } = setupEditorEnv('MoM');
      Directory.createDirectory(Path.combine(questDir, 'sub'));
      File.writeAllText(Path.combine(questDir, 'sub/note.txt'), 'hi');
      File.writeAllText(
        Path.combine(questDir, 'quest.ini'),
        '[Quest]\nname=MyQuest\nformat=21\ntype=MoM\ndefaultlanguage=English\n',
      );

      const copy1 = new QuestEditSelection().copy(questDir);
      expect({
        inEditor: copy1.includes('Editor'),
        hasCopyName: File.readAllText(copy1 + '/quest.ini').includes('name=MyQuest (Copy)'),
        hasSubFile: File.exists(copy1 + '/sub/note.txt'),
      }).toEqual({ inEditor: true, hasCopyName: true, hasSubFile: true });
    });

    it('extracts .valkyrie package and quits with editor-copy-failed if extracted quest is missing', () => {
      setupEditorEnv('MoM');
      const extractSpy = vi.spyOn(ExtractManager, 'extractSinglePackageFull').mockImplementation(() => '');
      const quitSpy = vi.spyOn(Application, 'quit').mockImplementation(() => {});
      new QuestEditSelection().copy('/AppData/Valkyrie/MoM/Downloads/Fake.valkyrie');
      expect({
        extracted: extractSpy.mock.calls.length > 0,
        quitArgs: quitSpy.mock.calls[0],
      }).toEqual({
        extracted: true,
        quitArgs: ['editor-copy-failed', '/AppData/Valkyrie/MoM/Downloads/Fake.valkyrie', expect.any(String)],
      });
    });

    it('forgets versions and deletes quest directory in delete()', () => {
      const { questDir } = setupEditorEnv('MoM');
      const sel = new QuestEditSelection();
      const copy1 = sel.copy(questDir);
      const forgetSpy = vi.spyOn(QuestEditorVersions, 'forget').mockImplementation(() => {});
      sel.delete(copy1);
      expect({
        forgotWith: forgetSpy.mock.calls[0],
        exists: Directory.exists(copy1),
      }).toEqual({ forgotWith: [copy1], exists: false });
    });

    it('catches Directory.delete errors without throwing', () => {
      const { questDir } = setupEditorEnv('MoM');
      vi.spyOn(Directory, 'delete').mockImplementation(() => {
        throw new Error('locked');
      });
      expect(() => new QuestEditSelection().delete(questDir)).not.toThrow();
    });

    it('quits with editor-new-failed when createDirectory throws in tryCreateQuest', () => {
      setupEditorEnv('MoM');
      const quitSpy = vi.spyOn(Application, 'quit').mockImplementation(() => {});
      Directory.createDirectory('/AppData/Valkyrie/MoM/Campaigns/C2');
      vi.spyOn(Directory, 'createDirectory').mockImplementationOnce(() => {
        throw new Error('disk full');
      });
      new QuestEditSelection().tryCreateQuest('FailQuest', 'Fail', '/AppData/Valkyrie/MoM/Campaigns/C2');
      expect(quitSpy).toHaveBeenCalledWith('editor-new-failed', expect.any(String), expect.any(String));
    });

    it('navigates to main menu on cancel()', () => {
      setupEditorEnv('MoM');
      const menuSpy = vi.spyOn(GameStateManager, 'mainMenu').mockImplementation(() => {});
      QuestEditSelection.cancel();
      expect(menuSpy).toHaveBeenCalled();
    });
  });

  describe('QuestEditor', () => {
    it('enables editMode and loads currentQuest on begin()', () => {
      const { game, questDir } = setupEditorEnv('MoM');
      QuestEditor.begin(questDir);
      expect({ editMode: game.editMode, hasQuest: game.currentQuest !== null }).toEqual({
        editMode: true,
        hasQuest: true,
      });
    });

    it('builds filesToSave with null qst, empty-source component, and excludes PerilData', () => {
      const { game } = setupEditorEnv('MoM');
      const noSourceEv = addEvent(game, 'EventNoSource', '');
      game.currentQuest!.qd.components.set('PerilIgnore', new PerilData('PerilIgnore', new Map()));

      const filesNoQst = QuestEditor.filesToSave(
        game.currentQuest!.qd,
        null,
        new Map([
          [QUEST_SELECTION, '[Quest]\nformat=21\n'],
          [noSourceEv.sectionName, '[EventNoSource]\n'],
        ]),
      );
      const questIni = filesNoQst.data.get('quest.ini')!;
      expect({
        locSize: filesNoQst.localization.size,
        hasNoSource: questIni.includes('[EventNoSource]'),
        hasPeril: questIni.includes('PerilIgnore'),
      }).toEqual({ locSize: 0, hasNoSource: true, hasPeril: false });
    });

    it('saves quest cleanly including special quote/pipe localization text', () => {
      const { questDir } = setupEditorEnv('MoM');
      vi.spyOn(QuestEditorVersions, 'beforeSave').mockImplementation(() => null);
      QuestEditor.begin(questDir);
      LocalizationRead.updateScenarioText('special.key', 'Say "hi",|||end');
      QuestEditor.save();
      expect({
        problems: QuestEditor.lastSaveProblems,
        unstable: QuestEditor.lastSaveUnstable,
      }).toEqual({ problems: [], unstable: [] });
    });

    it('stops save early when filesToSave reports unreadable entries', () => {
      const { questDir } = setupEditorEnv('MoM');
      vi.spyOn(QuestEditorVersions, 'beforeSave').mockImplementation(() => null);
      QuestEditor.begin(questDir);
      vi.spyOn(QuestEditor, 'filesToSave').mockReturnValueOnce({
        localization: new Map(),
        data: new Map(),
        unreadable: ['Localization.English.txt: bad'],
      });
      QuestEditor.save();
      expect(QuestEditor.lastSaveProblems).toEqual(['Localization.English.txt: bad']);
    });

    it('rolls back and quits when writing localization throws', () => {
      const { questDir } = setupEditorEnv('MoM');
      vi.spyOn(QuestEditorVersions, 'beforeSave').mockImplementation(() => null);
      QuestEditor.begin(questDir);
      const quitSpy = vi.spyOn(Application, 'quit').mockImplementation(() => {});
      vi.spyOn(File, 'writeAllText').mockImplementationOnce(() => {
        throw new Error('io err');
      });
      QuestEditor.save();
      expect({
        problems: QuestEditor.lastSaveProblems,
        quitCalled: quitSpy.mock.calls.length > 0,
      }).toEqual({
        problems: expect.arrayContaining(['Localization.English.txt']),
        quitCalled: true,
      });
    });

    it('rolls back and quits when writing data file throws', () => {
      const { questDir } = setupEditorEnv('MoM');
      vi.spyOn(QuestEditorVersions, 'beforeSave').mockImplementation(() => null);
      QuestEditor.begin(questDir);
      vi.spyOn(Application, 'quit').mockImplementation(() => {});
      const origWriteAllText = File.writeAllText.bind(File);
      vi.spyOn(File, 'writeAllText').mockImplementation((p: string, text: string) => {
        if (p.endsWith('quest.ini')) throw new Error('data write err');
        origWriteAllText(p, text);
      });
      QuestEditor.save();
      expect(QuestEditor.lastSaveProblems).toContain('quest.ini');
    });

    it('rolls back and removes newly created files when readBack reports instability', () => {
      const { game, questDir } = setupEditorEnv('MoM');
      vi.spyOn(QuestEditorVersions, 'beforeSave').mockImplementation(() => null);
      QuestEditor.begin(questDir);
      addEvent(game, 'EventExtra', 'extra.ini');
      vi.spyOn(QuestEditor, 'readBack').mockReturnValueOnce(['quest.ini']);
      QuestEditor.save();
      expect({
        unstable: QuestEditor.lastSaveUnstable,
        extraExists: File.exists(Path.combine(questDir, 'extra.ini')),
      }).toEqual({ unstable: ['quest.ini'], extraExists: false });
    });

    it('returns quest.ini from readBack when qst dictionary is absent', () => {
      const { game } = setupEditorEnv('MoM');
      const files = QuestEditor.filesToSave(game.currentQuest!.qd, null);
      LocalizationRead.dicts.delete('qst');
      expect(QuestEditor.readBack('/nonexistent/folder', files)).toEqual(['quest.ini']);
    });

    it('reloads quest when currentQuest is null', () => {
      const { game, questDir } = setupEditorEnv('MoM');
      game.currentQuest = null;
      QuestEditor.reload(questDir);
      expect(game.currentQuest).not.toBeNull();
    });

    it('includes quest.ini in filesToSave even when no component has source quest.ini', () => {
      setupEditorEnv('MoM');
      expect(QuestEditor.filesToSave().data.has('quest.ini')).toBe(true);
    });

    it('detects file content differences in readBack', () => {
      const { questDir } = setupEditorEnv('MoM');
      const currentFiles = QuestEditor.filesToSave();
      const staleFiles = {
        localization: new Map(currentFiles.localization),
        data: new Map(currentFiles.data).set('events.ini', 'different'),
        unreadable: [],
      };
      expect(QuestEditor.readBack(questDir, staleFiles)).toContain('events.ini');
    });

    it('returns quest.ini from readBack when folder does not exist', () => {
      setupEditorEnv('MoM');
      expect(QuestEditor.readBack('/nonexistent/folder', QuestEditor.filesToSave())).toEqual(['quest.ini']);
    });

    it('removes unreferenced string keys in removeUnusedStringKeys', () => {
      const locLines = ['.,English', 'used.key,Used', 'unused.key,Unused'];
      QuestEditor.removeUnusedStringKeys(locLines, 'text={qst:used.key}');
      expect(locLines).toEqual(['.,English', 'used.key,Used']);
    });
  });
});
