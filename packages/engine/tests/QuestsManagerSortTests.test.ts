// Not ported from Valkyrie: the store list with a scenario that has no name in its default language.
import { zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ContentData,
  Game,
  HTTPManager,
  LocalizationRead,
  QuestData,
  QuestListMode,
  QuestsManager,
  ValkyrieConstants,
} from '../src/index.ts';
import { Application } from '../src/platform/Application.ts';
import { Directory, File, setFileSystem } from '../src/platform/SystemIO.ts';
import { VirtualFileSystem } from '../src/platform/VirtualFileSystem.ts';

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

/** A manager with the store list already downloaded, without downloading it. */
function onlineManager(entries: [string, Map<string, string>][]): QuestsManager {
  const manager = Object.create(QuestsManager.prototype) as QuestsManager;
  Object.assign(manager, {
    quests_sorted_by_author: null,
    quest_list_mode: QuestListMode.ONLINE,
    force_local_quest: false,
    remote_quests_data: new Map(entries.map(([key, data]) => [key, new QuestData.Quest(key, data)])),
  });
  return manager;
}

function entry(lines: Record<string, string>): Map<string, string> {
  return new Map(Object.entries({ format: '21', type: 'MoM', latest_update: '2026-10-15T07:48:18Z', ...lines }));
}

describe('QuestsManager.sortQuests', () => {
  const saved = (Game as unknown as { game: unknown }).game;
  afterEach(() => {
    (Game as unknown as { game: unknown }).game = saved;
  });

  it('keeps the list when a scenario has no name in its default language (ElHorrorDeAylesbury, 15 October 2026)', () => {
    const game = {
      currentLang: 'Spanish',
      stats: { scenarios_stats: new Map() },
      gameType: { typeName: () => 'MoM', maxHeroes: () => 5, defaultHeroes: () => 2 },
      questsList: { quest_list_mode: QuestListMode.ONLINE },
    };
    (Game as unknown as { game: unknown }).game = game;
    const manager = onlineManager([
      ['ElHorrorDeAylesbury', entry({ defaultlanguage: 'Spanish', 'name.Italiano': "L' orrore di Aylesbury", 'name.Italian': "L' orrore di Aylesbury" })],
      ['Otro', entry({ defaultlanguage: 'English', 'name.English': 'Another', 'name.Spanish': 'Otro' })],
    ]);
    expect(() => manager.sortQuests()).not.toThrow();
    expect(manager.getList('name')).toEqual(['ElHorrorDeAylesbury', 'Otro']);
  });

  it('puts a difficulty that is not a number first, as float.CompareTo does (16 October 2026)', () => {
    (Game as unknown as { game: unknown }).game = {
      currentLang: 'English',
      stats: { scenarios_stats: new Map() },
      gameType: { typeName: () => 'MoM', maxHeroes: () => 5, defaultHeroes: () => 2 },
      questsList: { quest_list_mode: QuestListMode.ONLINE },
    };
    const manager = onlineManager(
      (
        [
          ['A', '0.5'],
          ['B', 'NaN'],
          ['C', '0.2'],
          ['D', 'NaN'],
        ] as const
      ).map(([key, difficulty]) => [key, entry({ defaultlanguage: 'English', 'name.English': key, difficulty })]),
    );
    manager.sortQuests();
    expect(manager.getList('difficulty')).toEqual(['D', 'B', 'C', 'A']);
  });
});

