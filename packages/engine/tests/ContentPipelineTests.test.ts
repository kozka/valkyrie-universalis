import { zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ContentData,
  ContentLoader,
  ContentPack,
  DictionaryI18n,
  ExtractManager,
  Game,
  HTTPManager,
  LocalizationRead,
  MonsterData,
  PerilData,
  QuestButtonAction,
  QuestButtonData,
  QuestButtonDataSerializer,
  QuestData,
  QuestFormat,
  QuestListMode,
  QuestLoader,
  StringKey,
  TileSideData,
  ValkyrieConstants,
} from '../src/index.ts';
import { Application } from '../src/platform/Application.ts';
import { Directory, File, setFileSystem } from '../src/platform/SystemIO.ts';
import { Vector2 } from '../src/platform/Vector2.ts';
import { VirtualFileSystem } from '../src/platform/VirtualFileSystem.ts';
import { VarOperation, VarTests } from '../src/Quest/VarTests.ts';

function makeZip(entries: Record<string, string | Uint8Array>): Uint8Array {
  const input: Record<string, Uint8Array> = {};
  const enc = new TextEncoder();
  for (const [k, v] of Object.entries(entries)) {
    input[k] = typeof v === 'string' ? enc.encode(v) : v;
  }
  return zipSync(input);
}

function makeMockGame(typeName = 'MoM', maxHeroes = 5, defaultHeroes = 2): Game {
  return {
    currentLang: 'English',
    fallbackLang: '',
    stats: {
      scenarios_stats: new Map(),
      readListStats: vi.fn(),
    },
    gameType: {
      typeName: () => typeName,
      maxHeroes: () => maxHeroes,
      defaultHeroes: () => defaultHeroes,
      dataDirectory: () => '/StreamingAssets/content/MoM',
      tilePixelPerSquare: () => 100,
    },
    questsList: { quest_list_mode: QuestListMode.ONLINE },
    cd: null as unknown as ContentData,
  } as unknown as Game;
}

