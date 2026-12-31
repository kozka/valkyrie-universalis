import { afterEach, describe, expect, it } from 'vitest';
import {
  Application,
  Color,
  ContentData,
  Directory,
  File,
  Game,
  HeadlessUI,
  ImageData,
  MonsterData,
  Quest,
  QuestData,
  QuestsManager,
  TileSideData,
  TokenData,
  ValkyrieDebug,
  VirtualFileSystem,
  setFileSystem,
} from '../src/index.ts';
import { Hero, Monster } from '../src/Quest/quest/ActorInstances.ts';
import { Door, Tile, Token, UI } from '../src/Quest/quest/BoardInstances.ts';

const PNG_1X1 = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
  0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 0x90, 0x77, 0x53, 0xde, 0, 0, 0, 12,
  0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0, 0, 0x03, 0x01, 0x01, 0,
  0x18, 0xdd, 0x8d, 0xb0, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

describe('Quest split instances coverage', () => {
  const prevGame = Game.game;
  const prevBlank = Tile.blankMissingTiles;

  afterEach(() => {
    Game.game = prevGame;
    Tile.blankMissingTiles = prevBlank;
  });

  function setup(): { game: Game; quits: string[] } {
    setFileSystem(new VirtualFileSystem());
    Application.applicationDataPath = '/AppData';
    Application.temporaryCachePath = '/Temp';
    Application.streamingAssetsPath = '/StreamingAssets';
    Directory.createDirectory('/StreamingAssets/content');
    Directory.createDirectory('/AppData/Valkyrie/Content');
    Directory.createDirectory('/Temp/Q');
    File.writeAllText('/Temp/Q/quest.ini', '[Quest]\nformat=21\ntype=MoM\n');
    File.writeAllBytes('/Temp/Q/custom.png', PNG_1X1);

    const game = new Game();
    game.gameType.typeName = () => 'MoM';
    game.cd = new ContentData('/AppData/Valkyrie/Content');
    game.ui = new HeadlessUI();
    Game.game = game;
    game.questsList = new QuestsManager();

    const qd = new QuestData('/Temp/Q/quest.ini');
    qd.quest.path = '/Temp/Q';
    const cm = new QuestData.CustomMonster('CustomMonsterBoss');
    cm.healthBase = 5;
    cm.healthPerHero = 2;
    qd.components.set('CustomMonsterBoss', cm);
    const act = new QuestData.Activation('ActivationBoss');
    qd.components.set('ActivationBoss', act);

    const q = new Quest(qd.quest);
    q.qd = qd;
    q.heroes = [
      { heroData: null, selected: true } as never,
      { heroData: null, selected: true } as never,
    ];
    game.currentQuest = q;

    const quits: string[] = [];
    Application.quit = (reason: string) => { quits.push(reason); };
    return { game, quits };
  }

  it('covers ActorInstances Monster save migration, getMonster, and getHealth', () => {
    const { game } = setup();
    const save = new Map<string, string>([
      ['type', 'UniqueMonsterBoss'],
      ['duplicate', '2'],
      ['activation', 'ActivationBoss'],
      ['healthmod', '3'],
      ['activated', 'false'],
      ['minionStarted', 'false'],
      ['masterStarted', 'false'],
      ['unique', 'false'],
      ['damage', '0'],
      ['uniqueText', ''],
      ['uniqueTitle', ''],
    ]);
    const m = new Monster(save);
    expect(m.getIdentifier()).toBe('CustomMonsterBoss:2');
    expect(m.getHealth()).toBe(8);

    game.currentQuest!.monsters.push(m);
    expect(Monster.getMonster('CustomMonsterBoss:2')).toBe(m);
    expect(Monster.getMonster('CustomMonsterBoss:9')).toBeNull();
    expect(Monster.getMonster('invalid')).toBeNull();

    const origGet = game.cd.get.bind(game.cd);
    game.cd.get = ((type: unknown, key: string) => {
      if (key === 'SkillA') return { xp: 2 } as never;
      return origGet(type as never, key);
    }) as typeof game.cd.get;

    const h = new Hero(
      new Map<string, string>([
        ['activated', 'true'],
        ['defeated', 'false'],
        ['id', '1'],
        ['class', 'ClassA ClassB'],
        ['skills', 'SkillA'],
        ['xp', '5'],
      ]),
    );
    expect(h.hybridClass).toBe('ClassB');
    expect(h.availableXP()).toBe(3);
    expect(h.toString()).toContain('activated=True');

    const m2 = new Monster({
      cMonster: m.monsterData,
      qMonster: new QuestData.Spawn('Spawn1', new Map(), game, 'events.ini'),
      getUniqueTitle: () => m.uniqueTitle,
    } as never);
    expect(m2.duplicate).toBe(0);
  });

  it('covers BoardInstances Tile, Token, and UI branches', () => {
    const { game, quits } = setup();
    const origTryGet = game.cd.tryGet.bind(game.cd);
    const origContains = game.cd.containsKey.bind(game.cd);
    const origGet = game.cd.get.bind(game.cd);

    const imgData = new ImageData('ImageCustom', new Map([['image', '/Temp/Q/custom.png']]), '', ['MoM']);
    const tokSearch = new TokenData('TokenSearch', new Map([['image', '/Temp/Q/custom.png'], ['pxPerSquare', '1']]), '');
    const monData = new MonsterData('MonsterCultist', new Map([['image', '/Temp/Q/custom.png']]), '');
    const badTile = new TileSideData('TileSideBadImg', new Map([['image', '/Temp/Q/missing.png']]), '', ['MoM']);

    game.cd.tryGet = ((type: unknown, key: string) => {
      if (type === ImageData && key === 'ImageCustom') return imgData;
      if (type === TileSideData && key === 'TileSideBadImg') return badTile;
      return origTryGet(type as never, key);
    }) as typeof game.cd.tryGet;
    game.cd.containsKey = ((type: unknown, key: string) => {
      if (type === TokenData && key === 'TokenSearch') return true;
      if (type === MonsterData && key === 'MonsterCultist') return true;
      return origContains(type as never, key);
    }) as typeof game.cd.containsKey;
    game.cd.get = ((type: unknown, key: string) => {
      if (type === TokenData && key === 'TokenSearch') return tokSearch;
      if (type === MonsterData && key === 'MonsterCultist') return monData;
      return origGet(type as never, key);
    }) as typeof game.cd.get;

    // Tile with customImage via ImageData and file
    const qt1 = new QuestData.Tile('Tile1');
    qt1.customImage = 'ImageCustom';
    const t1 = new Tile(qt1, game);
    expect(t1.getEvent()).toBeNull();
    t1.remove();

    const qt2 = new QuestData.Tile('Tile2');
    qt2.customImage = 'custom.png';
    qt2.top = 1;
    qt2.left = 1;
    new Tile(qt2, game);

    // Tile missing TileSide with blankMissingTiles toggle
    const qtMissing = new QuestData.Tile('TileMissing');
    qtMissing.tileSideName = 'NoSuchTile';
    Tile.blankMissingTiles = true;
    new Tile(qtMissing, game);
    Tile.blankMissingTiles = false;
    new Tile(qtMissing, game);

    const qtBadImg = new QuestData.Tile('TileBadImg');
    qtBadImg.tileSideName = 'BadImg';
    Tile.blankMissingTiles = true;
    new Tile(qtBadImg, game);
    Tile.blankMissingTiles = false;
    new Tile(qtBadImg, game);
    expect(quits).toEqual(['tileside-missing', 'tile-image-unreadable']);

    // Token sizes & fallbacks
    for (const size of ['medium', 'huge', 'massive', '2', 'bad'] as const) {
      const qtok = new QuestData.Token(`Token_${size}`);
      qtok.tokenName = 'MonsterCultist';
      qtok.tokenSize = size;
      new Token(qtok, game);
    }
    const qtokCustom = new QuestData.Token('TokenCustom');
    qtokCustom.customImage = 'ImageCustom';
    qtokCustom.tokenSize = 'Original';
    new Token(qtokCustom, game);

    const qtokFallback = new QuestData.Token('TokenFallback');
    qtokFallback.tokenName = 'MissingToken';
    new Token(qtokFallback, game);

    // UI branches
    const qui1 = new QuestData.UI('UI1');
    qui1.fadeSpeed = 'instant';
    qui1.imageName = 'ImageCustom';
    const ui1 = new UI(qui1, game);
    expect(ui1.getColor()).toEqual(new Color(1, 1, 1, 1));
    ui1.setColor(new Color(0.5, 0.5, 0.5, 0.5));
    ui1.setVisible(0.2);
    ui1.setVisible(0.8);
    ui1.remove();

    const qui2 = new QuestData.UI('UI2');
    qui2.fadeSpeed = 'slow';
    qui2.imageName = 'missing-ui.png';
    const ui2 = new UI(qui2, game);
    expect(ui2.getColor()).toEqual(Color.clear);

    const qui3 = new QuestData.UI('UI3');
    qui3.textBackgroundColor = 'black';
    const ui3 = new UI(qui3, game);
    ui3.setColor(new Color(1, 0, 0, 0.5));
    expect(ui3.getColor().r).toBe(1);

    const qDoor = new QuestData.Door('Door1');
    const door = new Door(qDoor, game);
    expect(door.getEvent()).toBe(qDoor);
    door.setColor(new Color(0.2, 0.3, 0.4, 1));
    expect(door.getColor().r).toBeCloseTo(0.2);
    door.remove();
  });
});