describe('QuestsManager', () => {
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

  const storeIni = [
    '[QuestOne]',
    'format=21',
    'type=MoM',
    'defaultlanguage=English',
    'name.English=Alpha',
    'authors_short.English=Author A',
    'difficulty=0.5',
    'lengthmax=90',
    'latest_update=2026-10-01T00:00:00Z',
    'version=2',
    '[QuestTwo]',
    'format=21',
    'type=MoM',
    'defaultlanguage=English',
    'name.English=Beta',
    'authors_short.English=Author B',
    'difficulty=0.8',
    'lengthmax=60',
    'latest_update=2026-10-10T00:00:00Z',
    'version=1',
  ].join('\n');

  const setupOnlineManager = async () => {
    const dlPath = ContentData.downloadPath();
    Directory.createDirectory(dlPath);
    File.writeAllText(dlPath + ValkyrieConstants.ScenarioManifestPath, '[QuestOne]\nversion=1\n');
    (Game.get().stats.scenarios_stats ??= new Map()).set('questone.valkyrie', {
      scenario_avg_rating: 4.5,
      scenario_avg_duration: 75,
      scenario_avg_win_ratio: 0.6,
    } as never);
    HTTPManager.send = async () => ({ text: storeIni });
    const qm = new QuestsManager();
    const results: boolean[] = [];
    qm.register_cb_download((ok) => results.push(ok));
    await Promise.resolve();
    await Promise.resolve();
    qm.sortQuests();
    return { qm, results };
  };

  it('downloads remote quests and detects local update availability', async () => {
    const { qm, results } = await setupOnlineManager();
    expect({
      results,
      downloaded: qm.getQuestData('QuestOne').downloaded,
      updateAvailable: qm.getQuestData('QuestOne').update_available,
    }).toEqual({
      results: [true],
      downloaded: true,
      updateAvailable: true,
    });
  });

  it.each([
    ['author', ['QuestOne', 'QuestTwo']],
    ['name', ['QuestOne', 'QuestTwo']],
    ['difficulty', ['QuestOne', 'QuestTwo']],
    ['duration', ['QuestTwo', 'QuestOne']],
    ['rating', ['QuestTwo', 'QuestOne']],
    ['date', ['QuestOne', 'QuestTwo']],
    ['average_win_ratio', ['QuestTwo', 'QuestOne']],
    ['average_duration', ['QuestTwo', 'QuestOne']],
    ['unknown_sort', ['QuestTwo', 'QuestOne']],
  ])('sorts quests by %s', async (key, expected) => {
    const { qm } = await setupOnlineManager();
    expect(qm.getList(key)).toEqual(expected);
  });

  it('updates quest availability and clears local cache when disabled', async () => {
    const { qm } = await setupOnlineManager();
    qm.local_quests_data = new Map();
    qm.setQuestAvailability('QuestTwo', true);
    const afterEnable = qm.getQuestData('QuestTwo').downloaded;
    qm.setQuestAvailability('QuestTwo', false);
    expect({
      afterEnable,
      afterDisable: qm.getQuestData('QuestTwo').downloaded,
      localCache: qm.local_quests_data,
    }).toEqual({
      afterEnable: true,
      afterDisable: false,
      localCache: null,
    });
  });

  it('loads and unloads local quests in LOCAL mode', async () => {
    const { qm } = await setupOnlineManager();
    const dlPath = ContentData.downloadPath();
    Directory.createDirectory(dlPath + '/LocalQ');
    File.writeAllText(dlPath + '/LocalQ/quest.ini', '[Quest]\nformat=21\ntype=MoM\n[QuestText]\nLocalization.English.txt=\n');
    File.writeAllText(dlPath + '/LocalQ/Localization.English.txt', '.,English\nquest.name,Local Quest\n');
    File.writeAllText(dlPath + ValkyrieConstants.ScenarioManifestPath, '[LocalQ]\nurl=https://example.com/localq\n');

    qm.setMode(QuestListMode.LOCAL);
    const callbacks: number[] = [];
    qm.loadAllLocalQuestsAsync(() => callbacks.push(1));
    qm.sortQuests();
    const localCount = qm.getList('name').length;
    qm.unloadLocalQuests();
    qm.sortQuests();
    expect({ callbacks, localCount }).toEqual({ callbacks: [1], localCount: 1 });
  });

  it('sets ERROR_DOWNLOAD on D2E HTTP error', async () => {
    HTTPManager.send = async () => ({ status: 404, error: 'Not Found' });
    Game.game = makeMockGame('D2E');
    const d2eQm = new QuestsManager();
    const results: boolean[] = [];
    d2eQm.register_cb_download((ok) => results.push(ok));
    await Promise.resolve();
    await Promise.resolve();
    expect({ results, mode: d2eQm.quest_list_mode }).toEqual({
      results: [false],
      mode: QuestListMode.ERROR_DOWNLOAD,
    });
  });

  it('sets empty-list error when store response is empty', async () => {
    HTTPManager.send = async () => ({ text: '' });
    const emptyQm = new QuestsManager();
    const results: boolean[] = [];
    emptyQm.register_cb_download((ok) => results.push(ok));
    await Promise.resolve();
    await Promise.resolve();
    expect({ results, desc: emptyQm.error_download_description }).toEqual({
      results: [false],
      desc: 'ERROR: Quest list is empty',
    });
  });

  it('defaults to LOCAL mode for unknown gameType', () => {
    Game.game = makeMockGame('None');
    expect(new QuestsManager().quest_list_mode).toBe(QuestListMode.LOCAL);
  });

  it('handles unreadable manifest, invalid online quests, and local quest lookup', async () => {
    HTTPManager.send = async () => ({ text: 'not valid ini' });
    const qm = new QuestsManager();
    await Promise.resolve();
    await Promise.resolve();
    const errAfterBadManifest = qm.error_download;

    qm.setMode(QuestListMode.ONLINE);
    qm.error_download = false;
    qm.remote_quests_data = new Map([
      ['InvalidQ', new QuestData.Quest('InvalidQ', new Map([['format', '1']]))],
      [
        'NoNameQ',
        new QuestData.Quest(
          'NoNameQ',
          new Map([
            ['format', '21'],
            ['type', 'MoM'],
            ['defaultlanguage', 'German'],
            ['name.French', 'NomFR'],
          ]),
        ),
      ],
    ]);
    qm.sortQuests();
    const onlineNames = qm.getList('name');

    qm.local_quests_data = new Map([['LQ', new QuestData.Quest('LQ', new Map([['format', '21']]))]]);
    qm.setMode(QuestListMode.LOCAL);
    const localFound = qm.getQuestData('LQ') !== undefined;
    qm.setQuestAvailability('MissingKey', false);

    expect({ errorDownload: errAfterBadManifest, onlineNames, localFound }).toEqual({
      errorDownload: true,
      onlineNames: ['NoNameQ'],
      localFound: true,
    });
  });

  it('continues loading quests when one quest populate throws and sorts with null stats', async () => {
    HTTPManager.send = async () => ({
      text: '[Q1]\nformat=21\ntype=MoM\ndefaultlanguage=English\nname.English=One\n[Q2]\nformat=21\ntype=MoM\n',
    });
    vi.spyOn(QuestData.Quest.prototype, 'populate').mockImplementationOnce(() => {
      throw new Error('bad quest');
    });
    const qm1 = new QuestsManager();
    await Promise.resolve();
    await Promise.resolve();

    Game.get().currentLang = 'French';
    qm1.sortQuests();
    const names = qm1.getList('name');
    (Game.get() as unknown as { stats: null }).stats = null;
    qm1.sortQuests();

    expect({ hasQ2: qm1.remote_quests_data?.has('Q2'), names }).toEqual({
      hasQ2: true,
      names: expect.arrayContaining(['Q2']),
    });
  });

  it('sets error_download when IniRead.readFromString throws in QuestsManager', async () => {
    HTTPManager.send = async () => ({ text: '[Q1]\nformat=21\n' });
    const { IniRead } = await import('../src/ValkyrieTools/IniRead.ts');
    vi.spyOn(IniRead, 'readFromString').mockImplementationOnce(() => {
      throw new Error('qm ini crash');
    });
    const qm2 = new QuestsManager();
    await Promise.resolve();
    await Promise.resolve();
    expect(qm2.error_download).toBe(true);
  });

  it('loads packed local quests when manifest entry has no url', () => {
    const qm = new QuestsManager();
    const dlPath = ContentData.downloadPath();
    Directory.createDirectory(dlPath);
    File.writeAllText(dlPath + ValkyrieConstants.ScenarioManifestPath, '[PackedNoUrl]\nversion=1\n');
    File.writeAllBytes(
      dlPath + '/PackedNoUrl' + ValkyrieConstants.ScenarioDownloadContainerExtension,
      makeZip({ 'quest.ini': '[Quest]\nformat=21\ntype=MoM\n[QuestText]\n' }),
    );
    qm.setMode(QuestListMode.LOCAL);
    qm.loadAllLocalQuests();
    expect(qm.local_quests_data!.size).toBeGreaterThan(0);
  });
});
