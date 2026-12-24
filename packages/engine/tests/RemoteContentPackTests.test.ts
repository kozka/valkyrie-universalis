// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/UnitTests/Editor/RemoteContentPackTests.cs
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ContentData,
  Game,
  HTTPManager,
  LocalizationRead,
  QuestListMode,
  RemoteContentPack,
  RemoteContentPackListMode,
  RemoteContentPackManager,
  ValkyrieConstants,
} from '../src/index.ts';
import { Application } from '../src/platform/Application.ts';
import { Directory, File, setFileSystem } from '../src/platform/SystemIO.ts';
import { VirtualFileSystem } from '../src/platform/VirtualFileSystem.ts';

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

describe('RemoteContentPackTests', () => {
  it('GetTitle_ReturnsUserLanguage_WhenAvailable', () => {
    const rcp = new RemoteContentPack('test', new Map());
    rcp.languages_name = new Map([
      ['English', 'Test Title'],
      ['German', 'Test Titel'],
    ]);

    expect(rcp.getTitle('German')).toBe('Test Titel');
  });

  it('GetTitle_ReturnsDefaultLanguage_WhenUserLanguageMissing', () => {
    const rcp = new RemoteContentPack('test', new Map());
    rcp.languages_name = new Map([['English', 'Test Title']]);

    expect(rcp.getTitle('German')).toBe('Test Title');
  });

  it('GetTitle_ReturnsFirstAvailable_WhenUserAndDefaultMissing', () => {
    const rcp = new RemoteContentPack('test', new Map());
    rcp.languages_name = new Map([['Spanish', 'Titulo de prueba']]);

    expect(rcp.getTitle('German')).toBe('Titulo de prueba');
  });

  it('GetTitle_ReturnsEmpty_WhenNoLanguages', () => {
    const rcp = new RemoteContentPack('test', new Map());
    rcp.languages_name = new Map();

    expect(rcp.getTitle('German')).toBe('');
  });

  it('GetDescription_ReturnsUserLanguage_WhenAvailable', () => {
    const rcp = new RemoteContentPack('test', new Map());
    rcp.languages_description = new Map([
      ['English', 'Description'],
      ['German', 'Beschreibung'],
    ]);

    expect(rcp.getDescription('German')).toBe('Beschreibung');
  });
});

