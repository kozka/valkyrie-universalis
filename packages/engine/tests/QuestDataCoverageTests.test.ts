import { afterEach, describe, expect, it } from 'vitest';
import {
  Application,
  DictionaryI18n,
  Directory,
  File,
  Game,
  HeadlessUI,
  LocalizationRead,
  QuestData,
  QuestFormat,
  QuestListMode,
  QuestsManager,
  ValkyrieDebug,
  VirtualFileSystem,
  setFileSystem,
} from '../src/index.ts';

describe('QuestData split modules coverage', () => {
  const prevGame = Game.game;
  const prevDebug = ValkyrieDebug.enabled;

  afterEach(() => {
    Game.game = prevGame;
    ValkyrieDebug.enabled = prevDebug;
  });

  function setupGame(type: 'MoM' | 'D2E' = 'MoM'): Game {
    setFileSystem(new VirtualFileSystem());
    Application.applicationDataPath = '/AppData';
    Application.temporaryCachePath = '/Temp';
    Application.streamingAssetsPath = '/StreamingAssets';
    Directory.createDirectory('/StreamingAssets/content');
    Directory.createDirectory('/AppData/Valkyrie/Content');

    const game = new Game();
    game.gameType.typeName = () => type;
    game.gameType.maxHeroes = () => 5;
    game.gameType.defaultHeroes = () => 4;
    game.currentLang = 'English';
    game.fallbackLang = 'Spanish';
    game.ui = new HeadlessUI();
    Game.game = game;
    game.questsList = new QuestsManager();
    return game;
  }

  it('covers QuestComponent parse helpers, removeReference, and Event/Spawn/Puzzle/Activation/QItem serialization', () => {
    const game = setupGame('MoM');
    LocalizationRead.removeDictionary('qst');
    LocalizationRead.addDictionary('qst', new DictionaryI18n('English'));
    game.cd = { keys: () => ['MonsterCultist'], values: () => [] } as unknown as typeof game.cd;
    const logs: string[] = [];
    const off = ValkyrieDebug.onLog((m) => { if (m !== undefined) logs.push(m); });
    ValkyrieDebug.enabled = true;
    try {
      expect(QuestData.QuestComponent.parseFloat('bad')).toBe(0);
      expect(QuestData.QuestComponent.parseInt('bad')).toBe(0);
      expect(QuestData.QuestComponent.parseBool('bad')).toBe(false);
      expect(logs.length).toBe(3);

      const ev = new QuestData.Event('EventA');
      ev.display = false;
      ev.highlight = true;
      ev.heroListName = 'Hero1';
      ev.quotaVar = 'qvar';
      ev.minHeroes = 2;
      ev.maxHeroes = 4;
      ev.addComponents = ['Tile1'];
      ev.removeComponents = ['Token1'];
      ev.trigger = 'StartRound';
      ev.randomEvents = true;
      ev.minCam = true;
      ev.maxCam = true;
      ev.audio = 'boom.ogg';
      ev.music = ['track.ogg'];
      const evStr = ev.toString();
      expect(evStr).toContain('display=false');
      expect(evStr).toContain('quota=qvar');
      expect(evStr).toContain('music=track.ogg');
      ev.removeReference('Tile1');
      expect(ev.addComponents).toEqual([]);

      const evWithOps = new QuestData.Event(
        'EventOps',
        new Map([
          ['operations', 'x,=,1'],
          ['conditions', 'x,==,1 y,==,2'],
        ]),
        'events.ini',
        21,
      );
      expect(evWithOps.toString()).toContain('operations=x,=,1');
      expect(evWithOps.toString()).toContain('vartests=');

      const sp = new QuestData.Spawn('Spawn1');
      game.cd = { keys: () => [], values: () => [] } as unknown as typeof game.cd;
      expect(() => new QuestData.Spawn('SpawnEmpty')).toThrow('InvalidOperationException');
      sp.mTypes = ['MonsterCultist', 'CustomMonster1'];
      sp.mTraitsRequired = ['small'];
      sp.mTraitsPool = ['humanoid'];
      sp.placement = [['Tile1']];
      sp.unique = true;
      sp.uniqueHealthBase = 5;
      sp.uniqueHealthHero = 2;
      sp.activated = true;
      sp.changeReference('Tile1', 'Tile2');
      sp.changeReference('CustomMonster1', '');
      const spStr = sp.toString();
      expect(spStr).toContain('unique=true');
      expect(spStr).toContain('activated=true');
      sp.unique = false;
      expect(sp.toString()).toContain('uniquehealth=5');

      const pz = new QuestData.Puzzle('Puzzle1');
      pz.puzzleClass = 'code';
      pz.skill = '{will}';
      pz.puzzleLevel = 2;
      pz.puzzleAltLevel = 1;
      expect(pz.toString()).toContain('class=code');
      expect(pz.imageType).toBe('');

      const act = new QuestData.Activation('Activation1');
      expect(act.ability_key).toBe('Activation1.ability');
      expect(act.minion_key).toBe('Activation1.minion');
      expect(act.master_key).toBe('Activation1.master');
      expect(act.movebutton_key).toBe('Activation1.movebutton');
      expect(act.move_key).toBe('Activation1.move');
      expect(act.ability.key).toBe('Activation1.ability');
      expect(act.minionActions.key).toBe('Activation1.minion');
      expect(act.masterActions.key).toBe('Activation1.master');
      expect(act.moveButton.key).toBe('Activation1.movebutton');
      expect(act.move.key).toBe('Activation1.move');
      const actStr = act.toString();
      expect(actStr).toContain('[Activation1]');

      const item = new QuestData.QItem('QItem1');
      expect(item.inspect).toBe('');
      item.removeReference('QItem1');

      const cm = new QuestData.CustomMonster('CustomMonster1');
      cm.activations = ['Act1', 'Act2'];
      cm.evadeEvent = 'Ev1';
      cm.horrorEvent = 'Ev2';
      cm.changeReference('ActivationAct1', 'ActivationActRenamed');
      cm.changeReference('ActivationAct2', '');
      cm.changeReference('Ev1', 'Ev1New');
      cm.changeReference('Ev2', '');
      expect(cm.activations).toEqual(['ActRenamed']);
      expect(cm.evadeEvent).toBe('Ev1New');
      expect(cm.horrorEvent).toBe('');
      expect(cm.toString()).toContain('[CustomMonster1]');
    } finally {
      off();
    }
  });

  it('covers QuestManifest getters, legacy packs, conversion kit, and QuestData error paths', () => {
    const game = setupGame('MoM');
    const qDir = '/Temp/QuestCov/';
    Directory.createDirectory('/Temp/QuestCov');
    File.writeAllText(
      '/Temp/QuestCov/quest.ini',
      [
        '[Quest]',
        'format=4',
        'type=MoM',
        'packs=MoM1E FA CotW CustomPack',
        'defaultlanguage=Spanish',
        'minhero=0',
        'maxhero=99',
        'difficulty=0.75',
        '',
        '[QuestData]',
        'extra.ini',
        '',
        '[QuestText]',
        'Localization.English.txt',
      ].join('\n'),
    );
    File.writeAllText('/Temp/QuestCov/extra.ini', '[StartingItemOld]\n');
    File.writeAllText('/Temp/QuestCov/Localization.English.txt', '.,English\nquest.name,Test\nquest.authors_short,Author\n');

    (QuestFormat.SCENARIOS_THAT_REQUIRE_CONVERSION_KIT as Set<string>).add('questcov');
    try {
      const qm = new QuestData.Quest(qDir);
      expect(qm.valid).toBe(true);
      expect(qm.packs).toContain('MoM1CK');
      expect(qm.packs).toContain('MoM1ET');
      expect(qm.packs).toContain('FAT');
      expect(qm.packs).toContain('CotWT');
      expect(qm.minHero).toBe(1);
      expect(qm.maxHero).toBe(5);
      expect(qm.name.key).toBe('quest.name');
      expect(qm.description.key).toBe('quest.description');
      expect(qm.synopsys.key).toBe('quest.synopsys');
      expect(qm.authors.key).toBe('quest.authors');
      expect(qm.authors_short.key).toBe('quest.authors_short');
      expect(qm.getMissingPacks(['MoM1CK'])).toContain('CustomPack');

      qm.languages_name!.set('English', 'Test');
      qm.languages_synopsys!.set('English', 'Syn');
      qm.languages_authors_short!.set('English', 'A'.repeat(90));
      expect(qm.toString()).toContain('synopsys.English=Syn');

      const onlineCtx = new QuestData.QuestLoaderContext();
      onlineCtx.gameType = 'MoM';
      onlineCtx.currentLang = 'English';
      onlineCtx.maxHeroes = 5;
      onlineCtx.defaultHeroes = 4;
      onlineCtx.isMoM = true;
      onlineCtx.questListMode = QuestListMode.ONLINE;
      const qmOnline = new QuestData.Quest(qDir, onlineCtx);
      qmOnline.languages_authors_short!.set('English', 'A'.repeat(90));
      expect(qmOnline.getShortAuthor().endsWith('(...)')).toBe(true);
      qmOnline.languages_authors_short!.clear();
      expect(qmOnline.getShortAuthor()).toBeTruthy();

      const qd = new QuestData('/Temp/QuestCov/quest.ini');
      expect(qd.components.has('QItemOld')).toBe(true);
    } finally {
      (QuestFormat.SCENARIOS_THAT_REQUIRE_CONVERSION_KIT as Set<string>).delete('questcov');
    }

    // Cover QuestData error branches (missing quest.ini section, unreadable file, duplicate component)
    const quits: string[] = [];
    const origQuit = Application.quit;
    Application.quit = (reason: string) => { quits.push(reason); };
    try {
      File.writeAllText('/Temp/QuestCov/noquest.ini', '[Other]\n');
      new QuestData('/Temp/QuestCov/noquest.ini');

      File.writeAllText('/Temp/QuestCov/dup.ini', '[Quest]\nformat=21\ntype=MoM\n[EventA]\n[EventA]\n');
      // IniRead merges duplicate sections, so duplicate check triggers across separate files
      File.writeAllText('/Temp/QuestCov/quest.ini', '[Quest]\nformat=21\ntype=MoM\n[QuestData]\ndup2.ini\n[EventA]\n');
      File.writeAllText('/Temp/QuestCov/dup2.ini', '[EventA]\n');
      expect(() => new QuestData('/Temp/QuestCov/quest.ini')).toThrow('ArgumentException');
      expect(quits).toContain('duplicate-component');
    } finally {
      Application.quit = origQuit;
    }
  });
});
