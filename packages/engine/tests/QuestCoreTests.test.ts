import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ActivationData,
  Application,
  AttackData,
  AudioData,
  Color,
  ContentData,
  DictionaryI18n,
  Directory,
  EventManager,
  File,
  Game,
  HeadlessUI,
  HeroData,
  ImageData,
  IniRead,
  ItemData,
  LocalizationRead,
  MonsterData,
  NextStageButton,
  NoGameType,
  Path,
  Quest,
  QuestData,
  QuestListMode,
  QuestsManager,
  Resources,
  SaveManager,
  SkillData,
  StringKey,
  TileSideData,
  TokenData,
  ValkyrieDebug,
  Vector2,
  VirtualFileSystem,
  setFileSystem,
} from '../src/index.ts';
import { QuestActivation, QuestMonster } from '../src/Quest/QuestMonster.ts';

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
  override tilePixelPerSquare(): number {
    return 100;
  }
  override monstersGrouped(): boolean {
    return this.kind === 'D2E';
  }
}

function makePngBytes(width = 100, height = 100): Uint8Array {
  const buf = new Uint8Array(25);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  buf[24] = 8;
  return buf;
}

function setupQuestEnv(kind: 'MoM' | 'D2E' = 'D2E'): { game: Game; questDir: string } {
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
        'ROUND,Round {0}',
        'CONTINUE,Continue',
        'MONSTER_MASTER_X,Master {0}',
        'PHASE_INVESTIGATOR,Investigator Phase',
        'PHASE_MYTHOS,Mythos Phase',
      ],
      'English',
    ),
  );
  LocalizationRead.dicts.set(
    'qst',
    new DictionaryI18n(
      [
        '.,English',
        'quest.name,Test Quest',
        'custom.name,Custom Beast',
        'custom.info,Custom Info',
        'act.ability,Special Ability',
        'act.master,Master Act',
        'act.minion,Minion Act',
        'act.move,Move 2',
        'act.movebtn,Sprint',
        'hero.a,Hero A',
        'hero.b,Hero B',
        'mon.base,Base Goblin',
        'mon.info,Base Info',
        'item.sword,Sword',
        'tile.hall,Hall',
        'CustomMonsterOwn.name,Custom Beast',
        'CustomMonsterOwn.info,Custom Info',
        'ActivationFull.ability,Special Ability',
        'ActivationFull.master,Master Act',
        'ActivationFull.minion,Minion Act',
        'ActivationFull.move,Move 2',
        'ActivationFull.movebutton,Sprint',
        'ActivationCustom.minion,Minion Act',
      ],
      'English',
    ),
  );

  const game = new Game();
  game.version = '1.0.0';
  game.currentLang = 'English';
  game.gameType = new TestGameType(kind);
  game.cd = new ContentData('/AppData/Valkyrie/Content');
  game.ui = new HeadlessUI();
  game.questsList = { quest_list_mode: QuestListMode.LOCAL } as unknown as QuestsManager;
  game.moraleDisplay = { update() {} } as unknown as Game['moraleDisplay'];
  Game.game = game;

  const questDir = `/AppData/Valkyrie/${kind}/Editor/TestQuest`;
  Directory.createDirectory(questDir);
  File.writeAllBytes(Path.combine(questDir, 'img.png'), makePngBytes(200, 100));
  File.writeAllBytes(Path.combine(questDir, 'place.png'), makePngBytes(150, 150));
  File.writeAllText(
    Path.combine(questDir, 'quest.ini'),
    `[Quest]\nformat=21\ntype=${kind}\ndefaultlanguage=English\nminhero=1\nmaxhero=4\n\n[QuestText]\nLocalization.English.txt\n\n[QuestData]\nevents.ini\n`,
  );
  File.writeAllText(
    Path.combine(questDir, 'Localization.English.txt'),
    [
      '.,English',
      'quest.name,Test Quest',
      'custom.name,Custom Beast',
      'custom.info,Custom Info',
      'act.ability,Special Ability',
      'act.master,Master Act',
      'act.minion,Minion Act',
      'act.move,Move 2',
      'act.movebtn,Sprint',
      'hero.a,Hero A',
      'hero.b,Hero B',
      'mon.base,Base Goblin',
      'mon.info,Base Info',
      'item.sword,Sword',
      'tile.hall,Hall',
      'CustomMonsterOwn.monstername,Custom Beast',
      'CustomMonsterOwn.info,Custom Info',
      'ActivationFull.ability,Special Ability',
      'ActivationFull.master,Master Act',
      'ActivationFull.minion,Minion Act',
      'ActivationFull.move,Move 2',
      'ActivationFull.movebutton,Sprint',
      'ActivationCustom.minion,Minion Act',
    ].join('\n') + '\n',
  );
  File.writeAllText(Path.combine(questDir, 'events.ini'), '[EventStart]\ntrigger=EventStart\n');

  const baseMonster = new MonsterData('MonsterGoblin', new Map(), questDir);
  baseMonster.name = new StringKey('qst', 'mon.base');
  baseMonster.info = new StringKey('qst', 'mon.info');
  baseMonster.traits = ['small', 'humanoid'];
  baseMonster.image = Path.combine(questDir, 'img.png');
  baseMonster.imagePlace = Path.combine(questDir, 'place.png');
  baseMonster.healthBase = 3;
  baseMonster.healthPerHero = 1;
  baseMonster.horror = 2;
  baseMonster.awareness = 3;
  baseMonster.activations = ['Common1'];
  game.cd.addOrReplace(MonsterData, 'MonsterGoblin', baseMonster);

  const actGoblin = new ActivationData();
  actGoblin.sectionName = 'MonsterActivationGoblin';
  actGoblin.masterActions = new StringKey('qst', 'act.master', false);
  actGoblin.minionActions = new StringKey('qst', 'act.minion', false);
  actGoblin.ability = new StringKey('qst', 'act.ability', false);
  game.cd.addOrReplace(ActivationData, 'MonsterActivationGoblin', actGoblin);

  const actCommon = new ActivationData();
  actCommon.sectionName = 'MonsterActivationCommon1';
  actCommon.masterActions = new StringKey('qst', 'act.master', false);
  actCommon.minionActions = StringKey.NULL;
  game.cd.addOrReplace(ActivationData, 'MonsterActivationCommon1', actCommon);

  const heroA = new HeroData('HeroA', new Map([['traits', 'male']]), questDir);
  heroA.name = new StringKey('qst', 'hero.a');
  game.cd.addOrReplace(HeroData, 'HeroA', heroA);

  const itemSword = new ItemData('ItemSword', new Map(), questDir);
  itemSword.name = new StringKey('qst', 'item.sword');
  itemSword.image = Path.combine(questDir, 'img.png');
  game.cd.addOrReplace(ItemData, 'ItemSword', itemSword);

  const tileSide = new TileSideData('TileSideHall', new Map(), questDir);
  tileSide.name = new StringKey('qst', 'tile.hall');
  tileSide.image = Path.combine(questDir, 'img.png');
  game.cd.addOrReplace(TileSideData, 'TileSideHall', tileSide);

  const tokenData = new TokenData('TokenSearch', new Map(), questDir);
  tokenData.image = Path.combine(questDir, 'img.png');
  game.cd.addOrReplace(TokenData, 'TokenSearch', tokenData);

  game.currentQuest = new Quest(new QuestData.Quest(questDir));
  game.currentQuest.heroes.push(new Quest.Hero(heroA, 1));

  const qstDict = LocalizationRead.dicts.get('qst')!;
  qstDict.currentLanguage = 'English';
  qstDict.addRequiredLanguage('English');
  qstDict.addEntry('mon.base', 'Base Goblin', 'English');
  qstDict.addEntry('mon.info', 'Base Info', 'English');
  qstDict.addEntry('CustomMonsterOwn.monstername', 'Custom Beast', 'English');
  qstDict.addEntry('CustomMonsterOwn.info', 'Custom Info', 'English');
  qstDict.addEntry('ActivationFull.ability', 'Special Ability', 'English');
  qstDict.addEntry('ActivationFull.master', 'Master Act', 'English');
  qstDict.addEntry('ActivationFull.minion', 'Minion Act', 'English');
  qstDict.addEntry('ActivationFull.move', 'Move 2', 'English');
  qstDict.addEntry('ActivationFull.movebutton', 'Sprint', 'English');
  qstDict.addEntry('ActivationCustom.minion', 'Minion Act', 'English');
  qstDict.addEntry('act.ability', 'Special Ability', 'English');
  qstDict.addEntry('act.master', 'Master Act', 'English');
  qstDict.addEntry('act.minion', 'Minion Act', 'English');
  qstDict.addEntry('hero.a', 'Hero A', 'English');
  qstDict.addEntry('item.sword', 'Sword', 'English');
  qstDict.addEntry('tile.hall', 'Hall', 'English');

  return { game, questDir };
}

