// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/UnitTests/Editor/ContentDataTests.cs
// FormatterServices.GetUninitializedObject becomes Object.create(ContentData.prototype): no constructor runs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentData, ContentPack, DictionaryI18n, Game, LocalizationRead, QuestListMode } from '../src/index.ts';
import { Application } from '../src/platform/Application.ts';
import { Directory, File, setFileSystem } from '../src/platform/SystemIO.ts';
import { Vector2 } from '../src/platform/Vector2.ts';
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

function makeDds(width: number, height: number, fourCcOrBpp: { fourCc?: number; bpp?: number }): Uint8Array {
  const buf = new Uint8Array(132);
  buf[4] = 124;
  buf[12] = height & 0xff;
  buf[13] = (height >> 8) & 0xff;
  buf[16] = width & 0xff;
  buf[17] = (width >> 8) & 0xff;
  if (fourCcOrBpp.fourCc !== undefined) buf[87] = fourCcOrBpp.fourCc;
  if (fourCcOrBpp.bpp !== undefined) buf[88] = fourCcOrBpp.bpp;
  return buf;
}

function makePvr(width: number, height: number, pixelFormat: number): Uint8Array {
  const buf = new Uint8Array(60);
  const view = new DataView(buf.buffer);
  view.setBigInt64(8, BigInt(pixelFormat), true);
  view.setInt32(24, height, true);
  view.setInt32(28, width, true);
  return buf;
}

function makePng(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    (width >> 24) & 0xff, (width >> 16) & 0xff, (width >> 8) & 0xff, width & 0xff,
    (height >> 24) & 0xff, (height >> 16) & 0xff, (height >> 8) & 0xff, height & 0xff,
    8, 6, 0, 0, 0, 0, 0, 0, 0,
  ]);
}

describe('ContentDataTests', () => {
  beforeEach(() => {
    // Clear existing dictionaries to avoid side effects
    LocalizationRead.dicts.clear();

    // Set up a dummy pck dictionary
    const pckDict = new DictionaryI18n();
    pckDict.addEntry('BOXED', 'Boxed Content');
    LocalizationRead.addDictionary('pck', pckDict);
  });

  it('GetContentName_CustomContentPack_NoTranslation_ReturnsTranslatedOrPlain', () => {
    // Arrange
    const cd = Object.create(ContentData.prototype) as ContentData;
    cd.allPacks = [];

    const cp = new ContentPack();
    cp.id = 'SOTP';
    cp.name = 'Sands ofthe Past Content Pack';
    cd.allPacks.push(cp);

    // Act
    const name = cd.getContentName('SOTP');

    // Assert
    expect(name).toBe('Sands ofthe Past Content Pack');
  });

  it('GetContentName_OfficialPack_WithTranslation_ReturnsTranslated', () => {
    // Arrange
    const cd = Object.create(ContentData.prototype) as ContentData;
    cd.allPacks = [];

    const cp = new ContentPack();
    cp.id = 'BOX';
    cp.name = '{pck:BOXED}';
    cd.allPacks.push(cp);

    // Act
    const name = cd.getContentName('BOX');

    // Assert
    expect(name).toBe('Boxed Content');
  });
});