describe('RemoteContentPack & RemoteContentPackManager', () => {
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

  describe('RemoteContentPack', () => {
    const makePackData = () =>
      new Map([
        ['name.English', 'Base Pack'],
        ['name.French', 'Pack Base'],
        ['description.English', 'Desc EN'],
        ['description.French', 'Desc FR'],
        ['type', 'MoM'],
        ['image', 'img\\cover.png'],
        ['version', '1.2.3'],
        ['url', 'https://example.com/pack.zip'],
        ['latest_update', '2026-10-15T07:48:18Z'],
      ]);

    it('populates fields, normalizes image slashes, parses date, and resolves localized text', () => {
      const rcp = new RemoteContentPack('BASE', makePackData());
      expect({
        valid: rcp.valid,
        image: rcp.image,
        version: rcp.version,
        package_url: rcp.package_url,
        year: rcp.latest_update.getUTCFullYear(),
        titleFr: rcp.getTitle('French'),
        descFr: rcp.getDescription('French'),
        descDeFallback: rcp.getDescription('German'),
      }).toEqual({
        valid: true,
        image: 'img/cover.png',
        version: '1.2.3',
        package_url: 'https://example.com/pack.zip',
        year: 2026,
        titleFr: 'Pack Base',
        descFr: 'Desc FR',
        descDeFallback: 'Desc EN',
      });
    });

    it('serializes RemoteContentPack fields in toString', () => {
      const str = new RemoteContentPack('BASE', makePackData()).toString();
      expect(
        ['[RemoteContentPack]', 'identifier=BASE', 'image=img/cover.png', 'version=1.2.3', 'name.English=Base Pack'].every(
          (s) => str.includes(s),
        ),
      ).toBe(true);
    });

    it('handles invalid latest_update, omitted image/version, and description fallbacks', () => {
      const rcp = new RemoteContentPack(
        'EMPTY',
        new Map([
          ['latest_update', 'not-a-date'],
          ['image', ''],
        ]),
      );
      const str = rcp.toString();
      rcp.languages_description = new Map([['Spanish', 'Hola']]);
      const spanishFallback = rcp.getDescription('German');
      rcp.languages_description = new Map();
      const emptyFallback = rcp.getDescription('German');

      expect({
        minTime: rcp.latest_update.getTime(),
        hasImage: str.includes('image='),
        hasVersion: str.includes('version='),
        spanishFallback,
        emptyFallback,
      }).toEqual({
        minTime: -62135596800000,
        hasImage: false,
        hasVersion: false,
        spanishFallback: 'Hola',
        emptyFallback: '',
      });
    });
  });

  describe('RemoteContentPackManager', () => {
    const manifestIni = [
      '[PACK1]',
      'name.English=Pack One',
      'description.English=Desc One',
      'type=MoM',
      'version=2.0',
      'url=https://example.com/p1.zip',
      '[PACK2]',
      'name.English=Pack Two',
      'type=MoM',
      'version=1.0',
    ].join('\n');

    it('returns MoMCustom from getCustomCategory', () => {
      expect(RemoteContentPackManager.getCustomCategory()).toBe('MoMCustom');
    });

    it('downloads list, transitions from DOWNLOADING to ONLINE, and detects local update', async () => {
      const customPath = ContentData.customContentPackPath();
      Directory.createDirectory(customPath);
      File.writeAllText(customPath + ValkyrieConstants.ContentPackManifestPath, '[PACK1]\nversion=1.0\n');
      HTTPManager.send = async () => ({ text: manifestIni });

      const mgr = new RemoteContentPackManager();
      const initialMode = mgr.content_pack_list_Mode;
      const results: boolean[] = [];
      mgr.register_cb_download((ok) => results.push(ok));
      await Promise.resolve();
      await Promise.resolve();

      const p1 = mgr.getContentPackData('PACK1');
      expect({
        initialMode,
        results,
        finalMode: mgr.content_pack_list_Mode,
        downloaded: p1.downloaded,
        updateAvailable: p1.update_available,
      }).toEqual({
        initialMode: RemoteContentPackListMode.DOWNLOADING,
        results: [true],
        finalMode: RemoteContentPackListMode.ONLINE,
        downloaded: true,
        updateAvailable: true,
      });
    });

    it('updates pack availability and resets local cache when marked unavailable', async () => {
      HTTPManager.send = async () => ({ text: manifestIni });
      const mgr = new RemoteContentPackManager();
      await Promise.resolve();
      await Promise.resolve();

      mgr.setContentPackAvailability('PACK2', true);
      const afterEnable = mgr.getContentPackData('PACK2').downloaded;
      mgr.local_RemoteContentPack_data = new Map([['PACK1', mgr.getContentPackData('PACK1')]]);
      mgr.setContentPackAvailability('PACK2', false);

      expect({
        afterEnable,
        afterDisable: mgr.getContentPackData('PACK2').downloaded,
        localCache: mgr.local_RemoteContentPack_data,
      }).toEqual({
        afterEnable: true,
        afterDisable: false,
        localCache: null,
      });
    });

    it('throws when setContentPackAvailability is called for missing pack', async () => {
      HTTPManager.send = async () => ({ text: manifestIni });
      const mgr = new RemoteContentPackManager();
      await Promise.resolve();
      await Promise.resolve();
      expect(() => mgr.setContentPackAvailability('MISSING', true)).toThrow();
    });

    it('switches between LOCAL and ONLINE modes in getContentPackData', async () => {
      HTTPManager.send = async () => ({ text: manifestIni });
      const mgr = new RemoteContentPackManager();
      await Promise.resolve();
      await Promise.resolve();
      const p1 = mgr.getContentPackData('PACK1');

      mgr.setMode(RemoteContentPackListMode.LOCAL);
      mgr.local_RemoteContentPack_data = new Map([['PACK1', p1]]);
      const fromLocal = mgr.getContentPackData('PACK1');
      mgr.setMode(RemoteContentPackListMode.ONLINE);
      const fromOnline = mgr.getContentPackData('PACK1');

      expect({ fromLocal, fromOnline }).toEqual({ fromLocal: p1, fromOnline: p1 });
    });

    it.each([
      ['D2E', RemoteContentPackListMode.DOWNLOADING],
      ['Other', RemoteContentPackListMode.LOCAL],
    ])('initializes mode for gameType %s -> %s', (typeName, expectedMode) => {
      Game.game = makeMockGame(typeName);
      expect(new RemoteContentPackManager().content_pack_list_Mode).toBe(expectedMode);
    });

    it('sets ERROR_DOWNLOAD mode on HTTP error', async () => {
      HTTPManager.send = async () => ({ status: 500, error: 'Server Error' });
      const mgr = new RemoteContentPackManager();
      const results: boolean[] = [];
      mgr.register_cb_download((ok) => results.push(ok));
      await Promise.resolve();
      await Promise.resolve();
      expect({
        results,
        errorDownload: mgr.error_download,
        mode: mgr.content_pack_list_Mode,
      }).toEqual({
        results: [false],
        errorDownload: true,
        mode: RemoteContentPackListMode.ERROR_DOWNLOAD,
      });
    });

    it('sets empty-list error description when manifest text is empty', async () => {
      HTTPManager.send = async () => ({ text: '' });
      const mgr = new RemoteContentPackManager();
      const results: boolean[] = [];
      mgr.register_cb_download((ok) => results.push(ok));
      await Promise.resolve();
      await Promise.resolve();
      expect({ results, desc: mgr.error_download_description }).toEqual({
        results: [false],
        desc: 'ERROR: Quest list is empty',
      });
    });

    it('handles unreadable manifest without callback and no-ops unloadLocalRemoteContentPacks', async () => {
      HTTPManager.send = async () => ({ text: 'not valid ini without section' });
      const rcpm = new RemoteContentPackManager();
      await Promise.resolve();
      await Promise.resolve();
      rcpm.unloadLocalRemoteContentPacks();
      rcpm.remote_RemoteContentPack_data!.set('P1', new RemoteContentPack('P1', new Map()));
      rcpm.setContentPackAvailability('P1', false);
      expect(rcpm.error_download).toBe(true);
    });

    it('continues loading remaining packs when one pack populate throws', async () => {
      HTTPManager.send = async () => ({ text: '[P1]\nname.English=One\n[P2]\nname.English=Two\n' });
      vi.spyOn(RemoteContentPack.prototype, 'populate').mockImplementationOnce(() => {
        throw new Error('bad pack');
      });
      const rcpm = new RemoteContentPackManager();
      await Promise.resolve();
      await Promise.resolve();
      expect(rcpm.remote_RemoteContentPack_data?.has('P2')).toBe(true);
    });

    it('sets error_download when IniRead.readFromString throws', async () => {
      HTTPManager.send = async () => ({ text: '[P1]\nname.English=One\n' });
      const { IniRead } = await import('../src/ValkyrieTools/IniRead.ts');
      vi.spyOn(IniRead, 'readFromString').mockImplementationOnce(() => {
        throw new Error('ini crash');
      });
      const rcpm = new RemoteContentPackManager();
      await Promise.resolve();
      await Promise.resolve();
      expect(rcpm.error_download).toBe(true);
    });
  });
});