describe('Quest core coverage', () => {
  beforeEach(() => {
    ValkyrieDebug.enabled = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Application.fatalErrors.length = 0;
    ContentData.textureCache = null;
    ValkyrieDebug.enabled = true;
  });

  describe('QuestMonster and QuestActivation', () => {
    it('inherits missing fields from base monster', () => {
      const { questDir } = setupQuestEnv('D2E');
      const cmInherit = new QuestData.CustomMonster('CustomMonsterInherit', new Map([['base', 'MonsterGoblin']]), questDir);
      cmInherit.traits = [];
      cmInherit.activations = [];
      cmInherit.healthDefined = false;
      cmInherit.horrorDefined = false;
      cmInherit.awarenessDefined = false;

      const qmInherit = new QuestMonster(cmInherit);
      expect({
        derivedType: qmInherit.derivedType,
        traits: qmInherit.traits,
        image: qmInherit.image,
        imagePlace: qmInherit.imagePlace,
        useMonsterTypeActivations: qmInherit.useMonsterTypeActivations,
        healthBase: qmInherit.healthBase,
        healthPerHero: qmInherit.healthPerHero,
        horror: qmInherit.horror,
        awareness: qmInherit.awareness,
        name: qmInherit.name.translate(),
        info: qmInherit.info.translate(),
      }).toEqual({
        derivedType: 'MonsterGoblin',
        traits: ['small', 'humanoid'],
        image: Path.combine(questDir, 'img.png'),
        imagePlace: Path.combine(questDir, 'img.png'),
        useMonsterTypeActivations: true,
        healthBase: 3,
        healthPerHero: 1,
        horror: 2,
        awareness: 3,
        name: 'Base Goblin',
        info: 'Base Info',
      });
    });

    it('resolves custom overrides, missing base monster, and getRandomAttack fallbacks', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const cmCustom = new QuestData.CustomMonster('CustomMonsterOwn', new Map(), Path.combine(questDir, 'monsters.ini'));
      cmCustom.path = '';
      cmCustom.baseMonster = 'MissingMonster';
      cmCustom.traits = ['huge'];
      cmCustom.imagePath = 'img.png';
      cmCustom.imagePlace = 'place.png';
      cmCustom.activations = ['Act1'];
      cmCustom.healthDefined = true;
      cmCustom.healthBase = 10;
      cmCustom.healthPerHero = 2;
      cmCustom.horrorDefined = true;
      cmCustom.horror = 4;
      cmCustom.awarenessDefined = true;
      cmCustom.awareness = 5;
      const atk = new StringKey('qst', 'act.ability', false);
      cmCustom.investigatorAttacks.set('horror', [atk]);

      const atkData = new AttackData('AttackEvade', new Map([['attacktype', 'evade'], ['target', 'huge']]), questDir);
      atkData.text = new StringKey('qst', 'act.ability');
      game.cd.addOrReplace(AttackData, 'AttackEvade', atkData);

      const qmCustom = new QuestMonster(cmCustom);
      expect({
        derivedType: qmCustom.derivedType,
        name: qmCustom.name.translate(),
        hasImg: qmCustom.image.includes('img.png'),
        hasPlace: qmCustom.imagePlace.includes('place.png'),
        useMonsterTypeActivations: qmCustom.useMonsterTypeActivations,
        horrorAtk: qmCustom.getRandomAttack('horror'),
        evadeAtk: qmCustom.getRandomAttack('evade'),
      }).toEqual({
        derivedType: '',
        name: 'Custom Beast',
        hasImg: true,
        hasPlace: true,
        useMonsterTypeActivations: false,
        horrorAtk: atk,
        evadeAtk: atkData.text,
      });
    });

    it('falls back imagePlace to image when base monster is absent', () => {
      const { questDir } = setupQuestEnv('D2E');
      const cmNoPlace = new QuestData.CustomMonster('CustomNoPlace', new Map(), Path.combine(questDir, 'monsters.ini'));
      cmNoPlace.path = '';
      cmNoPlace.imagePath = 'img.png';
      expect(new QuestMonster(cmNoPlace).imagePlace).toContain('img.png');
    });

    it('constructs QuestActivation with present localization keys', () => {
      setupQuestEnv('D2E');
      const qaFull = new QuestData.Activation('ActivationFull', new Map([['minionfirst', 'True']]), '/AppData/Valkyrie/D2E/Editor/TestQuest');
      qaFull.minionFirst = true;
      qaFull.masterFirst = false;

      const actFull = new QuestActivation(qaFull);
      expect({
        ability: actFull.ability.translate(),
        master: actFull.masterActions.translate(),
        minion: actFull.minionActions.translate(),
        move: actFull.move.translate(),
        moveButton: actFull.moveButton.translate(),
        minionFirst: actFull.minionFirst,
      }).toEqual({
        ability: 'Special Ability',
        master: 'Master Act',
        minion: 'Minion Act',
        move: 'Move 2',
        moveButton: 'Sprint',
        minionFirst: true,
      });
    });

    it('defaults missing QuestActivation keys to StringKey.NULL', () => {
      setupQuestEnv('D2E');
      const qaEmpty = new QuestData.Activation('ActivationEmpty', new Map(), '/AppData/Valkyrie/D2E/Editor/TestQuest');
      expect(new QuestActivation(qaEmpty)).toMatchObject({
        ability: StringKey.NULL,
        masterActions: StringKey.NULL,
        minionActions: StringKey.NULL,
        move: StringKey.NULL,
        moveButton: StringKey.NULL,
      });
    });
  });

  describe('RoundController', () => {
    it('advances round and tracks eliminated heroes across rounds', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const rc = game.roundControl;
      vi.spyOn(SaveManager, 'save').mockImplementation(() => {});

      quest.heroes[0]!.activated = true;
      quest.vars.setValue('#eliminated', 1);
      rc.heroActivated();
      const afterRound1 = {
        elimPrev: quest.vars.getValue('#eliminatedprev'),
        round: quest.vars.getValue('#round'),
      };

      quest.heroes[0]!.activated = true;
      rc.heroActivated();
      expect({
        afterRound1,
        elimComplete: quest.vars.getValue('#eliminatedcomplete'),
        roundAfter2: quest.vars.getValue('#round'),
      }).toEqual({
        afterRound1: { elimPrev: 1, round: 2 },
        elimComplete: 1,
        roundAfter2: 3,
      });
    });

    it('returns false from checkNewRound when activations are incomplete or currentEvent is active', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const rc = game.roundControl;
      const idleCheck = rc.checkNewRound();
      quest.eManager.currentEvent = new EventManager.Event('EventStart');
      const eventCheck = rc.checkNewRound();
      expect({ idleCheck, eventCheck }).toEqual({ idleCheck: false, eventCheck: false });
    });

    it('handles partial monster activation, full activation, and round end', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const rc = game.roundControl;
      vi.spyOn(SaveManager, 'save').mockImplementation(() => {});

      const sp = new QuestData.Spawn('Spawn0');
      sp.mTypes = ['MonsterGoblin'];
      quest.qd.components.set('Spawn0', sp);
      const me = new EventManager.MonsterEvent('Spawn0');
      me.monsterEventSelection();
      const qMonster = new Quest.Monster(me);
      quest.monsters.push(qMonster);

      qMonster.minionStarted = true;
      qMonster.masterStarted = false;
      rc.monsterActivated();
      const afterPartial = qMonster.masterStarted;

      quest.heroes[0]!.activated = false;
      rc.monsterActivated();
      const afterFull = qMonster.activated;

      quest.heroes[0]!.activated = true;
      rc.monsterActivated();
      expect({
        afterPartial,
        afterFull,
        round: quest.vars.getValue('#round'),
      }).toEqual({ afterPartial: true, afterFull: true, round: 2 });
    });

    it('activates monsters across minion-only, master-only, masterFirst, minionFirst, random, and MoM paths', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const rc = game.roundControl;

      const qAct = new QuestData.Activation('ActivationCustom');
      quest.qd.components.set('ActivationCustom', qAct);
      const cm = new QuestData.CustomMonster('CustomMonster0');
      cm.baseMonster = 'MonsterGoblin';
      cm.activations = ['Custom', 'Common1', 'MissingAct'];
      quest.qd.components.set('CustomMonster0', cm);
      const spCustom = new QuestData.Spawn('SpawnCustom');
      quest.qd.components.set('SpawnCustom', spCustom);
      const meCustom = new EventManager.MonsterEvent('SpawnCustom');
      meCustom.cMonster = new QuestMonster(cm);
      const mCustom = new Quest.Monster(meCustom);

      mCustom.newActivation(new QuestActivation(qAct));
      rc.activateMonster(mCustom);
      const minionOnly = { min: mCustom.minionStarted, mas: mCustom.masterStarted };

      const masterOnly = new ActivationData();
      masterOnly.masterActions = new StringKey('qst', 'act.master', false);
      masterOnly.minionActions = StringKey.NULL;
      mCustom.newActivation(masterOnly);
      rc.activateMonster(mCustom);
      const masterOnlyMin = mCustom.minionStarted;

      const bothAct = new ActivationData();
      bothAct.masterActions = new StringKey('qst', 'act.master', false);
      bothAct.minionActions = new StringKey('qst', 'act.minion', false);
      bothAct.masterFirst = true;
      mCustom.newActivation(bothAct);
      rc.activateMonster(mCustom);
      const masterFirstState = { mas: mCustom.masterStarted, min: mCustom.minionStarted };

      bothAct.masterFirst = false;
      bothAct.minionFirst = true;
      mCustom.newActivation(bothAct);
      rc.activateMonster(mCustom);
      const minionFirstState = { min: mCustom.minionStarted, mas: mCustom.masterStarted };

      mCustom.currentActivation = null;
      rc.activateMonster(mCustom);
      const randomPicked = mCustom.currentActivation !== null;

      game.gameType = new TestGameType('MoM');
      rc.activateMonster(mCustom);
      const momMaster = mCustom.masterStarted;
      rc.reset();

      expect({
        minionOnly,
        masterOnlyMin,
        masterFirstState,
        minionFirstState,
        randomPicked,
        momMaster,
      }).toEqual({
        minionOnly: { min: true, mas: true },
        masterOnlyMin: true,
        masterFirstState: { mas: true, min: false },
        minionFirstState: { min: true, mas: false },
        randomPicked: true,
        momMaster: true,
      });
    });
  });

  describe('TokenBoard', () => {
    it('sets TokenControl.clickable from editMode and enableClick for Token and UI', () => {
      const { game } = setupQuestEnv('D2E');
      const tb = game.tokenBoard;

      game.editMode = true;
      const qTok = new QuestData.Token('Token0');
      qTok.tokenName = 'TokenSearch';
      qTok.enableClick = false;
      new Quest.Token(qTok, game);

      game.editMode = false;
      const qUI = new QuestData.UI('UI0');
      qUI.enableClick = false;
      new Quest.UI(qUI, game);

      qTok.enableClick = true;
      new Quest.Token(qTok, game);

      expect(tb.tc.map((t) => t.clickable)).toEqual([false, false, true]);
    });

    it('queues event on startEvent only in investigator phase with no open dialog', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const qTok = new QuestData.Token('Token0');
      qTok.tokenName = 'TokenSearch';
      qTok.enableClick = true;
      new Quest.Token(qTok, game);
      const tc = game.tokenBoard.tc[0]!;
      const queueSpy = vi.spyOn(quest.eManager, 'queueEvent').mockReturnValue(true);

      quest.phase = Quest.MoMPhase.mythos;
      tc.startEvent();
      quest.phase = Quest.MoMPhase.investigator;
      vi.spyOn(game.ui, 'findTag').mockReturnValueOnce(true);
      tc.startEvent();
      tc.startEvent();

      expect(queueSpy.mock.calls).toEqual([['Token0']]);
    });

    it('clears all TokenControls on clear()', () => {
      const { game } = setupQuestEnv('D2E');
      const qTok = new QuestData.Token('Token0');
      qTok.tokenName = 'TokenSearch';
      new Quest.Token(qTok, game);
      game.tokenBoard.clear();
      expect(game.tokenBoard.tc.length).toBe(0);
    });

    it('places area, lieutenant, MPlace-sized, and MoM monsters on TokenBoard', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const tb = game.tokenBoard;

      const spArea = new QuestData.Spawn('SpawnArea');
      spArea.location = new Vector2(2, 3);
      spArea.placement = [[], []];
      quest.qd.components.set('SpawnArea', spArea);
      const meArea = new EventManager.MonsterEvent('SpawnArea');
      meArea.cMonster = game.cd.get(MonsterData, 'MonsterGoblin');
      tb.addMonster(meArea);

      const cmLt = new QuestData.CustomMonster('CustomLt');
      cmLt.baseMonster = 'MonsterGoblin';
      cmLt.traits = ['lieutenant'];
      cmLt.imagePlace = 'place.png';
      quest.qd.components.set('CustomLt', cmLt);
      const meLt = new EventManager.MonsterEvent('SpawnArea');
      meLt.cMonster = new QuestMonster(cmLt);
      tb.addMonster(meLt);

      const sizes = ['small', 'medium', 'huge', 'massive', 'Original', '1.5'];
      for (const sz of sizes) {
        const mp = new QuestData.MPlace('MP_' + sz);
        mp.tokenSize = sz;
        if (sz === 'small') {
          mp.master = true;
          mp.rotate = true;
        }
        quest.qd.components.set(mp.sectionName, mp);
      }
      spArea.placement = [[], sizes.map((s) => 'MP_' + s)];
      tb.addMonster(meArea);

      game.gameType = new TestGameType('MoM');
      tb.addMonster(meLt);
      const cmNoPlace = new QuestData.CustomMonster('CustomMonsterMoM', new Map(), questDir);
      quest.qd.components.set('CustomMonsterMoM', cmNoPlace);
      meLt.cMonster = new QuestMonster(cmNoPlace);
      meLt.cMonster.imagePlace = Path.combine(questDir, 'place.png');
      tb.addMonster(meLt);

      expect(Application.fatalErrors).toEqual([]);
    });

    it('handles D2E trait sizes and throws on missing MPlace or missing monster texture', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const tb = game.tokenBoard;

      const sp = new QuestData.Spawn('SpawnMoM');
      sp.placement = [[], ['MPlaceBasic']];
      quest.qd.components.set('SpawnMoM', sp);
      const mpBasic = new QuestData.MPlace('MPlaceBasic');
      mpBasic.tokenSize = '';
      quest.qd.components.set('MPlaceBasic', mpBasic);

      const meReg = new EventManager.MonsterEvent('SpawnMoM');
      for (const trait of ['medium', 'huge', 'massive']) {
        meReg.cMonster = new MonsterData('Monster_' + trait, new Map([['traits', trait]]), questDir);
        meReg.cMonster.imagePlace = Path.combine(questDir, 'place.png');
        tb.addMonster(meReg);
      }

      meReg.cMonster!.imagePlace = Path.combine(questDir, 'does_not_exist.png');
      const missingTexThrows = (() => {
        try {
          tb.addPlacedMonsters(meReg, 1);
          return false;
        } catch {
          return true;
        }
      })();

      const qdSpawnBad = new QuestData.Spawn('SpawnBadPlace');
      qdSpawnBad.placement = [[], ['MissingPlace']];
      quest.qd.components.set('SpawnBadPlace', qdSpawnBad);
      const meBadPlace = new EventManager.MonsterEvent('SpawnBadPlace');
      meBadPlace.cMonster = game.cd.get(MonsterData, 'MonsterGoblin');
      expect({ missingTexThrows, missingPlaceThrows: (() => { try { tb.addMonster(meBadPlace); return false; } catch { return true; } })() }).toEqual({
        missingTexThrows: true,
        missingPlaceThrows: true,
      });
    });

    it('adds single-item, multi-item, and custom highlights', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const tb = game.tokenBoard;

      const evItem = new QuestData.Event('EvItem');
      evItem.addComponents = ['QItemSword'];
      evItem.location = new Vector2(1, 1);
      quest.itemSelect.set('QItemSword', 'ItemSword');
      tb.addHighlight(evItem);

      const evMulti = new QuestData.Event('EvMulti');
      evMulti.addComponents = ['QItemSword', 'QItemOther'];
      tb.addHighlight(evMulti);
      tb.addHighlightAt(new Vector2(4, 5), 'CustomId', 'customTag');

      expect(Application.fatalErrors).toEqual([]);
    });
  });

  describe('Quest.ts comprehensive coverage', () => {
    it.each([
      ['a.png', 'French', false, 'English/a.png'],
      ['sub/b.png', 'French', false, 'sub/English/b.png'],
      ['c.png', 'French', false, 'French/c.png'],
      ['sub/d.png', 'French', false, 'sub/French/d.png'],
      ['a.png', 'French', true, 'a.png'],
      ['plain.png', null, false, 'plain.png'],
    ] as const)('findLocalisedMultimediaFile resolves %s (fallbackLang=%s, fallback=%s)', (file, fbLang, fallback, relExpected) => {
      const { questDir } = setupQuestEnv('D2E');
      Directory.createDirectory(Path.combine(questDir, 'English'));
      Directory.createDirectory(Path.combine(questDir, 'sub/English'));
      Directory.createDirectory(Path.combine(questDir, 'French'));
      Directory.createDirectory(Path.combine(questDir, 'sub/French'));
      File.writeAllText(Path.combine(questDir, 'English/a.png'), 'x');
      File.writeAllText(Path.combine(questDir, 'sub/English/b.png'), 'x');
      File.writeAllText(Path.combine(questDir, 'French/c.png'), 'x');
      File.writeAllText(Path.combine(questDir, 'sub/French/d.png'), 'x');

      expect(Quest.findLocalisedMultimediaFile(file, questDir, 'English', fbLang, fallback)).toBe(
        Path.combine(questDir, relExpected),
      );
    });

    it('creates Quest.Tile from ImageData, file, TileSide prefix, and blankMissingTiles, and logs missing texture', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      game.stageUI = new NextStageButton();

      const imgData = new ImageData('ImgTile', new Map(), questDir, null);
      imgData.image = Path.combine(questDir, 'img.png');
      imgData.width = 100;
      imgData.height = 100;
      game.cd.addOrReplace(ImageData, 'ImgTile', imgData);

      const qtCustom1 = new QuestData.Tile('TileC1');
      qtCustom1.customImage = 'ImgTile';
      const t1 = new Quest.Tile(qtCustom1, game);
      const t1Event = t1.getEvent();
      t1.remove();

      const qtCustom2 = new QuestData.Tile('TileC2');
      qtCustom2.customImage = 'img.png';
      qtCustom2.top = 10;
      qtCustom2.left = 10;
      new Quest.Tile(qtCustom2, game);

      game.gameType = new TestGameType('MoM');
      quest.firstTileDisplayed = false;
      game.cd.get(TileSideData, 'TileSideHall').aspect = 1.5;
      const qtPrefix = new QuestData.Tile('TilePrefix');
      qtPrefix.tileSideName = 'Hall';
      new Quest.Tile(qtPrefix, game);

      Quest.Tile.blankMissingTiles = true;
      const qtMissing = new QuestData.Tile('TileMissing');
      qtMissing.tileSideName = 'NoSuchTile';
      new Quest.Tile(qtMissing, game);
      const tsBadTex = new TileSideData('TileSideBadTex', new Map(), questDir);
      tsBadTex.image = Path.combine(questDir, 'missing_tex.png');
      game.cd.addOrReplace(TileSideData, 'TileSideBadTex', tsBadTex);
      const qtBadTex = new QuestData.Tile('TileBadTex');
      qtBadTex.tileSideName = 'TileSideBadTex';
      new Quest.Tile(qtBadTex, game);
      Quest.Tile.blankMissingTiles = false;

      const qtBad = new QuestData.Tile('TileBad');
      qtBad.tileSideName = 'NoTileSide';
      new Quest.Tile(qtBad, game);

      const tsMissingImg = new TileSideData('TileSideMissingImg', new Map(), questDir);
      tsMissingImg.image = Path.combine(questDir, 'no_such_tile.png');
      game.cd.addOrReplace(TileSideData, 'TileSideMissingImg', tsMissingImg);
      const qtMissingImg = new QuestData.Tile('TileMissingImg');
      qtMissingImg.tileSideName = 'TileSideMissingImg';
      new Quest.Tile(qtMissingImg, game);

      expect({
        t1Event,
        firstTileDisplayed: quest.firstTileDisplayed,
        hasFatalErrors: Application.fatalErrors.length > 0,
      }).toEqual({ t1Event: null, firstTileDisplayed: true, hasFatalErrors: true });
    });

    it('creates Quest.Token across sizes, custom images, MonsterData, and missing TokenSearch fallback', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const imgData = new ImageData('ImgTile', new Map(), questDir, null);
      imgData.image = Path.combine(questDir, 'img.png');
      game.cd.addOrReplace(ImageData, 'ImgTile', imgData);

      const events: QuestData.Token[] = [];
      for (const sz of ['small', 'medium', 'huge', 'massive', 'Original', '1.5', 'bad', '']) {
        const qTok = new QuestData.Token('Tok_' + sz);
        qTok.tokenName = sz === 'small' ? 'MonsterGoblin' : sz === 'medium' ? 'MissingTok' : 'TokenSearch';
        if (sz === 'Original') qTok.customImage = 'ImgTile';
        if (sz === 'huge') qTok.customImage = 'img.png';
        qTok.tokenSize = sz;
        const tok = new Quest.Token(qTok, game);
        events.push(tok.getEvent() as QuestData.Token);
        tok.remove();
      }

      Directory.createDirectory('/AppData/Valkyrie/ContentEmpty');
      game.cd = new ContentData('/AppData/Valkyrie/ContentEmpty');
      const qTokNoFallback = new QuestData.Token('TokNoFallback');
      qTokNoFallback.tokenName = 'MissingTok';
      new Quest.Token(qTokNoFallback, game);

      expect(events).toHaveLength(8);
    });

    it('creates Quest.UI for image, file, missing image, and text modes with visibility/color controls', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const imgData = new ImageData('ImgTile', new Map(), questDir, null);
      imgData.image = Path.combine(questDir, 'img.png');
      game.cd.addOrReplace(ImageData, 'ImgTile', imgData);

      const qUIImg = new QuestData.UI('UIImg');
      qUIImg.fadeSpeed = 'instant';
      qUIImg.imageName = 'ImgTile';
      const uiImg = new Quest.UI(qUIImg, game);
      uiImg.setColor(new Color(0.5, 0.5, 0.5, 1));
      const imgR = uiImg.getColor().r;
      uiImg.setVisible(0.2);
      const lowAlpha = uiImg.targetAlpha;
      uiImg.setVisible(0.8);
      const highAlpha = uiImg.targetAlpha;
      uiImg.remove();

      const qUIMissing = new QuestData.UI('UIMissing');
      qUIMissing.fadeSpeed = 'slow';
      qUIMissing.imageName = 'no_such.png';
      new Quest.UI(qUIMissing, game);

      const qUIText = new QuestData.UI('UIText');
      qUIText.textBackgroundColor = 'black';
      qUIText.textColor = 'white';
      const uiText = new Quest.UI(qUIText, game);
      uiText.setColor(new Color(0.2, 0.3, 0.4, 0.5));
      const textAlpha = uiText.getColor().a;
      const textDefined = uiText.getText() !== undefined;

      const qUITrans = new QuestData.UI('UITrans');
      qUITrans.textBackgroundColor = 'transparent';
      const uiTrans = new Quest.UI(qUITrans, game);
      uiTrans.textColor = null;
      const clearCol = uiTrans.getColor();

      expect({
        imgR: Math.round(imgR * 10) / 10,
        lowAlpha,
        highAlpha,
        uiEvent: uiImg.getEvent() === qUIImg,
        textAlpha: Math.round(textAlpha * 10) / 10,
        textDefined,
        clearCol,
      }).toEqual({
        imgR: 0.5,
        lowAlpha: 0,
        highAlpha: 0.8,
        uiEvent: true,
        textAlpha: 0.5,
        textDefined: true,
        clearCol: Color.clear,
      });
    });

    it('creates and removes Quest.Door', () => {
      const { game } = setupQuestEnv('D2E');
      const qDoor = new QuestData.Door('Door1');
      const door = new Quest.Door(qDoor, game);
      door.remove();
      expect(door.getEvent()).toBe(qDoor);
    });

    it('loads Quest.Hero from save map, computes availableXP, and formats toString', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      game.cd.addOrReplace(SkillData, 'Skill1', new SkillData('Skill1', new Map([['xp', '2']]), questDir));
      quest.vars.setValue('$%xp', 5);

      const hLoaded = new Quest.Hero(
        new Map<string, string>([
          ['activated', 'True'],
          ['defeated', 'False'],
          ['id', '1'],
          ['class', 'Warrior Berserker'],
          ['type', 'HeroA'],
          ['skills', 'Skill1'],
          ['xp', '3'],
        ]),
      );
      const hMin = new Quest.Hero(new Map<string, string>([['activated', 'False'], ['defeated', 'False'], ['id', '2']]));
      const hSingle = new Quest.Hero(new Map([['activated', 'False'], ['defeated', 'False'], ['id', '3'], ['class', 'Mage']]));

      expect({
        xp: hLoaded.availableXP(),
        hasClass: hLoaded.toString().includes('class=Warrior Berserker'),
        minHasType: hMin.toString().includes('type='),
        singleHybrid: hSingle.hybridClass,
      }).toEqual({ xp: 6, hasClass: true, minHasType: false, singleHybrid: '' });
    });

    it('manages Quest.Monster duplicates, activations, health, lookup, and save loading', () => {
      const { game, questDir } = setupQuestEnv('MoM');
      const quest = game.currentQuest!;
      const actData = game.cd.get(ActivationData, 'MonsterActivationGoblin');

      const spM = new QuestData.Spawn('SpawnM');
      spM.mTypes = ['MonsterGoblin'];
      quest.qd.components.set('SpawnM', spM);
      const meM = new EventManager.MonsterEvent('SpawnM');
      meM.monsterEventSelection();
      const m1 = new Quest.Monster(meM);
      m1.newActivation(actData);
      quest.monsters.push(m1);
      const m2 = new Quest.Monster(meM);
      quest.monsters.push(m2);

      game.gameType = new TestGameType('D2E');
      m2.newActivation(actData);

      quest.qd.components.set('CustomMonsterLoad', new QuestData.CustomMonster('CustomMonsterLoad', new Map([['base', 'MonsterGoblin']]), questDir));
      quest.qd.components.set('ActivationLoad', new QuestData.Activation('ActivationLoad', new Map(), questDir));
      const mLoad = new Quest.Monster(
        new Map<string, string>([
          ['activated', 'False'],
          ['type', 'UniqueMonsterLoad'],
          ['minionStarted', 'False'],
          ['masterStarted', 'False'],
          ['unique', 'False'],
          ['uniqueText', ''],
          ['uniqueTitle', ''],
          ['damage', '0'],
          ['duplicate', '0'],
          ['activation', 'ActivationLoad'],
        ]),
      );

      expect({
        m2Duplicate: m2.duplicate,
        m2HealthPos: m2.getHealth() > 0,
        badLookup: Quest.Monster.getMonster('bad'),
        missLookup: Quest.Monster.getMonster('Missing:0'),
        foundM1: Quest.Monster.getMonster(m1.getIdentifier()) === m1,
        hasActStr: m2.toString().includes('activation=MonsterActivationGoblin'),
        loadedCustom: mLoad.monsterData.sectionName,
      }).toEqual({
        m2Duplicate: 1,
        m2HealthPos: true,
        badLookup: null,
        missLookup: null,
        foundM1: true,
        hasActStr: true,
        loadedCustom: 'CustomMonsterLoad',
      });
    });

    it('sets legacy expansion vars from loaded pack IDs in Quest constructor', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      vi.spyOn(game.cd, 'getLoadedPackIDs').mockReturnValue(['MoM1ET', 'MoM1EI', 'MoM1EM', 'CotWT', 'CotWI', 'CotWM', 'FAT', 'FAI', 'FAM']);
      const qLegacy = new Quest(new QuestData.Quest(questDir));
      expect({
        mom1e: qLegacy.vars.getValue('#MoM1E'),
        cotw: qLegacy.vars.getValue('#CotW'),
        fa: qLegacy.vars.getValue('#FA'),
      }).toEqual({ mom1e: 1, cotw: 1, fa: 1 });
    });

    it('selects items in generateItemSelection using fame thresholds, chains, and traits', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      quest.vars.setValue('$%fame', 100);
      quest.vars.setValue('$%famenoteworthy', 10);
      quest.vars.setValue('$%fameimpressive', 20);
      quest.vars.setValue('$%famecelebrated', 30);
      quest.vars.setValue('$%fameheroic', 40);
      quest.vars.setValue('$%famelegendary', 50);

      const itemTrait = new ItemData('ItemTrait', new Map([['traits', 'weapon melee']]), questDir);
      itemTrait.minFame = 1;
      itemTrait.maxFame = 6;
      game.cd.addOrReplace(ItemData, 'ItemTrait', itemTrait);

      const qiChain = new QuestData.QItem('QItemChain', new Map(), questDir);
      qiChain.itemName = ['QItemBase'];
      const qiBase = new QuestData.QItem('QItemBase', new Map(), questDir);
      qiBase.itemName = ['ItemSword'];
      qiBase.inspect = 'EvInspect';
      const qiTraits = new QuestData.QItem('QItemTraits');
      qiTraits.traits = ['weapon'];
      qiTraits.traitpool = ['melee'];
      qiTraits.itemName = ['ItemSword'];
      const qiNone = new QuestData.QItem('QItemNone');
      qiNone.traits = ['nonexistent_trait'];
      quest.qd.components.set('QItemChain', qiChain);
      quest.qd.components.set('QItemBase', qiBase);
      quest.qd.components.set('QItemTraits', qiTraits);
      quest.qd.components.set('QItemNone', qiNone);

      quest.generateItemSelection();
      expect({
        base: quest.itemSelect.get('QItemBase'),
        chain: quest.itemSelect.get('QItemChain'),
        traits: quest.itemSelect.get('QItemTraits'),
      }).toEqual({ base: 'ItemSword', chain: 'ItemSword', traits: 'ItemTrait' });
    });

    it('resolves runtimeMonsterSelection for chains, traits, CustomMonster traits, and missing spawns', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      quest.qd.components.set('CustomMonsterTrait', new QuestData.CustomMonster('CustomMonsterTrait', new Map([['base', 'MonsterGoblin']]), questDir));
      const spChain = new QuestData.Spawn('SpawnChain');
      spChain.mTypes = ['SpawnBase'];
      const spBase = new QuestData.Spawn('SpawnBase');
      spBase.mTypes = ['Goblin'];
      const spTrait = new QuestData.Spawn('SpawnTrait');
      spTrait.mTraitsRequired = ['small'];
      spTrait.mTraitsPool = ['humanoid'];
      const spFail = new QuestData.Spawn('SpawnFail');
      spFail.mTraitsRequired = ['impossible_trait'];
      const cmOwnTraits = new QuestData.CustomMonster('CustomMonsterOwnT', new Map([['traits', 'boss']]), questDir);
      const spOwnT = new QuestData.Spawn('SpawnOwnT');
      spOwnT.mTraitsRequired = ['boss'];
      spOwnT.mTypes = ['SpawnBase'];

      quest.qd.components.set('SpawnChain', spChain);
      quest.qd.components.set('SpawnBase', spBase);
      quest.qd.components.set('SpawnTrait', spTrait);
      quest.qd.components.set('SpawnFail', spFail);
      quest.qd.components.set('CustomMonsterOwnT', cmOwnTraits);
      quest.qd.components.set('SpawnOwnT', spOwnT);

      expect({
        missing: quest.runtimeMonsterSelection('MissingSpawn'),
        base: quest.runtimeMonsterSelection('SpawnBase'),
        chain: quest.runtimeMonsterSelection('SpawnChain'),
        trait: quest.runtimeMonsterSelection('SpawnTrait'),
        fail: quest.runtimeMonsterSelection('SpawnFail'),
        ownTrait: quest.runtimeMonsterSelection('SpawnOwnT'),
      }).toEqual({ missing: false, base: true, chain: true, trait: true, fail: false, ownTrait: true });
    });

    it('adds, updates, and removes board components and throws on missing component', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;

      const tileB = new QuestData.Tile('TileB');
      tileB.tileSideName = 'TileSideHall';
      const doorB = new QuestData.Door('DoorB');
      const tokB = new QuestData.Token('TokenB');
      tokB.tokenName = 'TokenSearch';
      const uiB = new QuestData.UI('UIB');
      const qiB = new QuestData.QItem('QItemBase');
      qiB.itemName = ['ItemSword'];
      quest.qd.components.set('TileB', tileB);
      quest.qd.components.set('DoorB', doorB);
      quest.qd.components.set('TokenB', tokB);
      quest.qd.components.set('UIB', uiB);
      quest.qd.components.set('QItemBase', qiB);
      quest.itemSelect.set('QItemBase', 'ItemSword');

      quest.add(['TileB', 'DoorB', 'TokenB', 'UIB', 'QItemBase']);
      quest.add('TileB');
      quest.add('QItemBase', true);
      const uiBeforeRemove = quest.uiItemsPresent();
      quest.changeAlpha('UIB', 0.5);
      quest.changeAlpha('MissingComp', 0.5);
      quest.changeAlphaAll();
      quest.update(0.1);

      const missingThrew = (() => {
        try {
          quest.add('MissingComponent');
          return false;
        } catch {
          return true;
        }
      })();

      quest.remove(['#uicomponents', '#doors', '#tiles', '#tokens', '#qitems', '#monsters', '#boardcomponents']);
      const uiAfterRemove = quest.uiItemsPresent();
      quest.add(['TileB', 'DoorB', 'QItemBase']);
      quest.remove(['TileB', 'QItemBase']);
      quest.removeAll();
      quest.adjustMorale(-1, true);
      quest.adjustMorale(-1, false);
      quest.adjustMorale(1);

      expect({ uiBeforeRemove, missingThrew, uiAfterRemove }).toEqual({
        uiBeforeRemove: true,
        missingThrew: true,
        uiAfterRemove: false,
      });
    });

    it('round-trips save, toString, IniData load, undo, and changeQuest', () => {
      const { game, questDir } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      vi.spyOn(SaveManager, 'save').mockImplementation(() => {});
      vi.spyOn(Resources, 'loadText').mockReturnValue('[p1]\nmoves=1\n');

      quest.heroes[0]!.className = 'ClassWarrior';
      quest.heroSelection.set('Ev1', [quest.heroes[0]!]);
      quest.eventQuota.set('Ev1', 2);
      quest.eventList.push('Ev1');
      quest.shops.set('Shop1', ['ItemSword']);
      quest.activeShop = 'Shop1';
      quest.music = ['AudioBeep'];
      game.cc.minLimit = true;
      game.cc.maxLimit = true;

      quest.undo();
      quest.save();
      const savedIni = quest.toString(true);
      const restored = new Quest(savedIni);
      const restored2 = new Quest(IniRead.readFromString(savedIni));
      restored2.undoStack.push(savedIni);
      restored2.undo();

      File.writeAllText(Path.combine(questDir, 'events.ini'), '[EventStart]\ntrigger=EventStart\n[TileCZero]\nside=TileSideHall\n');
      const minSave = [
        '[Quest]',
        'path=' + quest.qd.questPath,
        'originalpath=' + quest.originalPath,
        'heroesSelected=True',
        'horror=true',
        'camx=0',
        'camy=0',
        'camz=-8',
        'duration=bad',
        'defaultmusicon=False',
        '[Board]',
        '\\TileCZero',
        '[Vars]',
        '[Items]',
        '[HeroSelection]',
        '[EventQuota]',
        '[Log]',
        '[EventManager]',
        '[PuzzleSlideP1]',
        '[PuzzleCodeP2]',
        'answer=1 2',
        'guess=1 2',
        '[PuzzleImageP3]',
        '[PuzzleTowerP4]',
        '[PuzzleLockP5]',
        '[PuzzlePipeP6]',
        '[PuzzleRotateP7]',
      ].join('\n');
      const qOld = new Quest(minSave);
      const oldPhase = qOld.phase;
      const oldDuration = qOld.duration;
      const oldHasHorror = qOld.toString(false).includes('horror=true');

      const audQ = new AudioData('AudioQuest', new Map([['traits', 'quest']]), questDir, null);
      audQ.file = Path.combine(questDir, 'q.ogg');
      game.cd.addOrReplace(AudioData, 'AudioQuest', audQ);
      qOld.fromSavegame = false;
      qOld.heroes.push(new Quest.Hero(game.cd.get(HeroData, 'HeroA'), 1), new Quest.Hero(null, 2));
      qOld.changeQuest('quest.ini');

      expect({
        restoredSavegame: restored.fromSavegame,
        restoredQuota: restored2.eventQuota.get('Ev1'),
        oldPhase,
        oldDuration,
        oldHasHorror,
      }).toEqual({
        restoredSavegame: true,
        restoredQuota: 2,
        oldPhase: Quest.MoMPhase.horror,
        oldDuration: -1,
        oldHasHorror: true,
      });
    });

    it('increments duplicate counter for CustomMonster sharing derivedType and loads healthmod', () => {
      const { game, questDir } = setupQuestEnv('MoM');
      const quest = game.currentQuest!;
      const cm = new QuestData.CustomMonster('CustomMonsterDupe', new Map([['base', 'MonsterGoblin']]), questDir);
      quest.qd.components.set('CustomMonsterDupe', cm);
      const sp = new QuestData.Spawn('SpawnDupe');
      quest.qd.components.set('SpawnDupe', sp);
      const me = new EventManager.MonsterEvent('SpawnDupe');
      me.cMonster = new QuestMonster(cm);

      const first = new Quest.Monster(me);
      quest.monsters.push(first);
      const second = new Quest.Monster(me);
      const loaded = new Quest.Monster(
        new Map<string, string>([
          ['activated', 'False'],
          ['type', 'MonsterGoblin'],
          ['minionStarted', 'False'],
          ['masterStarted', 'False'],
          ['unique', 'False'],
          ['uniqueText', ''],
          ['uniqueTitle', ''],
          ['damage', '0'],
          ['duplicate', '0'],
          ['healthmod', '3'],
          ['activation', 'MonsterActivationGoblin'],
        ]),
      );

      expect({ secondDuplicate: second.duplicate, loadedHealthMod: loaded.healthMod }).toEqual({
        secondDuplicate: 1,
        loadedHealthMod: 3,
      });
    });

    it('resolves forced item match when QItem with traits references an unresolved QItem', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      const qiUnresolved = new QuestData.QItem('QItemUnresolved');
      qiUnresolved.traits = ['missing_trait'];
      const qiForced = new QuestData.QItem('QItemForced');
      qiForced.traits = [];
      qiForced.traitpool = [];
      qiForced.itemName = ['QItemUnresolved'];
      const qiWithTraitExcl = new QuestData.QItem('QItemTraitExcl');
      qiWithTraitExcl.traits = [];
      qiWithTraitExcl.traitpool = ['any'];
      qiWithTraitExcl.itemName = ['QItemUnresolved'];
      quest.qd.components.set('QItemUnresolved', qiUnresolved);
      quest.qd.components.set('QItemForced', qiForced);
      quest.qd.components.set('QItemTraitExcl', qiWithTraitExcl);

      quest.generateItemSelection();
      expect(quest.itemSelect.has('QItemForced')).toBe(false);
    });

    it('sets hero class variable on changeQuest when hero has className', () => {
      const { game } = setupQuestEnv('D2E');
      const quest = game.currentQuest!;
      quest.heroes[0]!.className = 'ClassBerserker';
      quest.changeQuest('quest.ini');
      expect(quest.vars.getValue('#ClassBerserker')).toBe(1);
    });
  });
});