describe('ContentData extra coverage', () => {
  let savedGame: Game | null;
  let savedStreaming: string;
  let savedAppData: string;
  let savedTemp: string;

  beforeEach(() => {
    savedGame = Game.game;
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
    Game.game = makeMockGame();
  });

  afterEach(() => {
    Game.game = savedGame;
    Application.streamingAssetsPath = savedStreaming;
    Application.applicationDataPath = savedAppData;
    Application.temporaryCachePath = savedTemp;
    Application.fatalErrors = [];
    LocalizationRead.dicts.clear();
    ContentData.textureCache = null;
    vi.restoreAllMocks();
  });

  it('throws on null texture path and returns null for missing texture', () => {
    expect(() => ContentData.resolveTextureFile(null as unknown as string)).toThrow();
    expect(() => ContentData.fileToTexture(null as unknown as string)).toThrow();
    expect(ContentData.fileToTexture('/missing')).toBeNull();
  });

  it('resolves, caches, and crops PNG textures and rejects invalid PNG', () => {
    File.writeAllBytes('/tex/test.png', makePng(16, 16));
    File.writeAllBytes('/tex/bad.png', new Uint8Array([1, 2, 3]));
    const resolved = ContentData.resolveTextureFile('/tex/test');
    const pngTex = ContentData.fileToTexture('/tex/test');
    const cached = ContentData.fileToTexture('/tex/test');
    const subTex = ContentData.fileToTexture('/tex/test', new Vector2(0, 0), new Vector2(8, 8));
    const badPng = ContentData.fileToTexture('/tex/bad.png');

    expect({
      resolved,
      sameCached: pngTex !== null && cached === pngTex,
      hasSubTex: subTex !== null,
      badPng,
    }).toEqual({
      resolved: '/tex/test.png',
      sameCached: true,
      hasSubTex: true,
      badPng: null,
    });
  });

  it.each([
    ['/tex/dxt5.dds', makeDds(8, 8, { fourCc: 0x35 }), false],
    ['/tex/dxt1.dds', makeDds(8, 8, { fourCc: 0x31 }), false],
    ['/tex/rgba32.dds', makeDds(8, 8, { bpp: 32 }), false],
    ['/tex/rgb24.dds', makeDds(8, 8, { bpp: 24 }), false],
    ['/tex/badhdr.dds', new Uint8Array(128), true],
    ['/tex/etc2.pvr', makePvr(8, 8, 22), false],
    ['/tex/etc2_8.pvr', makePvr(8, 8, 23), false],
    ['/tex/unknown.pvr', makePvr(8, 8, 99), true],
    ['/tex/short.pvr', new Uint8Array(10), true],
  ] as const)('loads texture %s (expectNull=%s)', (path, bytes, expectedNull) => {
    File.writeAllBytes(path, bytes);
    expect(ContentData.fileToTexture(path) === null).toBe(expectedNull);
  });

  it('resolves getContentName via pck dictionary and falls back on missing id', () => {
    Directory.createDirectory('/StreamingAssets/content/MoM');
    const cd = new ContentData('/StreamingAssets/content/MoM');
    LocalizationRead.addDictionary('pck', new DictionaryI18n(['.,English', 'PLAIN_ID,Translated Plain'], 'English'));
    const cp2 = new ContentPack();
    cp2.id = 'PLAIN_ID';
    cp2.name = 'PLAIN_ID';
    cd.allPacks.push(cp2);

    expect({
      translated: cd.getContentName('PLAIN_ID'),
      missing: cd.getContentName('NO_SUCH_ID'),
    }).toEqual({
      translated: 'Translated Plain',
      missing: 'NO_SUCH_ID',
    });
  });

  it('handles addPackByGameType filtering, missing name, missing ini, and duplicate id replacement', () => {
    Directory.createDirectory('/StreamingAssets/content/MoM');
    const cd = new ContentData('/StreamingAssets/content/MoM');
    Directory.createDirectory('/OtherPack');
    File.writeAllText('/OtherPack/content_pack.ini', '[ContentPack]\nname=Other\ntype=D2E\n');
    cd.addPackByGameType(true, false, '/OtherPack/content_pack.ini', true);

    Directory.createDirectory('/NoNamePack');
    File.writeAllText('/NoNamePack/content_pack.ini', '[ContentPack]\ntype=MoM\n');
    cd.addPackByGameType(true, false, '/NoNamePack/content_pack.ini', true);
    cd.addPackByGameType(true, false, '/NoNamePack/content_pack.ini', false);

    Directory.createDirectory('/MissingIniDir');
    cd.addPackByGameType(false, false, '/MissingIniDir/content_pack.ini', true);

    const cp = new ContentPack();
    cp.id = 'PLAIN_ID';
    cp.name = 'PLAIN_ID';
    cd.allPacks.push(cp);
    Directory.createDirectory('/DupIdPack');
    File.writeAllText('/DupIdPack/content_pack.ini', '[ContentPack]\nname=UpdatedPlain\nid=PLAIN_ID\ntype=MoM\nimage=img.png\n');
    cd.addPackByGameType(false, false, '/DupIdPack/content_pack.ini', true);

    expect({
      hasOther: cd.getPacks().includes('Other'),
      updatedName: cd.getPackById('PLAIN_ID')?.name,
      fatalErrors: Application.fatalErrors,
    }).toEqual({
      hasOther: false,
      updatedName: 'UpdatedPlain',
      fatalErrors: expect.arrayContaining([expect.objectContaining({ reason: 'content-pack-without-name' })]),
    });
  });

  it('handles missing temp image, short DDS, and unknown DDS pixel format', () => {
    expect(ContentData.fileToTexture('/Temp/temp_img.png')).toBeNull();
    File.writeAllBytes('/tex/short.dds', new Uint8Array([0, 0, 0, 0, 124, 0, 0, 0]));
    expect(() => ContentData.fileToTexture('/tex/short.dds')).toThrow();
    File.writeAllBytes('/tex/unk.dds', makeDds(4, 4, {}));
    expect(() => ContentData.fileToTexture('/tex/unk.dds')).toThrow();
  });

  it('returns null when readAllBytes throws in ddsToTexture or imageToTexture', () => {
    File.writeAllBytes('/tex/err.dds', makeDds(4, 4, { fourCc: 0x31 }));
    File.writeAllBytes('/tex/err.png', makePng(4, 4));
    vi.spyOn(File, 'readAllBytes').mockImplementation(() => {
      throw new Error('read failure');
    });
    expect({
      dds: ContentData.fileToTexture('/tex/err.dds'),
      png: ContentData.fileToTexture('/tex/err.png'),
    }).toEqual({ dds: null, png: null });
  });
});