describe('Content Coverage Suite', () => {
  let savedGame: Game | null;
  let savedSend: typeof HTTPManager.send;
  let savedStreaming: string;
  let savedAppData: string;
  let savedTemp: string;

  beforeEach(() => {
    savedGame = Game.game;
    savedSend = HTTPManager.send;
    savedStreaming = Application.streamingAssetsPath;
    savedAppData = Application.applicationDataPath;
    savedTemp = Application.temporaryCachePath;
    Application.fatalErrors = [];
    Application.streamingAssetsPath = '/StreamingAssets';
    Application.applicationDataPath = '/AppData';
    Application.temporaryCachePath = '/Temp/';
    setFileSystem(new VirtualFileSystem());
    LocalizationRead.dicts.clear();
    ContentData.textureCache = null;
    HTTPManager.send = null;
    Game.game = makeMockGame();
  });

  afterEach(() => {
    Game.game = savedGame;
    HTTPManager.send = savedSend;
    Application.streamingAssetsPath = savedStreaming;
    Application.applicationDataPath = savedAppData;
    Application.temporaryCachePath = savedTemp;
    Application.fatalErrors = [];
    LocalizationRead.dicts.clear();
    ContentData.textureCache = null;
    vi.restoreAllMocks();
  });

  // =========================================================================
  // 1. PerilData
  // =========================================================================
  describe('PerilData', () => {
    it('parses priority and text and exposes translationKey and sets', () => {
      const peril = new PerilData(
        'PerilTest',
        new Map([
          ['priority', '5'],
          ['text', '{ffg:PERIL_TEXT}'],
        ]),
      );
      expect({
        typeDynamic: peril.typeDynamic,
        priority: peril.priority,
        sets: peril.sets,
        fullKey: peril.text.fullKey,
        sameTranslationKey: peril.translationKey === peril.text,
      }).toEqual({
        typeDynamic: 'Peril',
        priority: 5,
        sets: [],
        fullKey: '{ffg:PERIL_TEXT}',
        sameTranslationKey: true,
      });
    });

    it('uses defaults when priority and text are omitted', () => {
      const peril = new PerilData('PerilEmpty', new Map());
      expect({ priority: peril.priority, text: peril.text }).toEqual({ priority: 0, text: null });
    });
  });

  // =========================================================================
  // 2. ExtractManager
  // =========================================================================
  describe('ExtractManager', () => {
    const writePackage = () => {
      const zipBytes = makeZip({
        'quest.ini': '[Quest]\nformat=21\ntype=MoM\n',
        'Localization.English.txt': '.,English\nquest.name,My Quest\n',
        'sub/pic.png': 'pngdata',
        'audio.ogg': 'oggdata',
      });
      Directory.createDirectory('/AppData/Valkyrie/Download/nested');
      File.writeAllBytes('/AppData/Valkyrie/Download/nested/MyQuest.valkyrie', zipBytes);
    };

    it('extractSinglePackageFull extracts all package files including audio', () => {
      writePackage();
      const fullPath = ExtractManager.extractSinglePackageFull('/AppData/Valkyrie/Download/nested/MyQuest.valkyrie');
      expect({
        fullPath,
        hasQuestIni: File.exists(fullPath + '/quest.ini'),
        hasAudio: File.exists(fullPath + '/audio.ogg'),
      }).toEqual({
        fullPath: '/Temp/Valkyrie/MyQuest.valkyrie',
        hasQuestIni: true,
        hasAudio: true,
      });
    });

    it('cleanTemp removes temp directory and is a no-op when absent', () => {
      writePackage();
      ExtractManager.extractSinglePackageFull('/AppData/Valkyrie/Download/nested/MyQuest.valkyrie');
      ExtractManager.cleanTemp();
      const existsAfterClean = Directory.exists(ContentData.tempValkyriePath);
      ExtractManager.cleanTemp();
      expect(existsAfterClean).toBe(false);
    });

    it('extractSinglePackagePartial extracts quest metadata', () => {
      writePackage();
      ExtractManager.extractSinglePackagePartial('/AppData/Valkyrie/Download/nested/MyQuest.valkyrie');
      expect(File.exists('/Temp/Valkyrie/MyQuest.valkyrie/quest.ini')).toBe(true);
    });

    it('extractPackages extracts directory packages and dirList lists them', () => {
      writePackage();
      ExtractManager.extractPackages('/AppData/Valkyrie/Download');
      expect({
        hasQuestIni: File.exists('/Temp/Valkyrie/MyQuest.valkyrie/quest.ini'),
        dirs: ExtractManager.dirList('/Temp/Valkyrie'),
      }).toEqual({
        hasQuestIni: true,
        dirs: expect.arrayContaining(['/Temp/Valkyrie/MyQuest.valkyrie']),
      });
    });

    it('mkDir records fatal error when Directory.createDirectory throws', () => {
      vi.spyOn(Directory, 'createDirectory').mockImplementation(() => {
        throw new Error('disk full');
      });
      ExtractManager.mkDir('/SomeNewDir');
      expect(Application.fatalErrors).toContainEqual(expect.objectContaining({ reason: 'cannot-create-directory' }));
    });

    it('cleanTemp swallows errors when Directory.delete throws', () => {
      Directory.createDirectory(ContentData.tempValkyriePath);
      vi.spyOn(Directory, 'delete').mockImplementation(() => {
        throw new Error('locked');
      });
      expect(() => ExtractManager.cleanTemp()).not.toThrow();
    });
  });

  // =========================================================================
  // 3. QuestButtonData & QuestButtonDataSerializer
  // =========================================================================
  describe('QuestButtonData', () => {
    it('constructs default button with NONE action and empty events', () => {
      const btn = new QuestButtonData(new StringKey('qst', 'E1.button1'));
      expect({
        eventNames: btn.eventNames,
        hasCondition: btn.hasCondition,
        action: btn.conditionFailedAction,
        sameTests: btn.tests === btn.condition,
        hasEvent0: btn.toString().includes('event0='),
      }).toEqual({
        eventNames: [],
        hasCondition: false,
        action: QuestButtonAction.NONE,
        sameTests: true,
        hasEvent0: true,
      });
    });

    it('serializes condition, action, and color in toString', () => {
      const vt = new VarTests();
      vt.add(new VarOperation('$a,=,1'));
      const btn = new QuestButtonData(new StringKey('qst', 'E1.button1'), ['EventA', 'EventB'], vt);
      const defaultAction = btn.conditionFailedAction;
      btn.color = '#FF0000';
      btn.rawConditionFailedAction = QuestButtonAction.HIDE;
      const serialized = btn.toString();
      expect({
        hasCondition: btn.hasCondition,
        defaultAction,
        hasExpectedLines: [
          'event0=EventA EventB',
          'event0Condition=',
          'event0ConditionAction=hide',
          'buttoncolor0="#FF0000"',
        ].every((s) => serialized.includes(s)),
      }).toEqual({
        hasCondition: true,
        defaultAction: QuestButtonAction.DISABLE,
        hasExpectedLines: true,
      });
    });

    it('deserializes full button properties via fromData', () => {
      const b1 = QuestButtonDataSerializer.fromData(
        new Map([
          ['button1', 'Custom Label'],
          ['event1', 'EventX EventY'],
          ['event1Condition', 'VarOperation:$var,=,2'],
          ['event1ConditionAction', 'hide'],
          ['buttoncolor1', 'red'],
        ]),
        1,
        'EventStart',
      );
      expect({
        label: b1.label.fullKey,
        eventNames: b1.eventNames,
        hasCondition: b1.hasCondition,
        action: b1.conditionFailedAction,
        color: b1.color,
      }).toEqual({
        label: 'Custom Label',
        eventNames: ['EventX', 'EventY'],
        hasCondition: true,
        action: QuestButtonAction.HIDE,
        color: 'red',
      });
    });

    it('defaults missing label and events in fromData', () => {
      const b2 = QuestButtonDataSerializer.fromData(new Map(), 2, 'EventStart');
      expect({ label: b2.label.fullKey, eventNames: b2.eventNames }).toEqual({
        label: '{qst:EventStart.button2}',
        eventNames: [],
      });
    });

    it.each([
      ['   ', [], false, QuestButtonAction.NONE],
      ['Ev1,$x,=,1', ['Ev1'], true, QuestButtonAction.DISABLE],
      ['Ev1,$x,=,1,hide', ['Ev1'], true, QuestButtonAction.HIDE],
      ['Ev1 Ev2', ['Ev1', 'Ev2'], false, QuestButtonAction.NONE],
    ])('fromSingleString(%j) parses events and condition', (raw, eventNames, hasCondition, action) => {
      const btn = QuestButtonDataSerializer.fromSingleString(new StringKey('qst', 'k'), raw);
      expect({
        eventNames: btn.eventNames,
        hasCondition: btn.hasCondition,
        action: btn.conditionFailedAction,
      }).toEqual({ eventNames, hasCondition, action });
    });

    it('handles null eventNames in toEventString', () => {
      const nullEvents = new QuestButtonData(new StringKey('qst', 'k'));
      (nullEvents as unknown as { eventNames: string[] | null }).eventNames = null;
      expect(QuestButtonDataSerializer.toEventString(1, nullEvents)).toContain('event1=');
    });

    it('omits eventConditionAction in toEventString when rawConditionFailedAction is null', () => {
      const vt = new VarTests();
      vt.add(new VarOperation('$a,=,1'));
      const btn = new QuestButtonData(new StringKey('qst', 'k'), ['E1'], vt);
      expect(QuestButtonDataSerializer.toEventString(1, btn)).not.toContain('event1ConditionAction=');
    });

    it('treats whitespace event1Condition as no condition in fromData', () => {
      const b = QuestButtonDataSerializer.fromData(
        new Map([
          ['event1', 'E1'],
          ['event1Condition', '   '],
        ]),
        1,
        'Sec',
      );
      expect(b.hasCondition).toBe(false);
    });

    it.each([
      [
        'fromData',
        () =>
          QuestButtonDataSerializer.fromData(
            new Map([
              ['event1', 'E1'],
              ['event1Condition', 'VarOperation:$a,=,1'],
              ['event1ConditionAction', 'not_valid'],
            ]),
            1,
            'Sec',
          ).rawConditionFailedAction,
      ],
      [
        'fromSingleString',
        () =>
          QuestButtonDataSerializer.fromSingleString(new StringKey('qst', 'k'), 'Ev1,$x,=,1,bogus')
            .rawConditionFailedAction,
      ],
    ])('leaves rawConditionFailedAction null on unrecognized action in %s', (_label, getAction) => {
      expect(getAction()).toBeNull();
    });
  });

  // =========================================================================
  // 4. QuestLoader
  // =========================================================================
  describe('QuestLoader', () => {
    const questIni = '[Quest]\nformat=21\ntype=MoM\n[QuestText]\nLocalization.English.txt=\n';
    const hiddenIni = '[Quest]\nformat=21\ntype=MoM\nhidden=true\n[QuestText]\nLocalization.English.txt=\n';
    const locTxt = '.,English\nquest.name,Test Quest\n';

    const seedMomQuests = () => {
      Directory.createDirectory('/AppData/Valkyrie/Download/UnpackedQ');
      File.writeAllText('/AppData/Valkyrie/Download/UnpackedQ/quest.ini', questIni);
      File.writeAllText('/AppData/Valkyrie/Download/UnpackedQ/Localization.English.txt', locTxt);

      Directory.createDirectory('/AppData/Valkyrie/MoM/Editor/HiddenQ');
      File.writeAllText('/AppData/Valkyrie/MoM/Editor/HiddenQ/quest.ini', hiddenIni);
      File.writeAllText('/AppData/Valkyrie/MoM/Editor/HiddenQ/Localization.English.txt', locTxt);

      File.writeAllBytes(
        '/AppData/Valkyrie/Download/PackedQ.valkyrie',
        makeZip({ 'quest.ini': questIni, 'Localization.English.txt': locTxt }),
      );
    };

    it('loads visible and hidden MoM quests, single quest, and user quests', () => {
      seedMomQuests();
      const visible = QuestLoader.getQuests(false);
      const withHidden = QuestLoader.getQuests(true);
      const single = QuestLoader.getSingleQuest('PackedQ', false);
      const userQuests = QuestLoader.getUserQuests();
      const unpackedUser = QuestLoader.getUserUnpackedQuests();

      expect({
        visibleCount: visible.size,
        withHiddenCount: withHidden.size,
        singleValid: single?.valid,
        userQuestsCount: userQuests.size,
        unpackedUserCount: unpackedUser.size,
      }).toEqual({
        visibleCount: 2,
        withHiddenCount: 3,
        singleValid: true,
        userQuestsCount: 3,
        unpackedUserCount: 2,
      });
    });

    it('loads MoM quests asynchronously via getQuestsAsync', async () => {
      seedMomQuests();
      const ctxMom = new QuestData.QuestLoaderContext();
      ctxMom.gameType = 'MoM';
      ctxMom.isMoM = true;
      ctxMom.maxHeroes = 5;
      ctxMom.defaultHeroes = 2;
      ctxMom.currentLang = 'English';
      const asyncMom = await QuestLoader.getQuestsAsync(ctxMom, true);
      expect(asyncMom.size).toBe(3);
    });

    it('loads D2E quests synchronously and asynchronously', async () => {
      Game.game = makeMockGame('D2E');
      Directory.createDirectory('/AppData/Valkyrie/D2E/Editor/D2EQ');
      File.writeAllText(
        '/AppData/Valkyrie/D2E/Editor/D2EQ/quest.ini',
        '[Quest]\nformat=21\ntype=D2E\n[QuestText]\nLocalization.English.txt=\n',
      );
      File.writeAllText('/AppData/Valkyrie/D2E/Editor/D2EQ/Localization.English.txt', locTxt);

      const syncCount = QuestLoader.getQuests().size;
      const ctxD2e = new QuestData.QuestLoaderContext();
      ctxD2e.gameType = 'D2E';
      ctxD2e.isMoM = false;
      const asyncCount = (await QuestLoader.getQuestsAsync(ctxD2e, false)).size;

      expect({ syncCount, asyncCount }).toEqual({ syncCount: 1, asyncCount: 1 });
    });

    it('returns empty array from getUnpackedQuests for missing directory', () => {
      expect(QuestLoader.getUnpackedQuests('/DoesNotExist')).toEqual([]);
    });

    it('skips unpacked quests inside tempPath in getUserUnpackedQuests', () => {
      Application.temporaryCachePath = '/AppData/Valkyrie/Temp/';
      Directory.createDirectory('/AppData/Valkyrie/Temp/ExtractedQ');
      File.writeAllText('/AppData/Valkyrie/Temp/ExtractedQ/quest.ini', '[Quest]\nformat=21\ntype=MoM\n[QuestText]\n');
      expect(QuestLoader.getUserUnpackedQuests().size).toBe(0);
    });

    it('filters hidden single quests when showHidden is false and returns them when true', () => {
      const hiddenBytes = makeZip({ 'quest.ini': '[Quest]\nformat=21\ntype=MoM\nhidden=true\n[QuestText]\n' });
      File.writeAllBytes('/AppData/Valkyrie/Download/HiddenSingle.valkyrie', hiddenBytes);
      expect({
        withoutHidden: QuestLoader.getSingleQuest('HiddenSingle', false),
        withHidden: QuestLoader.getSingleQuest('HiddenSingle', true) !== null,
      }).toEqual({
        withoutHidden: null,
        withHidden: true,
      });
    });

    it('excludes invalid quests in getQuestsAsync', async () => {
      Directory.createDirectory('/AppData/Valkyrie/Download/BadQ');
      File.writeAllText('/AppData/Valkyrie/Download/BadQ/quest.ini', '[Quest]\nformat=1\ntype=MoM\n');
      const ctx = new QuestData.QuestLoaderContext();
      ctx.gameType = 'MoM';
      ctx.isMoM = true;
      const res = await QuestLoader.getQuestsAsync(ctx, false);
      expect(res.has('/AppData/Valkyrie/Download/BadQ')).toBe(false);
    });
  });

  // =========================================================================
  // 5. ContentLoader
  // =========================================================================
  describe('ContentLoader', () => {
    const seedContentPacks = () => {
      const baseDir = '/StreamingAssets/content/MoM/base';
      Directory.createDirectory(baseDir);
      File.writeAllText(
        baseDir + '/content_pack.ini',
        [
          '[ContentPack]',
          'name={pck:BASE}',
          'id=BASE',
          'type=MoM',
          'image={import}/img/base.png',
          'description=Base desc',
          'icon=icon.png',
          'clone=CLONE1',
          '[ContentPackData]',
          'items.ini=',
          '[LanguageData]',
          'val loc.txt=',
        ].join('\n'),
      );
      File.writeAllText(baseDir + '/loc.txt', '.,English\nBASE_SYMBOL,B\n');
      File.writeAllText(
        baseDir + '/items.ini',
        [
          '[PackTypeBase]',
          'name=Base',
          '[TileSide1]',
          'image=tile.png',
          'aspect=1',
          '[Hero1]',
          'name=Hero One',
          '[Class1]',
          'name=Class One',
          '[Skill1]',
          'name=Skill One',
          '[Item1]',
          'name=Item One',
          '[Activation1]',
          'ability=Act',
          '[Monster1]',
          'name=Monster One',
          '[Attack1]',
          'text=Atk',
          '[Evade1]',
          'text=Evd',
          '[Horror1]',
          'text=Hor',
          '[TokenSearch]',
          'image=tok.png',
          '[TokenNoImg]',
          'priority=1',
          '[Peril1]',
          'text=PerilText',
          '[Puzzle1]',
          'class=slide',
          '[Image1]',
          'image=img.png',
          '[Audio1]',
          'file=snd.ogg',
        ].join('\n'),
      );

      const cloneDir = '/StreamingAssets/content/MoM/clone1';
      Directory.createDirectory(cloneDir);
      File.writeAllText(cloneDir + '/content_pack.ini', '[ContentPack]\nname=ClonePack\nid=CLONE1\ntype=MoM\n');

      const customDir = ContentData.customContentPackPath();
      Directory.createDirectory(customDir);
      File.writeAllText(customDir + ValkyrieConstants.ContentPackManifestPath, '[CUSTOM1]\nversion=1.0\n');
      File.writeAllBytes(
        customDir + '/CUSTOM1' + ValkyrieConstants.ContentPackDownloadContainerExtension,
        makeZip({ 'nested/content_pack.ini': '[ContentPack]\nname=CustomOne\nid=CUSTOM1\ntype=MoM\n' }),
      );
    };

    it('discovers built-in, clone, and custom content packs', () => {
      seedContentPacks();
      const game = Game.get();
      ContentLoader.getContentData(game);
      expect({
        packs: game.cd.getPacks(),
        hasBase: game.cd.getPackById('BASE') !== null,
        missingPack: game.cd.getPackById('MISSING'),
        customName: game.cd.getContentName('CustomOne'),
        baseAcronym: game.cd.getContentAcronym('BASE'),
        missingAcronym: game.cd.getContentAcronym('MISSING'),
        missingSymbol: game.cd.getContentSymbol('MISSING'),
      }).toEqual({
        packs: expect.arrayContaining(['{pck:BASE}', 'CustomOne']),
        hasBase: true,
        missingPack: null,
        customName: 'CustomOne',
        baseAcronym: '{val:BASE}',
        missingAcronym: '',
        missingSymbol: '',
      });
    });

    it('loads content packs, clones, and all content types and exposes ContentData queries', () => {
      seedContentPacks();
      const game = Game.get();
      ContentLoader.getContentData(game);
      const loader = new ContentLoader(game.cd);
      loader.loadContent('{pck:BASE}');
      loader.loadContentID('BASE');

      expect({
        loadedIds: game.cd.getLoadedPackIDs(),
        baseSymbol: game.cd.getContentSymbol('BASE'),
        tileCount: game.cd.count(TileSideData),
        hasTile1: game.cd.containsKey(TileSideData, 'TileSide1'),
        tileKeys: game.cd.keys(TileSideData),
        tileValuesCount: game.cd.values(TileSideData).length,
        allTilesCount: game.cd.getAll(TileSideData).length,
        tileSection: game.cd.get(TileSideData, 'TileSide1').sectionName,
      }).toEqual({
        loadedIds: expect.arrayContaining(['BASE', 'CLONE1']),
        baseSymbol: 'B',
        tileCount: 1,
        hasTile1: true,
        tileKeys: ['TileSide1'],
        tileValuesCount: 1,
        allTilesCount: 1,
        tileSection: 'TileSide1',
      });
    });

    it('enforces addContent priority rules', () => {
      seedContentPacks();
      const game = Game.get();
      ContentLoader.getContentData(game);
      const low = new PerilData('Peril1', new Map([['priority', '1']]));
      const same = new PerilData('Peril1', new Map([['priority', '1']]));
      const high = new PerilData('Peril1', new Map([['priority', '10']]));

      expect([
        game.cd.addContent(PerilData, 'PerilX', low),
        game.cd.addContent(PerilData, 'PerilX', same),
        game.cd.addContent(PerilData, 'PerilX', high),
        game.cd.addContent(PerilData, 'PerilX', low),
      ]).toEqual([true, false, true, false]);
    });

    it('exposes static paths and supports removeContentPack / addNewContentPack', () => {
      seedContentPacks();
      const game = Game.get();
      ContentLoader.getContentData(game);
      const customZipPath =
        ContentData.customContentPackPath() + '/CUSTOM1' + ValkyrieConstants.ContentPackDownloadContainerExtension;
      ContentLoader.removeContentPack(game, 'CUSTOM1');
      const afterRemove = game.cd.getPackById('CUSTOM1');
      ContentLoader.addNewContentPack(game, customZipPath);

      expect({
        contentPath: ContentData.contentPath(),
        preloadPath: ContentData.valkyriePreloadPath,
        loadQuestPath: ContentData.valkyrieLoadQuestPath,
        afterRemove,
        afterReAdd: game.cd.getPackById('CUSTOM1') !== null,
      }).toEqual({
        contentPath: '/StreamingAssets/content/',
        preloadPath: '/Temp/Valkyrie/Preload',
        loadQuestPath: '/Temp/Valkyrie/Load/quest',
        afterRemove: null,
        afterReAdd: true,
      });
    });

    it('records no-content-packs fatal error when no packs exist', () => {
      Directory.createDirectory('/EmptyContent');
      const game = Game.get();
      Game.game = {
        ...game,
        gameType: { ...game.gameType, dataDirectory: () => '/EmptyContent' },
      } as unknown as Game;
      ContentLoader.getContentData(Game.game);
      expect(Application.fatalErrors).toContainEqual(expect.objectContaining({ reason: 'no-content-packs' }));
    });

    it('skips missing ini files and non-IO localization read errors in ContentLoader', () => {
      Directory.createDirectory('/StreamingAssets/content/MoM');
      const cd = new ContentData('/StreamingAssets/content/MoM');
      const cp = new ContentPack();
      cp.id = 'P1';
      cp.name = 'PackOne';
      cp.iniFiles = ['/missing/items.ini'];
      cp.localizationFiles = new Map([['val', ['/ok_loc.txt']]]);
      cp.clone = [];
      cd.allPacks.push(cp);

      File.writeAllText('/ok_loc.txt', '.,English\nK,V\n');
      vi.spyOn(File, 'readAllText').mockImplementationOnce(() => {
        throw new Error('non-IO failure');
      });
      new ContentLoader(cd).loadContent('PackOne');
      expect(cd.loadedPacks.has('P1')).toBe(false);
    });
  });

  // =========================================================================
  // 6. QuestData (all component classes & QuestData loader)
  // =========================================================================
  describe('QuestData', () => {
    const createFullQuestDir = () => {
      const cd = Object.create(ContentData.prototype) as ContentData;
      (cd as unknown as { content: Map<unknown, Map<string, unknown>> }).content = new Map();
      cd.addOrReplace(TileSideData, 'TileSideDefault', new TileSideData('TileSideDefault', new Map(), '', []));
      cd.addOrReplace(MonsterData, 'MonsterCultist', new MonsterData('MonsterCultist', new Map(), '', []));
      Game.get().cd = cd;

      const qDir = '/AppData/Valkyrie/Download/FullQuest';
      Directory.createDirectory(qDir);
      File.writeAllText(qDir + '/Localization.English.txt', '.,English\nquest.name,Full Quest\nquest.authors_short,Jane Doe\n');
      File.writeAllText(
        qDir + '/quest.ini',
        [
          '[Quest]',
          'format=10',
          'type=MoM',
          'packs=MoM1E FA CotW ExtraPack',
          'defaultlanguage=English',
          'defaultmusicon=false',
          'tablemat=wood',
          'hidden=true',
          'minhero=0',
          'maxhero=10',
          'difficulty=0.75',
          'lengthmin=30',
          'lengthmax=120',
          'image=img\\cover.png',
          'version=1.0',
          'url=https://example.com/q',
          'name.English=Full Quest',
          'synopsys.English=Syn',
          'authors_short.English=Jane Doe',
          'latest_update=2026-10-15T00:00:00Z',
          '[QuestData]',
          'components.ini=',
          '[QuestText]',
          'Localization.English.txt=',
        ].join('\n'),
      );
      File.writeAllText(
        qDir + '/components.ini',
        [
          '[Tile1]',
          'xposition=1',
          'yposition=2',
          'rotation=90',
          'side=TileSideDefault',
          'customImage=custom.png',
          'top=10',
          'left=20',
          '[Door1]',
          'xposition=3',
          'yposition=4',
          'rotation=180',
          'color=#112233',
          '[Token1]',
          'type=TokenSearch',
          'rotation=45',
          'tokensize=large',
          'clickeffect=false',
          'customImage=tok.png',
          '[UI1]',
          'image=ui\\pic.png',
          'fadespeed=slow',
          'vunits=true',
          'size=2',
          'textsize=1.5',
          'textaspect=1.2',
          'textcolor=red',
          'textbackgroundcolor=black',
          'halign=left',
          'valign=top',
          'textAlignment=left',
          'richText=true',
          'border=true',
          'clickeffect=false',
          '[Event1]',
          'comment=intro',
          'operations=$a,=,1',
          'vartests=$a,==,1',
          'display=false',
          'highlight=true',
          'buttons=1',
          'button1=Go',
          'event1=Event2',
          'hero=EventHero',
          'quota=$q',
          'minhero=1',
          'maxhero=3',
          'add=Tile1',
          'remove=Door1',
          'trigger=DefeatedCustomMonster1',
          'randomevents=true',
          'mincam=true',
          'maxcam=true',
          'audio=snd\\hit.ogg',
          'music=mus\\theme.ogg',
          '[Spawn1]',
          'monster=MonsterCultist CustomMonster1',
          'traits=human',
          'traitpool=cult',
          'placement0=MPlace1',
          'unique=true',
          'activated=true',
          'uniquehealth=5',
          'uniquehealthhero=2',
          '[MPlace1]',
          'master=true',
          'rotate=true',
          'tokensize=small',
          '[StartingItem1]',
          'itemname=ItemAxe',
          'traits=weapon',
          'traitpool=heavy',
          'inspect=Event1',
          '[Puzzle1]',
          'class=code',
          'image=puz\\bg.png',
          'fadespeed=slow',
          'skill={lore}',
          'puzzlelevel=5',
          'puzzlealtlevel=2',
          'puzzlesolution=1234',
          '[CustomMonster1]',
          'base=MonsterCultist',
          'traits=undead',
          'image=mon\\pic.png',
          'imageplace=mon\\place.png',
          'activation=1',
          'health=4',
          'healthperhero=1',
          'evadeevent=Event1',
          'horrorevent=Event2',
          'horror=2',
          'awareness=3',
          'attacks=physical:2',
          '[Activation1]',
          'minionfirst=true',
          'masterfirst=true',
        ].join('\n'),
      );
      return new QuestData(qDir + '/quest.ini');
    };

    it('loads quest metadata, packs, author, and toString from quest.ini', () => {
      const qd = createFullQuestDir();
      expect({
        valid: qd.quest.valid,
        packs: qd.quest.packs,
        missingPacks: qd.quest.getMissingPacks(['MoM1ET']),
        shortAuthor: qd.quest.getShortAuthor(),
        hasQuestHeader: qd.quest.toString().includes('[Quest]'),
      }).toEqual({
        valid: true,
        packs: expect.arrayContaining(['MoM1ET', 'FAT', 'CotWT']),
        missingPacks: expect.arrayContaining(['ExtraPack']),
        shortAuthor: 'Jane Doe',
        hasQuestHeader: true,
      });
    });

    it('serializes Tile, Door, Token, UI, MPlace, and Puzzle components', () => {
      const qd = createFullQuestDir();
      const tile = qd.components.get('Tile1') as QuestData.Tile;
      const door = qd.components.get('Door1') as QuestData.Door;
      const tok = qd.components.get('Token1') as QuestData.Token;
      const ui = qd.components.get('UI1') as QuestData.UI;
      const mplace = qd.components.get('MPlace1') as QuestData.MPlace;
      const puzzle = qd.components.get('Puzzle1') as QuestData.Puzzle;

      expect({
        tileCustomImg: tile.toString().includes('customImage=custom.png'),
        doorColor: door.toString().includes('color=#112233'),
        tokClick: tok.toString().includes('clickeffect=false'),
        uiTextKey: ui.uitext_key,
        uiFullKey: ui.uiText.fullKey,
        uiHalign: ui.toString().includes('halign=left'),
        mplaceMaster: mplace.toString().includes('master=true'),
        puzzleSol: puzzle.toString().includes('puzzlesolution=1234'),
      }).toEqual({
        tileCustomImg: true,
        doorColor: true,
        tokClick: true,
        uiTextKey: 'UI1.uitext',
        uiFullKey: '{qst:UI1.uitext}',
        uiHalign: true,
        mplaceMaster: true,
        puzzleSol: true,
      });
    });

    it('supports Event serialization, changeReference, and removeReference', () => {
      const qd = createFullQuestDir();
      const ev = qd.components.get('Event1') as QuestData.Event;
      const textKey = ev.text_key;
      const fullKey = ev.text.fullKey;
      const hasMusic = ev.toString().includes('music=mus/theme.ogg');
      ev.changeReference('Event1', 'EventRenamed');
      ev.changeReference('Event2', 'Event2New');
      ev.changeReference('CustomMonster1', 'CustomMonster2');
      ev.changeReference('Tile1', 'Tile2');
      ev.changeReference('Door1', 'Door2');
      ev.removeReference('Event2New');

      expect({ textKey, fullKey, hasMusic, trigger: ev.trigger }).toEqual({
        textKey: 'Event1.text',
        fullKey: '{qst:Event1.text}',
        hasMusic: true,
        trigger: 'DefeatedCustomMonster2',
      });
    });

    it('supports Spawn, QItem, CustomMonster, and Activation components', () => {
      const qd = createFullQuestDir();
      const spawn = qd.components.get('Spawn1') as QuestData.Spawn;
      spawn.changeReference('MPlace1', 'MPlace2');
      spawn.changeReference('CustomMonster1', 'CustomMonster2');

      const qitem = qd.components.get('QItem1') as QuestData.QItem;
      qitem.changeReference('Event1', 'EventX');
      qitem.changeReference('ItemAxe', 'ItemSword');

      const cm = qd.components.get('CustomMonster1') as QuestData.CustomMonster;
      cm.changeReference('Activation1', 'Activation2');
      cm.changeReference('Event1', 'Event1B');

      const act = qd.components.get('Activation1') as QuestData.Activation;
      expect({
        spawnTitle: spawn.uniquetitle_key,
        spawnText: spawn.uniquetext_key,
        spawnTitleFull: spawn.uniqueTitle.fullKey,
        spawnTextFull: spawn.uniqueText.fullKey,
        spawnUnique: spawn.toString().includes('unique=true'),
        qitemStarting: qitem.toString().includes('starting=True'),
        cmName: cm.monsterName.fullKey,
        cmInfo: cm.info.fullKey,
        cmImg: cm.getImagePath().includes('mon/pic.png'),
        cmImgPlace: cm.getImagePlacePath().includes('mon\\place.png'),
        cmAttacks: cm.toString().includes('attacks=physical:2'),
        actKeys: {
          minion_key: act.minion_key,
          master_key: act.master_key,
          movebutton_key: act.movebutton_key,
          move_key: act.move_key,
        },
        actAbility: act.ability.fullKey,
        actMinion: act.minionActions.fullKey,
        actMaster: act.masterActions.fullKey,
        actMoveBtn: act.moveButton.fullKey,
        actMove: act.move.fullKey,
        actStr: act.toString().includes('minionfirst=True'),
      }).toEqual({
        spawnTitle: 'Spawn1.uniquetitle',
        spawnText: 'Spawn1.uniquetext',
        spawnTitleFull: '{qst:Spawn1.uniquetitle}',
        spawnTextFull: '{qst:Spawn1.uniquetext}',
        spawnUnique: true,
        qitemStarting: true,
        cmName: '{qst:CustomMonster1.monstername}',
        cmInfo: '{qst:CustomMonster1.info}',
        cmImg: true,
        cmImgPlace: true,
        cmAttacks: true,
        actKeys: {
          minion_key: 'Activation1.minion',
          master_key: 'Activation1.master',
          movebutton_key: 'Activation1.movebutton',
          move_key: 'Activation1.move',
        },
        actAbility: '{qst:Activation1.ability}',
        actMinion: '{qst:Activation1.minion}',
        actMaster: '{qst:Activation1.master}',
        actMoveBtn: '{qst:Activation1.movebutton}',
        actMove: '{qst:Activation1.move}',
        actStr: true,
      });
    });

    it('initializes QuestComponent default location to Vector2.zero', () => {
      expect(new QuestData.QuestComponent('CNew').location).toEqual(Vector2.zero);
    });

    it.each([
      [() => new QuestData.Event('ENew'), 'events.ini'],
      [() => new QuestData.Tile('TNew'), 'tiles.ini'],
      [() => new QuestData.Door('DNew'), 'door.ini'],
      [() => new QuestData.Token('TokNew'), 'tokens.ini'],
      [() => new QuestData.UI('UINew'), 'ui.ini'],
      [() => new QuestData.Spawn('SNew'), 'spawns.ini'],
      [() => new QuestData.MPlace('MNew'), 'mplaces.ini'],
      [() => new QuestData.Puzzle('PNew'), 'puzzles.ini'],
      [() => new QuestData.CustomMonster('CMNew'), 'monsters.ini'],
      [() => new QuestData.Activation('ANew'), 'monsters.ini'],
      [() => new QuestData.QItem('QNew'), 'items.ini'],
    ])('editor constructor sets default source %s', (factory, expectedSource) => {
      createFullQuestDir();
      expect(factory().source).toBe(expectedSource);
    });

    it.each([
      ['parseFloat valid', QuestData.QuestComponent.parseFloat('1.5'), 1.5],
      ['parseFloat invalid', QuestData.QuestComponent.parseFloat('bad'), 0],
      ['parseFloat empty', QuestData.QuestComponent.parseFloat(''), 0],
      ['parseInt valid', QuestData.QuestComponent.parseInt('42'), 42],
      ['parseInt invalid', QuestData.QuestComponent.parseInt('bad'), 0],
      ['parseInt empty', QuestData.QuestComponent.parseInt(''), 0],
      ['parseBool valid', QuestData.QuestComponent.parseBool('true'), true],
      ['parseBool invalid', QuestData.QuestComponent.parseBool('bad'), false],
      ['parseBool empty', QuestData.QuestComponent.parseBool(''), false],
    ])('QuestComponent.%s -> %s', (_label, actual, expected) => {
      expect(actual).toBe(expected);
    });

    it('records quest-unreadable when quest.ini does not exist', () => {
      expect(() => new QuestData('/does/not/exist/quest.ini')).toThrow();
      expect(Application.fatalErrors).toContainEqual(expect.objectContaining({ reason: 'quest-unreadable' }));
    });

    it('marks Quest invalid when format is unsupported', () => {
      expect(new QuestData.Quest('bad', new Map([['format', '1']])).valid).toBe(false);
    });

    it('truncates long shortAuthor with ellipsis', () => {
      const qLong = new QuestData.Quest(
        'long',
        new Map([
          ['format', String(QuestFormat.CURRENT_VERSION)],
          ['defaultlanguage', 'English'],
          ['authors_short.English', 'A'.repeat(90)],
        ]),
      );
      expect(qLong.getShortAuthor().endsWith('(...)')).toBe(true);
    });

    it('records tile-without-side when Tile has neither side nor customImage', () => {
      new QuestData.Tile('TileBad', new Map());
      expect(Application.fatalErrors).toContainEqual(expect.objectContaining({ reason: 'tile-without-side' }));
    });

    it('marks Quest invalid on gameType mismatch and adds conversion kit for legacy MoM scenarios', () => {
      const ctx = new QuestData.QuestLoaderContext();
      ctx.gameType = 'MoM';
      ctx.isMoM = true;
      ctx.maxHeroes = 5;
      ctx.defaultHeroes = 2;
      ctx.currentLang = 'Spanish';
      ctx.questListMode = QuestListMode.ONLINE;

      const mismatchDir = '/AppData/Valkyrie/Download/D2EMismatch';
      Directory.createDirectory(mismatchDir);
      File.writeAllText(mismatchDir + '/quest.ini', '[Quest]\nformat=21\ntype=D2E\n');
      const qMismatch = new QuestData.Quest(mismatchDir + '/', ctx);

      const ckId = [...QuestFormat.SCENARIOS_THAT_REQUIRE_CONVERSION_KIT][0]!;
      const ckDir = '/AppData/Valkyrie/Download/' + ckId;
      Directory.createDirectory(ckDir);
      File.writeAllText(
        ckDir + '/quest.ini',
        '[Quest]\nformat=10\ntype=MoM\ndefaultlanguage=English\nauthors_short.English=FallbackAuth\nlatest_update=not-a-date\n[QuestText]\n',
      );
      const qCk = new QuestData.Quest(ckDir + '\\', ctx);
      const onlineAuthor = qCk.getShortAuthor();
      ctx.questListMode = QuestListMode.LOCAL;
      const localAuthor = qCk.getShortAuthor();

      const qNoCtx = new QuestData.Quest('noctx', new Map([['format', String(QuestFormat.CURRENT_VERSION)], ['type', 'MoM']]));
      (qNoCtx as unknown as { context: null }).context = null;

      expect({
        mismatchValid: qMismatch.valid,
        ckValid: qCk.valid,
        hasCkPack: qCk.packs.includes('MoM1CK'),
        defaultMusicOn: qCk.defaultMusicOn,
        onlineAuthor,
        localUnknown: localAuthor.includes('AUTHORS_UNKNOWN'),
        noCtxStr: qNoCtx.toString().includes('[Quest]'),
      }).toEqual({
        mismatchValid: false,
        ckValid: true,
        hasCkPack: true,
        defaultMusicOn: true,
        onlineAuthor: 'FallbackAuth',
        localUnknown: true,
        noCtxStr: true,
      });
    });

    it('constructs QuestData from Quest object and returns null quest when [Quest] section is absent', () => {
      const ctx = new QuestData.QuestLoaderContext();
      ctx.gameType = 'MoM';
      ctx.isMoM = true;
      const minDir = '/AppData/Valkyrie/Download/MinQuest';
      Directory.createDirectory(minDir);
      File.writeAllText(minDir + '/quest.ini', '[Quest]\nformat=21\ntype=MoM\n');
      const qdMin = new QuestData(new QuestData.Quest(minDir, ctx));

      const noQuestSecDir = '/AppData/Valkyrie/Download/NoQuestSec';
      Directory.createDirectory(noQuestSecDir);
      File.writeAllText(noQuestSecDir + '/quest.ini', '[Other]\na=1\n');
      const qdNoSec = new QuestData(noQuestSecDir + '/quest.ini');

      expect({ minValid: qdMin.quest.valid, noSecQuest: qdNoSec.quest }).toEqual({
        minValid: true,
        noSecQuest: null,
      });
    });

    it('records quest-file-unreadable when extra QuestData ini is missing', () => {
      const badExtraDir = '/AppData/Valkyrie/Download/BadExtra';
      Directory.createDirectory(badExtraDir);
      File.writeAllText(badExtraDir + '/quest.ini', '[Quest]\nformat=21\ntype=MoM\n[QuestData]\nmissing.ini=\n');
      expect(() => new QuestData(badExtraDir + '/quest.ini')).toThrow();
      expect(Application.fatalErrors).toContainEqual(expect.objectContaining({ reason: 'quest-file-unreadable' }));
    });

    it('records duplicate-component when component name appears in multiple ini files', () => {
      const dupDir = '/AppData/Valkyrie/Download/DupComp';
      Directory.createDirectory(dupDir);
      File.writeAllText(dupDir + '/quest.ini', '[Quest]\nformat=21\ntype=MoM\n[QuestData]\na.ini=\nb.ini=\n');
      File.writeAllText(dupDir + '/a.ini', '[Event1]\n');
      File.writeAllText(dupDir + '/b.ini', '[Event1]\n');
      expect(() => new QuestData(dupDir + '/quest.ini')).toThrow();
      expect(Application.fatalErrors).toContainEqual(expect.objectContaining({ reason: 'duplicate-component' }));
    });

    it('supports format <= 8 EventEnd backwards compatibility and Event.changeReference no-op', () => {
      const evEnd = new QuestData.Event(
        'EventEnd1',
        new Map([
          ['conditions', '$x,=,1 $y,=,2'],
          ['quota', '5'],
          ['display', 'true'],
          ['buttons', '0'],
        ]),
        'events.ini',
        8,
      );
      const ev2 = new QuestData.Event('EventA', new Map([['add', 'X Y'], ['remove', 'Z']]), 'e.ini', 21);
      ev2.changeReference('Other', '');

      expect({
        opsCount: evEnd.operations.length,
        btnCount: evEnd.buttons.length,
        quota: evEnd.quota,
        hasQuotaStr: evEnd.toString().includes('quota=5'),
        addComponents: ev2.addComponents,
      }).toEqual({
        opsCount: 1,
        btnCount: 1,
        quota: 5,
        hasQuotaStr: true,
        addComponents: ['X', 'Y'],
      });
    });

    it('handles Door, UI, Token(D2E), Puzzle, Spawn(non-unique), and CustomMonster default branches', () => {
      const doorDef = new QuestData.Door('DoorDef', new Map(), null, 'door.ini');
      const uiRight = new QuestData.UI('UIRight', new Map([['halign', 'right'], ['valign', 'bottom']]), null, 'ui.ini');

      Game.game = makeMockGame('D2E');
      const d2eTok = new QuestData.Token('TokD2E');
      Game.game = makeMockGame('MoM');

      const puzDef = new QuestData.Puzzle('PuzDef', new Map(), 'puzzles.ini');
      const spawnNonUnique = new QuestData.Spawn(
        'SpawnNU',
        new Map([
          ['monster', 'MonsterCultist CustomA'],
          ['uniquehealth', '3'],
          ['uniquehealthhero', '1'],
        ]),
        null,
        'spawns.ini',
      );
      spawnNonUnique.changeReference('MonsterCultist', 'MonsterOther');
      spawnNonUnique.changeReference('CustomA', 'CustomB');

      const cmDef = new QuestData.CustomMonster('CMDef', new Map([['activation', '1'], ['attacks', 'magic']]), '/q/monsters.ini');
      const imgEmpty = cmDef.getImagePath();
      const imgPlaceEmpty = cmDef.getImagePlacePath();
      cmDef.changeReference('Activation1', '');
      const clearedActs = [...cmDef.activations];
      cmDef.activations = ['1'];
      cmDef.changeReference('Activation1', 'Activation2');

      expect({
        doorHasColor: doorDef.toString().includes('color='),
        uiHalign: uiRight.toString().includes('halign=right'),
        uiValign: uiRight.toString().includes('valign=bottom'),
        d2eTokSize: d2eTok.tokenSize,
        puzHasClass: puzDef.toString().includes('class='),
        spawnMTypes: spawnNonUnique.mTypes,
        spawnHasHealth: spawnNonUnique.toString().includes('uniquehealth=3'),
        imgEmpty,
        imgPlaceEmpty,
        clearedActs,
        updatedActs: cmDef.activations,
      }).toEqual({
        doorHasColor: false,
        uiHalign: true,
        uiValign: true,
        d2eTokSize: 'small',
        puzHasClass: false,
        spawnMTypes: ['MonsterCultist', 'CustomB'],
        spawnHasHealth: true,
        imgEmpty: '',
        imgPlaceEmpty: '',
        clearedActs: [],
        updatedActs: ['2'],
      });
    });

    it('ignores unknown component sections and updates DefeatedUnique triggers', () => {
      const qDir = '/AppData/Valkyrie/Download/BranchQuest';
      Directory.createDirectory(qDir);
      File.writeAllText(qDir + '/quest.ini', '[Quest]\nformat=21\ntype=MoM\n[QuestData]\ncomp.ini=\n');
      File.writeAllText(qDir + '/comp.ini', '[UnknownType1]\nfoo=bar\n[EventU]\ntrigger=DefeatedUniqueMon1\n[UIPlain]\nimage=p.png\n');
      const qdB = new QuestData(qDir + '/quest.ini');
      const evU = qdB.components.get('EventU') as QuestData.Event;
      evU.changeReference('Mon1', 'Mon2');
      const uiP = qdB.components.get('UIPlain') as QuestData.UI;

      expect({
        hasUnknown: qdB.components.has('UnknownType1'),
        updatedTrigger: evU.trigger,
        uiImgStr: uiP.toString().includes('image=p.png'),
      }).toEqual({
        hasUnknown: false,
        updatedTrigger: 'DefeatedUniqueMon2',
        uiImgStr: true,
      });
    });

    it.each([
      ['Tile', () => new QuestData.Tile('TMin', new Map([['side', 'TileSideDefault']]), 'tiles.ini'), 'side=TileSideDefault'],
      ['Token', () => new QuestData.Token('TokMin', new Map(), null, 'tokens.ini'), 'type='],
      ['Event', () => new QuestData.Event('EvMin', new Map(), 'e.ini', 21), 'buttons=1'],
      ['Spawn', () => new QuestData.Spawn('SpMin', new Map(), null, 's.ini'), '[SpMin]'],
      ['MPlace', () => new QuestData.MPlace('MpMin', new Map(), 'm.ini'), '[MpMin]'],
      ['QItem', () => new QuestData.QItem('QiMin', new Map([['starting', 'false']]), 'i.ini'), 'starting=False'],
      ['Activation', () => new QuestData.Activation('AcMin', new Map(), 'a.ini'), '[AcMin]'],
      ['CustomMonster', () => new QuestData.CustomMonster('CmMin', new Map(), '/q/m.ini'), '[CmMin]'],
      ['Quest', () => new QuestData.Quest('QMin2', new Map([['format', '21']])), '[Quest]'],
    ])('serializes minimal %s instance with %s', (_label, factory, expectedSubstr) => {
      expect(factory().toString()).toContain(expectedSubstr);
    });
  });
});
