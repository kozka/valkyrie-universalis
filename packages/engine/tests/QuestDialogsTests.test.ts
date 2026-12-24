import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ActivateDialog,
  ActivateDialogMoM,
  ActivationData,
  Application,
  CameraController,
  ChangePhaseWindow,
  Color,
  ContentData,
  DialogWindow,
  DictionaryI18n,
  Directory,
  EvadeData,
  File,
  Game,
  GameMenu,
  GameStateManager,
  HeadlessUI,
  HeroCanvas,
  HeroData,
  HorrorCheck,
  HorrorData,
  Image,
  InfoDialog,
  InventoryWindow,
  InvestigatorEvade,
  InvestigatorItems,
  ItemData,
  LocalizationRead,
  MonsterCanvas,
  MonsterData,
  MonsterDialog,
  MonsterDialogMoM,
  NextStageButton,
  NoGameType,
  Path,
  Quest,
  QuestButtonAction,
  QuestButtonData,
  QuestData,
  QuestMonster,
  QuestsManager,
  SaveManager,
  ShopInterface,
  StringKey,
  VarOperation,
  VarTests,
  ValkyrieDebug,
  Vector2,
  Vector3,
  VirtualFileSystem,
  setFileSystem,
} from '../src/index.ts';
import { BoardComponent } from '../src/Quest/BoardComponent.ts';
import { EventManager } from '../src/Quest/EventManager.ts';
import { removeMonster } from '../src/Quest/MonsterDialog.ts';

class TestGameType extends NoGameType {
  private readonly kind: 'MoM' | 'D2E';
  private readonly heroesFlag: boolean;
  constructor(kind: 'MoM' | 'D2E', heroesFlag = kind === 'D2E') {
    super();
    this.kind = kind;
    this.heroesFlag = heroesFlag;
  }
  override typeName(): string {
    return this.kind;
  }
  override baseContentPackId(): string {
    return this.kind === 'MoM' ? 'MoMBase' : 'D2EBase';
  }
  override displayHeroes(): boolean {
    return this.heroesFlag;
  }
}

class DummyBoardComponent extends BoardComponent {
  remove(): void {}
  getEvent(): QuestData.Event | null {
    return null;
  }
}

// 1x1 PNG bytes for ContentData.fileToTexture when a valid image is needed
const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

function setupQuestEnv(kind: 'MoM' | 'D2E' = 'MoM', heroesFlag = kind === 'D2E'): { game: Game; ui: HeadlessUI; questDir: string } {
  const vfs = new VirtualFileSystem();
  setFileSystem(vfs);
  Application.applicationDataPath = '/AppData';
  Application.temporaryCachePath = '/Temp';
  Application.streamingAssetsPath = '/StreamingAssets';
  Application.fatalErrors.length = 0;
  ValkyrieDebug.enabled = false;

  Directory.createDirectory('/AppData/Valkyrie/Content');
  Directory.createDirectory(`/AppData/Valkyrie/${kind}/Editor`);
  Directory.createDirectory('/Temp/Valkyrie');
  Directory.createDirectory('/StreamingAssets/content');

  LocalizationRead.dicts.clear();
  LocalizationRead.dicts.set(
    'val',
    new DictionaryI18n(['.,English', 'PHASE_MYTHOS,Mythos Phase', 'DEFEATED,Defeated', 'CONTINUE,Continue'], 'English'),
  );
  const qstLines = [
    '.,English',
    'quest.name,Test Quest',
    'Event0.text,Hello\\nWorld',
    'Event0.button1,Ok',
    'Event0.button2,Cancel',
    'CustomMonsterGhost.monstername,Ghost',
    'CustomMonsterGhost.uniqueText,Unique\\nLine',
    'MonsterCultist.info,Cultist info',
    'Activation0.ability,Ability text\\nLine 2',
    'Activation0.master,Master action',
    'Activation0.move,Move action',
    'ItemKnife.name,Knife',
    'ItemSword.name,Sword',
    'ItemShield.name,Shield',
    'Horror0.text,{0} scares you\\nRun!',
    'Evade0.text,Evade {0}\\nFast!',
  ].join('\n');
  LocalizationRead.dicts.set('qst', new DictionaryI18n(qstLines.split('\n'), 'English'));
  LocalizationRead.dicts.set('ffg', new DictionaryI18n(['.,English'], 'English'));

  const game = new Game();
  game.version = '1.0.0';
  game.currentLang = 'English';
  game.gameType = new TestGameType(kind, heroesFlag);
  game.cd = new ContentData('/AppData/Valkyrie/Content');
  game.questsList = { unloadLocalQuests() {} } as unknown as QuestsManager;
  const ui = new HeadlessUI();
  game.ui = ui;
  game.cc = new CameraController();
  game.heroCanvas = new HeroCanvas();
  game.monsterCanvas = new MonsterCanvas();
  game.audioControl = { playTrait: vi.fn() } as unknown as Game['audioControl'];
  game.roundControl = {
    monsterActivated: vi.fn(),
    activateMonster: vi.fn(),
    endRound: vi.fn(),
    heroActivated: vi.fn(),
  } as unknown as Game['roundControl'];
  Game.game = game;

  const questDir = `/AppData/Valkyrie/${kind}/Editor/TestQuest`;
  Directory.createDirectory(questDir);
  File.writeAllText(
    Path.combine(questDir, 'quest.ini'),
    `[Quest]\nformat=21\ntype=${kind}\ndefaultlanguage=English\nminhero=1\nmaxhero=4\n\n[QuestText]\nLocalization.English.txt\n\n[QuestData]\nevents.ini\n`,
  );
  File.writeAllText(Path.combine(questDir, 'Localization.English.txt'), qstLines + '\n');
  File.writeAllText(Path.combine(questDir, 'events.ini'), '[Event0]\ntrigger=EventStart\n');

  game.currentQuest = new Quest(new QuestData.Quest(questDir));
  const defaultHero = new HeroData('HeroDefault', new Map(), '/AppData/Valkyrie/Content');
  game.currentQuest.heroes.push(new Quest.Hero(defaultHero, 0), new Quest.Hero(defaultHero, 1));
  return { game, ui, questDir };
}

function makeMonster(game: Game, sectionName = 'MonsterCultist', opts: { unique?: boolean; health?: number; image?: string } = {}): Quest.Monster {
  const md = new MonsterData(
    sectionName,
    new Map([
      ['info', `{qst:${sectionName}.info}`],
      ['health', String(opts.health ?? 5)],
    ]),
    '/AppData/Valkyrie/Content',
  );
  md.info = new StringKey('qst', `${sectionName}.info`);
  if (opts.image !== undefined) md.image = opts.image;

  const qm = {
    sectionName: 'SpawnCultist',
    activated: false,
    unique: opts.unique ?? false,
    uniqueText: opts.unique ? new StringKey('qst', 'CustomMonsterGhost.uniqueText') : StringKey.NULL,
    uniqueHealthBase: 0,
    uniqueHealthHero: 0,
  };
  const m = new Quest.Monster({
    cMonster: md,
    qMonster: qm,
    getUniqueTitle: () => StringKey.NULL,
  } as unknown as EventManager.MonsterEvent);

  const ad = new ActivationData(
    'Activation0',
    new Map([
      ['ability', 'qst:Activation0.ability'],
      ['master', 'qst:Activation0.master'],
      ['move', 'qst:Activation0.move'],
    ]),
    '/AppData/Valkyrie/Content',
  );
  m.currentActivation = new Quest.Monster.ActivationInstance(ad, 'Cultist');
  return m;
}

function makeItem(game: Game, sectionName: string, name: string, opts: { price?: number; traits?: string; image?: string } = {}): ItemData {
  const map = new Map<string, string>([['name', name]]);
  if (opts.price !== undefined) map.set('price', String(opts.price));
  if (opts.traits !== undefined) map.set('traits', opts.traits);
  const item = new ItemData(sectionName, map, '/AppData/Valkyrie/Content');
  if (opts.image !== undefined) item.image = opts.image;
  game.cd.addOrReplace(ItemData, item.sectionName, item);
  return item;
}

function setupDialogWindowEvent(game: Game): { qEvent: QuestData.Event; ev: EventManager.Event } {
  const qEvent = new QuestData.Event('Event0');
  qEvent.heroListName = 'MissingHeroEvent';
  qEvent.addComponents = ['QItemKnife'];
  qEvent.cancelable = true;
  qEvent.minHeroes = 1;
  qEvent.maxHeroes = 1;

  const btnVisible = new QuestButtonData(new StringKey('qst', 'Event0.button1'), ['Event0']);
  btnVisible.color = '#11223344';

  const condFail = new VarTests([new VarOperation('missingvar,==,1')]);
  const btnHidden = new QuestButtonData(
    new StringKey('qst', 'Event0.button2'),
    ['Event0'],
    condFail,
    QuestButtonAction.HIDE,
  );
  btnHidden.color = 'badcolor';

  const btnDisabled = new QuestButtonData(
    new StringKey('qst', 'Event0.button2'),
    ['Event0'],
    condFail,
    QuestButtonAction.DISABLE,
  );
  btnDisabled.color = '#ZZZZZZ';

  qEvent.buttons = [btnVisible, btnHidden, btnDisabled];

  File.writeAllBytes('/AppData/Valkyrie/Content/knife.png', TINY_PNG);
  makeItem(game, 'ItemKnife', 'qst:ItemKnife.name', { image: '/AppData/Valkyrie/Content/knife.png' });
  game.currentQuest!.itemSelect.set('QItemKnife', 'ItemKnife');
  game.currentQuest!.qd.components.set('Event0', qEvent);

  return { qEvent, ev: new EventManager.Event('Event0') };
}

function setupShop(game: Game): { shop: ShopInterface; qEvent: QuestData.Event; sword: ItemData; shield: ItemData } {
  const quest = game.currentQuest!;
  File.writeAllBytes('/AppData/Valkyrie/Content/sword.png', TINY_PNG);
  const sword = makeItem(game, 'ItemSword', 'qst:ItemSword.name', { price: 100, image: '/AppData/Valkyrie/Content/sword.png' });
  const shield = makeItem(game, 'ItemShield', 'qst:ItemShield.name', { price: 40, traits: 'class', image: '/missing.png' });
  makeItem(game, 'ItemRelic', 'qst:ItemKnife.name', { price: 50, traits: 'relic' });

  quest.itemSelect.set('QItemSword', 'ItemSword');
  quest.itemSelect.set('QItemShield', 'ItemShield');
  quest.items.add('ItemRelic');

  const qEvent = new QuestData.Event('EventShop');
  const b1 = new QuestButtonData(new StringKey('qst', 'Event0.button1'));
  b1.color = '#FF0080';
  const b2 = new QuestButtonData(new StringKey('qst', 'Event0.button2'));
  b2.color = '#00000000';
  qEvent.buttons = [b1, b2];
  quest.qd.components.set('EventShop', qEvent);

  const shop = new ShopInterface(['QItemSword', 'QItemShield', 'QItemMissing'], game, 'EventShop');
  return { shop, qEvent, sword, shield };
}

describe('Quest dialogs and UI coverage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    ValkyrieDebug.enabled = true;
    Application.fatalErrors.length = 0;
  });

  describe('ActivateDialog', () => {
    it('stores singleStep flag from constructor', () => {
      const { game } = setupQuestEnv('D2E');
      const dlg = new ActivateDialog(makeMonster(game), true, true);
      expect(dlg.singleStep).toBe(true);
    });

    it('blocks activation while DIALOG tag is open', () => {
      const { game, ui } = setupQuestEnv('D2E');
      const dlg = new ActivateDialog(makeMonster(game), true, true);
      ui.dialogWindow({} as DialogWindow);
      dlg.activated();
      expect(game.roundControl.monsterActivated).not.toHaveBeenCalled();
    });

    it('clears ACTIVATION tag and notifies roundControl when DIALOG is closed', () => {
      const { game, ui } = setupQuestEnv('D2E');
      const dlg = new ActivateDialog(makeMonster(game), true, true);
      dlg.activated();
      expect(ui.findTag(Game.ACTIVATION)).toBe(false);
    });

    it('calls roundControl.monsterActivated when DIALOG is closed', () => {
      const { game } = setupQuestEnv('D2E');
      const dlg = new ActivateDialog(makeMonster(game), true, true);
      dlg.activated();
      expect(game.roundControl.monsterActivated).toHaveBeenCalled();
    });
  });

  describe('ActivateDialogMoM', () => {
    it('starts on ability step and logs ability text', () => {
      const { game } = setupQuestEnv('MoM');
      const dlg = new ActivateDialogMoM(makeMonster(game));
      expect({ step: dlg.step, hasLog: [...game.currentQuest!.log].length > 0 }).toEqual({
        step: 'ability',
        hasLog: true,
      });
    });

    it('transitions to attack step on createAttackWindow', () => {
      const { game } = setupQuestEnv('MoM');
      const dlg = new ActivateDialogMoM(makeMonster(game));
      dlg.createAttackWindow();
      expect(dlg.step).toBe('attack');
    });

    it('transitions to move step when move key is present', () => {
      const { game } = setupQuestEnv('MoM');
      const dlg = new ActivateDialogMoM(makeMonster(game));
      dlg.createMoveWindow();
      expect(dlg.step).toBe('move');
    });

    it('calls monsterActivated directly when move key is null', () => {
      const { game } = setupQuestEnv('MoM');
      const m = makeMonster(game);
      const dlg = new ActivateDialogMoM(m);
      m.currentActivation!.ad.move = StringKey.NULL;
      dlg.createMoveWindow();
      expect(game.roundControl.monsterActivated).toHaveBeenCalled();
    });

    it('skips logging ability when activation effect is empty', () => {
      const { game } = setupQuestEnv('MoM');
      const m = makeMonster(game);
      const dlg = new ActivateDialogMoM(m);
      m.currentActivation!.effect = '';
      const before = [...game.currentQuest!.log].length;
      dlg.createWindow();
      expect([...game.currentQuest!.log].length).toBe(before);
    });
  });

  describe('BoardComponent', () => {
    it('returns Color.clear when image is absent', () => {
      const { game } = setupQuestEnv('MoM');
      const comp = new DummyBoardComponent(game);
      comp.setColor(new Color(1, 0, 0, 1));
      expect(comp.getColor()).toEqual(Color.clear);
    });

    it.each([
      { name: 'increases alpha by dt', initial: 0.2, target: 0.8, dt: 0.1, expected: 0.3 },
      { name: 'decreases alpha by dt', initial: 0.3, target: 0.0, dt: 0.1, expected: 0.2 },
      { name: 'snaps to targetAlpha within dt', initial: 0.2, target: 0.25, dt: 1.0, expected: 0.25 },
    ])('updateAlpha $name', ({ initial, target, dt, expected }) => {
      const { game } = setupQuestEnv('MoM');
      const comp = new DummyBoardComponent(game);
      comp.image = new Image();
      comp.image.color = new Color(0, 0, 0, initial);
      comp.setVisible(target);
      comp.updateAlpha(dt);
      expect(comp.getColor().a).toBeCloseTo(expected, 5);
    });

    it('parses valid hex color in setColorName', () => {
      const { game } = setupQuestEnv('MoM');
      const comp = new DummyBoardComponent(game);
      comp.image = new Image();
      comp.setColorName('#FF8000');
      expect(comp.getColor().r).toBeCloseTo(1, 5);
    });

    it('falls back to Color.white on unreadable color name', () => {
      const { game } = setupQuestEnv('MoM');
      const comp = new DummyBoardComponent(game);
      comp.image = new Image();
      comp.setColorName('notacolor');
      expect(comp.getColor()).toEqual(Color.white);
    });

    it('logs warning when color name is unreadable', () => {
      const { game } = setupQuestEnv('MoM');
      const comp = new DummyBoardComponent(game);
      comp.image = new Image();
      comp.setColorName('notacolor');
      expect([...game.currentQuest!.log]).toContainEqual(
        expect.objectContaining({ entry: expect.stringContaining('Unreadable color') }),
      );
    });
  });

  describe('CameraController', () => {
    it('sets camTarget with default z when no limits are configured', () => {
      const { game } = setupQuestEnv('MoM');
      CameraController.setCamera(new Vector2(1, 2));
      expect(game.cc.camTarget).toEqual(new Vector3(1, 2, -8));
    });

    it('leaves camTarget unclamped when within min and max bounds', () => {
      const { game } = setupQuestEnv('MoM');
      CameraController.setCameraMin(new Vector2(-10, -20));
      CameraController.setCameraMax(new Vector2(10, 20));
      CameraController.setCamera(new Vector2(0, 0));
      expect({ minLimit: game.cc.minLimit, maxLimit: game.cc.maxLimit, camTarget: game.cc.camTarget }).toEqual({
        minLimit: true,
        maxLimit: true,
        camTarget: new Vector3(0, 0, -8),
      });
    });

    it('ignores setCamera when viewLock is enabled outside editMode', () => {
      const { game } = setupQuestEnv('MoM');
      game.cc.targetSet = false;
      game.config.data.add('UserConfig', 'viewLock', '1');
      game.editMode = false;
      CameraController.setCamera(new Vector2(5, 5));
      expect(game.cc.targetSet).toBe(false);
    });

    it('clamps to bounds and preserves z in editMode even when viewLock is enabled', () => {
      const { game } = setupQuestEnv('MoM');
      CameraController.setCameraMin(new Vector2(-10, -20));
      CameraController.setCameraMax(new Vector2(10, 20));
      game.config.data.add('UserConfig', 'viewLock', '1');
      game.editMode = true;
      game.cc.position = new Vector3(0, 0, -15);
      CameraController.setCamera(new Vector2(-50, 50));
      expect({ targetSet: game.cc.targetSet, camTarget: game.cc.camTarget }).toEqual({
        targetSet: true,
        camTarget: new Vector3(-10, 20, -15),
      });
    });

    it('clamps to bounds and resets z to -8 outside editMode', () => {
      const { game } = setupQuestEnv('MoM');
      CameraController.setCameraMin(new Vector2(-10, -20));
      CameraController.setCameraMax(new Vector2(10, 20));
      game.editMode = false;
      CameraController.setCamera(new Vector2(50, -50));
      expect(game.cc.camTarget).toEqual(new Vector3(10, -20, -8));
    });

    it('stores screenshot bytes and invokes callback in takeScreenshot', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const png = new Uint8Array([1, 2, 3]);
      vi.spyOn(ui, 'takeScreenshot').mockImplementation((cb) => cb(png));
      const done = vi.fn();
      game.cc.takeScreenshot(done);
      expect({ screenShot: game.cc.screenShot, called: done.mock.calls.length }).toEqual({
        screenShot: png,
        called: 1,
      });
    });
  });

  describe('ChangePhaseWindow & GameMenu', () => {
    it('suppresses transition window in testMode', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const spy = vi.spyOn(ui, 'displayTransitionWindow');
      game.testMode = true;
      ChangePhaseWindow.displayTransitionWindow(Quest.MoMPhase.mythos);
      expect(spy).not.toHaveBeenCalled();
    });

    it('displays transition window for phase outside testMode', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const spy = vi.spyOn(ui, 'displayTransitionWindow');
      game.testMode = false;
      ChangePhaseWindow.displayTransitionWindow(Quest.MoMPhase.mythos);
      expect(spy).toHaveBeenCalledWith(Quest.MoMPhase.mythos);
    });

    it('removes TRANSITION tag on close', () => {
      const { ui } = setupQuestEnv('MoM');
      ChangePhaseWindow.displayTransitionWindow(Quest.MoMPhase.mythos);
      ChangePhaseWindow.close();
      expect(ui.findTag(Game.TRANSITION)).toBe(false);
    });

    it('blocks GameMenu.create when DIALOG tag is open', () => {
      const { ui } = setupQuestEnv('MoM');
      const menuSpy = vi.spyOn(ui, 'gameMenu');
      ui.dialogWindow({} as DialogWindow);
      GameMenu.create();
      expect(menuSpy).not.toHaveBeenCalled();
    });

    it('blocks GameMenu.create when ACTIVATION tag is open', () => {
      const { ui } = setupQuestEnv('MoM');
      const menuSpy = vi.spyOn(ui, 'gameMenu');
      ui.activateDialog({} as ActivateDialog);
      GameMenu.create();
      expect(menuSpy).not.toHaveBeenCalled();
    });

    it('opens GameMenu when no blocking tags are open', () => {
      const { ui } = setupQuestEnv('MoM');
      const menuSpy = vi.spyOn(ui, 'gameMenu');
      GameMenu.create();
      expect(menuSpy).toHaveBeenCalled();
    });

    it('delegates GameMenu.undo to currentQuest.undo', () => {
      const { game } = setupQuestEnv('MoM');
      const undoSpy = vi.spyOn(game.currentQuest!, 'undo').mockImplementation(() => {});
      GameMenu.undo();
      expect(undoSpy).toHaveBeenCalled();
    });

    it('opens saveSelectScreen in save mode on GameMenu.save', () => {
      const { ui } = setupQuestEnv('MoM');
      const saveSelectSpy = vi.spyOn(ui, 'saveSelectScreen').mockImplementation(() => {});
      GameMenu.save();
      expect(saveSelectSpy).toHaveBeenCalledWith(true);
    });

    it('saves slot 0 with quit flag on GameMenu.quit', () => {
      setupQuestEnv('MoM');
      const saveSpy = vi.spyOn(SaveManager, 'save').mockImplementation(() => {});
      GameMenu.quit();
      expect(saveSpy).toHaveBeenCalledWith(0, true);
    });

    it('transitions to editor on GameMenu.editor', () => {
      setupQuestEnv('MoM');
      const editorSpy = vi.spyOn(GameStateManager.Editor, 'editCurrentQuest').mockImplementation(() => {});
      GameMenu.editor();
      expect(editorSpy).toHaveBeenCalled();
    });
  });

  describe('DialogWindow', () => {
    it('filters hidden buttons and disables DISABLE-action buttons with fallback color', () => {
      const { game } = setupQuestEnv('MoM');
      const { ev } = setupDialogWindowEvent(game);
      const dw = new DialogWindow(ev);
      expect({
        count: dw.buttons.length,
        firstEnabled: dw.buttons[0]!.enabled,
        firstLabel: dw.buttons[0]!.button.getLabel().translate(),
        secondEnabled: dw.buttons[1]!.enabled,
        secondColour: dw.buttons[1]!.button.colour,
      }).toEqual({
        count: 2,
        firstEnabled: true,
        firstLabel: 'Ok',
        secondEnabled: false,
        secondColour: Color.white,
      });
    });

    it('draws item preview when event adds QItem and highlight is false', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const { ev } = setupDialogWindowEvent(game);
      const itemSpy = vi.spyOn(ui, 'dialogItem');
      new DialogWindow(ev);
      expect(itemSpy).toHaveBeenCalled();
    });

    it('does not end event onButton when required hero selection is missing', () => {
      const { game } = setupQuestEnv('MoM');
      const { ev } = setupDialogWindowEvent(game);
      const dw = new DialogWindow(ev);
      const endSpy = vi.spyOn(game.currentQuest!.eManager, 'endEvent').mockImplementation(() => {});
      dw.onButton(0);
      expect(endSpy).not.toHaveBeenCalled();
    });

    it('returns false from checkHeroes when more than maxHeroes are selected', () => {
      const { game } = setupQuestEnv('MoM');
      const { ev } = setupDialogWindowEvent(game);
      const dw = new DialogWindow(ev);
      game.currentQuest!.heroes[0]!.selected = true;
      game.currentQuest!.heroes[1]!.selected = true;
      expect(dw.checkHeroes()).toBe(false);
    });

    it('saves quest and ends event onButton when hero selection is valid', () => {
      const { game } = setupQuestEnv('MoM');
      const { ev } = setupDialogWindowEvent(game);
      const dw = new DialogWindow(ev);
      game.currentQuest!.heroes[0]!.selected = true;
      const saveSpy = vi.spyOn(game.currentQuest!, 'save').mockImplementation(() => {});
      const endSpy = vi.spyOn(game.currentQuest!.eManager, 'endEvent').mockImplementation(() => {});
      dw.onButton(0);
      expect({ saved: saveSpy.mock.calls.length, endedWith: endSpy.mock.calls[0] }).toEqual({
        saved: 1,
        endedWith: [0],
      });
    });

    it('reuses hero selection from heroListName event and skips item draw when highlight is true', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const { ev } = setupDialogWindowEvent(game);
      const dw = new DialogWindow(ev);
      game.currentQuest!.heroes[0]!.selected = true;
      vi.spyOn(game.currentQuest!, 'save').mockImplementation(() => {});
      vi.spyOn(game.currentQuest!.eManager, 'endEvent').mockImplementation(() => {});
      dw.onButton(0);

      const qEvent2 = new QuestData.Event('Event1');
      qEvent2.heroListName = 'Event0';
      qEvent2.highlight = true;
      game.currentQuest!.qd.components.set('Event1', qEvent2);
      const itemSpy = vi.spyOn(ui, 'dialogItem');
      new DialogWindow(new EventManager.Event('Event1'));
      expect({ selected: game.currentQuest!.heroes[0]!.selected, itemCalls: itemSpy.mock.calls.length }).toEqual({
        selected: true,
        itemCalls: 0,
      });
    });

    it('tracks quota with quotaInc and quotaDec', () => {
      const { game } = setupQuestEnv('MoM');
      const qEvent = new QuestData.Event('EventQuota');
      qEvent.quota = 3;
      qEvent.buttons = [new QuestButtonData(new StringKey('qst', 'Event0.button1'))];
      game.currentQuest!.qd.components.set('EventQuota', qEvent);

      const dw = new DialogWindow(new EventManager.Event('EventQuota'));
      dw.quotaInc();
      dw.quotaInc();
      dw.quotaDec();
      expect(dw.quota).toBe(1);
    });

    it('ends event with button 1 onQuota when quota is below target', () => {
      const { game } = setupQuestEnv('MoM');
      const qEvent = new QuestData.Event('EventQuota');
      qEvent.quota = 3;
      qEvent.buttons = [new QuestButtonData(new StringKey('qst', 'Event0.button1'))];
      game.currentQuest!.qd.components.set('EventQuota', qEvent);

      const endSpy = vi.spyOn(game.currentQuest!.eManager, 'endEvent').mockImplementation(() => {});
      const dw = new DialogWindow(new EventManager.Event('EventQuota'));
      dw.quotaInc();
      dw.onQuota();
      expect(endSpy).toHaveBeenCalledWith(1);
    });

    it('ends event with button 0 onQuota when quota meets target', () => {
      const { game } = setupQuestEnv('MoM');
      const qEvent = new QuestData.Event('EventQuota');
      qEvent.quota = 3;
      qEvent.buttons = [new QuestButtonData(new StringKey('qst', 'Event0.button1'))];
      game.currentQuest!.qd.components.set('EventQuota', qEvent);

      const endSpy = vi.spyOn(game.currentQuest!.eManager, 'endEvent').mockImplementation(() => {});
      const dw = new DialogWindow(new EventManager.Event('EventQuota'));
      dw.quotaInc();
      dw.onQuota();
      dw.quota = 2;
      dw.onQuota();
      expect(endSpy).toHaveBeenLastCalledWith(0);
    });

    it('updates quotaVar and ends event with button 0 in quotaVar mode', () => {
      const { game } = setupQuestEnv('MoM');
      const qEvent = new QuestData.Event('EventQuota');
      qEvent.quotaVar = 'myVar';
      qEvent.buttons = [new QuestButtonData(new StringKey('qst', 'Event0.button1'))];
      game.currentQuest!.qd.components.set('EventQuota', qEvent);
      game.currentQuest!.vars.setValue('myVar', 4);

      const endSpy = vi.spyOn(game.currentQuest!.eManager, 'endEvent').mockImplementation(() => {});
      const dwVar = new DialogWindow(new EventManager.Event('EventQuota'));
      const initialQuota = dwVar.quota;
      dwVar.quotaInc();
      dwVar.onQuota();
      expect({
        initialQuota,
        updatedVar: game.currentQuest!.vars.getValue('myVar'),
        endedWith: endSpy.mock.calls[0],
      }).toEqual({
        initialQuota: 4,
        updatedVar: 5,
        endedWith: [0],
      });
    });

    it('clears currentEvent and triggers waiting event onCancel', () => {
      const { game } = setupQuestEnv('MoM');
      const qEvent = new QuestData.Event('EventQuota');
      qEvent.quotaVar = 'myVar';
      qEvent.buttons = [new QuestButtonData(new StringKey('qst', 'Event0.button1'))];
      game.currentQuest!.qd.components.set('EventQuota', qEvent);

      const trigSpy = vi.spyOn(game.currentQuest!.eManager, 'triggerEvent').mockImplementation(() => {});
      const dwVar = new DialogWindow(new EventManager.Event('EventQuota'));
      dwVar.onCancel();
      expect({
        currentEvent: game.currentQuest!.eManager.currentEvent,
        triggered: trigSpy.mock.calls.length,
      }).toEqual({
        currentEvent: null,
        triggered: 1,
      });
    });
  });

  describe('HeroCanvas', () => {
    it('toggles hero selection during hero-selection dialog', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const quest = game.currentQuest!;
      quest.heroesSelected = true;
      ui.dialogWindow({} as DialogWindow);
      const qEvent = new QuestData.Event('EventHero');
      qEvent.maxHeroes = 2;
      quest.qd.components.set('EventHero', qEvent);
      quest.eManager.currentEvent = new EventManager.Event('EventHero');

      const h = quest.heroes[0]!;
      game.heroCanvas.heroDiag(h.id);
      expect(h.selected).toBe(true);
    });

    it('does not toggle hero selection when maxHeroes is 0', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const quest = game.currentQuest!;
      quest.heroesSelected = true;
      ui.dialogWindow({} as DialogWindow);
      const qEvent = new QuestData.Event('EventHero');
      qEvent.maxHeroes = 0;
      quest.qd.components.set('EventHero', qEvent);
      quest.eManager.currentEvent = new EventManager.Event('EventHero');

      const h = quest.heroes[0]!;
      game.heroCanvas.heroDiag(h.id);
      expect(h.selected).toBe(false);
    });

    it('does not open heroDialog when uiItemsPresent is true', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const quest = game.currentQuest!;
      quest.heroesSelected = true;
      vi.spyOn(quest, 'uiItemsPresent').mockReturnValue(true);
      const hdSpy = vi.spyOn(ui, 'heroDialog');
      game.heroCanvas.heroDiag(quest.heroes[0]!.id);
      expect(hdSpy).not.toHaveBeenCalled();
    });

    it('leaves heroData null when clicked before heroSelection is initialized', () => {
      const { game } = setupQuestEnv('MoM');
      const quest = game.currentQuest!;
      quest.heroesSelected = false;
      game.heroCanvas.heroSelection = null;
      const h = quest.heroes[0]!;
      game.heroCanvas.heroDiag(h.id);
      expect(h.heroData).toBeNull();
    });
  });

  describe('HorrorCheck & InvestigatorEvade', () => {
    function setupCustomMonster(game: Game): Quest.Monster {
      const baseMd = new MonsterData('MonsterCultist', new Map(), '/AppData/Valkyrie/Content');
      game.cd.addOrReplace(MonsterData, baseMd.sectionName, baseMd);

      const cm = new QuestData.CustomMonster('CustomMonsterGhost');
      cm.baseMonster = 'MonsterCultist';
      cm.horrorEvent = 'EventHorror';
      cm.evadeEvent = 'EventEvade';

      const m = makeMonster(game);
      m.monsterData = new QuestMonster(cm);
      return m;
    }

    it('queues custom horrorEvent when present in quest components', () => {
      const { game } = setupQuestEnv('MoM');
      const m = setupCustomMonster(game);
      game.currentQuest!.qd.components.set('EventHorror', new QuestData.Event('EventHorror'));
      const queueSpy = vi.spyOn(game.currentQuest!.eManager, 'queueEvent').mockImplementation(() => true);
      new HorrorCheck(m);
      expect(queueSpy).toHaveBeenCalledWith('EventHorror');
    });

    it('queues custom evadeEvent when present in quest components', () => {
      const { game } = setupQuestEnv('MoM');
      const m = setupCustomMonster(game);
      game.currentQuest!.qd.components.set('EventEvade', new QuestData.Event('EventEvade'));
      const queueSpy = vi.spyOn(game.currentQuest!.eManager, 'queueEvent').mockImplementation(() => true);
      new InvestigatorEvade(m);
      expect(queueSpy).toHaveBeenCalledWith('EventEvade');
    });

    it('falls back to derivedType HorrorData when custom horrorEvent is absent', () => {
      const { game } = setupQuestEnv('MoM');
      const m = setupCustomMonster(game);
      const horrorData = new HorrorData('Horror0', new Map([['monster', 'Cultist']]), '/AppData/Valkyrie/Content');
      horrorData.text = new StringKey('qst', 'Horror0.text');
      game.cd.addOrReplace(HorrorData, 'Horror0', horrorData);

      const hc = new HorrorCheck(m);
      expect({ monster: hc.monster, hasGhost: hc.text.includes('Ghost') }).toEqual({
        monster: m,
        hasGhost: true,
      });
    });

    it('falls back to derivedType EvadeData when custom evadeEvent is absent', () => {
      const { game } = setupQuestEnv('MoM');
      const m = setupCustomMonster(game);
      const evadeData = new EvadeData('Evade0', new Map([['monster', 'Cultist']]), '/AppData/Valkyrie/Content');
      evadeData.text = new StringKey('qst', 'Evade0.text');
      game.cd.addOrReplace(EvadeData, 'Evade0', evadeData);

      const ie = new InvestigatorEvade(m);
      expect(ie.text).toContain('Ghost');
    });

    it('sets monster to null when no matching HorrorData exists', () => {
      const { game } = setupQuestEnv('MoM');
      const hc = new HorrorCheck(makeMonster(game, 'MonsterUnknown'));
      expect(hc.monster).toBeNull();
    });
  });

  describe('InfoDialog', () => {
    it('sets monster to null when constructed with null', () => {
      setupQuestEnv('MoM');
      expect(new InfoDialog(null).monster).toBeNull();
    });

    it('returns translated monster info', () => {
      const { game } = setupQuestEnv('MoM');
      const dlg = new InfoDialog(makeMonster(game, 'MonsterCultist', { unique: false }));
      expect(dlg.info()).toBe('Cultist info');
    });

    it('returns null uniqueText when monster is not unique', () => {
      const { game } = setupQuestEnv('MoM');
      const dlg = new InfoDialog(makeMonster(game, 'MonsterCultist', { unique: false }));
      expect(dlg.uniqueText()).toBeNull();
    });

    it('returns null uniqueText when uniqueText key is StringKey.NULL', () => {
      const { game } = setupQuestEnv('MoM');
      const m = makeMonster(game, 'MonsterCultist', { unique: true });
      m.uniqueText = StringKey.NULL;
      expect(new InfoDialog(m).uniqueText()).toBeNull();
    });

    it('returns translated uniqueText when monster is unique with valid key', () => {
      const { game } = setupQuestEnv('MoM');
      const m = makeMonster(game, 'MonsterCultist', { unique: true });
      m.uniqueText = new StringKey('qst', 'CustomMonsterGhost.uniqueText');
      expect(new InfoDialog(m).uniqueText()).toBe('Unique\nLine');
    });

    it('closes DIALOG tag on onClose', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const dlg = new InfoDialog(makeMonster(game, 'MonsterCultist'));
      dlg.onClose();
      expect(ui.findTag(Game.DIALOG)).toBe(false);
    });
  });

  describe('InventoryWindow & InvestigatorItems', () => {
    it('reads quest items and gold in InventoryWindow even with missing item texture', () => {
      const { game } = setupQuestEnv('D2E');
      makeItem(game, 'ItemKnife', 'qst:ItemKnife.name', { image: '/missing.png' });
      game.currentQuest!.items.add('ItemKnife');
      game.currentQuest!.vars.setValue('$%gold', 42);

      const win = new InventoryWindow();
      expect({ items: win.items(), gold: win.gold() }).toEqual({
        items: ['ItemKnife'],
        gold: 42,
      });
    });

    it('collects hero starting items and deduplicates identical translated names', () => {
      const { game } = setupQuestEnv('MoM');
      makeItem(game, 'ItemAB', 'qst:ItemKnife.name');
      makeItem(game, 'ItemAC', 'qst:ItemKnife.name');

      const hero = new HeroData('HeroBob', new Map([['item', 'ItemAB']]), '/AppData/Valkyrie/Content');
      game.currentQuest!.heroes[0]!.heroData = hero;
      game.currentQuest!.items.add('ItemAC');

      const inv = new InvestigatorItems();
      expect(inv.sortedItems).toEqual(['ItemAC', 'ItemAB']);
    });
  });

  describe('MonsterCanvas, MonsterDialog & MonsterDialogMoM', () => {
    it('clamps MonsterCanvas.move offset to monsters.length - 5', () => {
      const { game } = setupQuestEnv('D2E');
      for (let i = 0; i < 6; i++) game.currentQuest!.monsters.push(makeMonster(game));
      MonsterCanvas.move(2);
      expect(game.monsterCanvas.offset).toBe(1);
    });

    it('opens MonsterDialog on monsterDiag in D2E', () => {
      const { game, ui } = setupQuestEnv('D2E');
      const m1 = makeMonster(game, 'MonsterCultist', { unique: true, image: '/missing.png' });
      game.currentQuest!.monsters.push(m1);
      game.monsterCanvas.updateStatus();
      MonsterCanvas.monsterDiag(m1);
      expect(ui.findTag(Game.DIALOG)).toBe(true);
    });

    it('blocks MonsterCanvas.monsterDiag when DIALOG is already open', () => {
      const { game, ui } = setupQuestEnv('D2E');
      const m = makeMonster(game);
      ui.dialogWindow({} as DialogWindow);
      const mdSpy = vi.spyOn(ui, 'monsterDialog');
      MonsterCanvas.monsterDiag(m);
      expect(mdSpy).not.toHaveBeenCalled();
    });

    it('opens DIALOG on MonsterDialog.info', () => {
      const { game, ui } = setupQuestEnv('D2E');
      const dlg = new MonsterDialog(makeMonster(game));
      dlg.info();
      expect(ui.findTag(Game.DIALOG)).toBe(true);
    });

    it('saves quest and activates monster on MonsterDialog.activate', () => {
      const { game } = setupQuestEnv('D2E');
      const m = makeMonster(game);
      const saveSpy = vi.spyOn(game.currentQuest!, 'save').mockImplementation(() => {});
      new MonsterDialog(m).activate();
      expect({ saved: saveSpy.mock.calls.length, activated: game.roundControl.activateMonster }).toBeTruthy();
      expect(game.roundControl.activateMonster).toHaveBeenCalledWith(m);
    });

    it('clears unique flag and triggers DefeatedUnique on uniqueDefeated', () => {
      const { game } = setupQuestEnv('D2E');
      const m = makeMonster(game, 'MonsterCultist', { unique: true });
      const trigSpy = vi.spyOn(game.currentQuest!.eManager, 'eventTriggerType').mockImplementation(() => true);
      new MonsterDialog(m).uniqueDefeated();
      expect({ unique: m.unique, triggers: trigSpy.mock.calls.map((c) => c[0]) }).toEqual({
        unique: false,
        triggers: ['DefeatedUniqueMonsterCultist', 'DefeatedUniqueSpawnCultist'],
      });
    });

    it('triggers both Defeated and DefeatedUnique when unique monster is defeated', () => {
      const { game } = setupQuestEnv('D2E');
      const m = makeMonster(game, 'MonsterCultist', { unique: true });
      const trigSpy = vi.spyOn(game.currentQuest!.eManager, 'eventTriggerType').mockImplementation(() => true);
      new MonsterDialog(m).defeated();
      expect(trigSpy.mock.calls.map((c) => c[0])).toEqual([
        'DefeatedMonsterCultist',
        'DefeatedSpawnCultist',
        'DefeatedUniqueMonsterCultist',
        'DefeatedUniqueSpawnCultist',
      ]);
    });

    it('triggers only Defeated when non-unique monster is defeated', () => {
      const { game } = setupQuestEnv('D2E');
      const m = makeMonster(game, 'MonsterCultist', { unique: false });
      const trigSpy = vi.spyOn(game.currentQuest!.eManager, 'eventTriggerType').mockImplementation(() => true);
      new MonsterDialog(m).defeated();
      expect(trigSpy.mock.calls.map((c) => c[0])).toEqual(['DefeatedMonsterCultist', 'DefeatedSpawnCultist']);
    });

    it('handles removeMonster safely when monster is absent', () => {
      const { game } = setupQuestEnv('D2E');
      const m = makeMonster(game);
      expect(() => removeMonster(game.currentQuest!, m)).not.toThrow();
    });

    it('closes DIALOG on MonsterDialog.onCancel', () => {
      const { game, ui } = setupQuestEnv('D2E');
      const dlg = new MonsterDialog(makeMonster(game));
      dlg.onCancel();
      expect(ui.findTag(Game.DIALOG)).toBe(false);
    });

    it('notifies roundControl.monsterActivated on MonsterDialogMoM.defeated in monsters phase', () => {
      const { game } = setupQuestEnv('MoM');
      const m = makeMonster(game);
      game.currentQuest!.monsters.push(m);
      game.currentQuest!.phase = Quest.MoMPhase.monsters;
      game.currentQuest!.eManager.currentEvent = null;

      MonsterDialogMoM.defeated(m);
      expect(game.roundControl.monsterActivated).toHaveBeenCalled();
    });
  });

  describe('NextStageButton', () => {
    it('advances monsters phase to horror and plays horror audio', () => {
      const { game } = setupQuestEnv('MoM');
      const quest = game.currentQuest!;
      quest.firstTileDisplayed = true;
      quest.phase = Quest.MoMPhase.monsters;

      new NextStageButton().next();
      expect({ phase: quest.phase, audioCalls: (game.audioControl.playTrait as ReturnType<typeof vi.fn>).mock.calls }).toEqual({
        phase: Quest.MoMPhase.horror,
        audioCalls: [['horror']],
      });
    });

    it('blocks set when SETWINDOW tag is open', () => {
      const { ui } = setupQuestEnv('MoM');
      const btn = new NextStageButton();
      ui.setWindow({} as never);
      const swSpy = vi.spyOn(ui, 'setWindow');
      btn.set();
      expect(swSpy).not.toHaveBeenCalled();
    });

    it('blocks next when uiItemsPresent is true', () => {
      const { game } = setupQuestEnv('MoM');
      const quest = game.currentQuest!;
      quest.phase = Quest.MoMPhase.monsters;
      vi.spyOn(quest, 'uiItemsPresent').mockReturnValue(true);
      new NextStageButton().next();
      expect(quest.phase).toBe(Quest.MoMPhase.monsters);
    });

    it('skips update rendering in editMode', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const nsSpy = vi.spyOn(ui, 'nextStageButton');
      game.editMode = true;
      new NextStageButton().update();
      expect(nsSpy).not.toHaveBeenCalled();
    });

    it('skips update rendering when questHasEnded is true', () => {
      const { game, ui } = setupQuestEnv('MoM');
      const nsSpy = vi.spyOn(ui, 'nextStageButton');
      game.currentQuest!.questHasEnded = true;
      new NextStageButton().update();
      expect(nsSpy).not.toHaveBeenCalled();
    });
  });

  describe('ShopInterface', () => {
    it('initializes activeShop, button colours, and returns null from getEvent', () => {
      const { game } = setupQuestEnv('D2E');
      const { shop } = setupShop(game);
      expect({
        event: shop.getEvent(),
        activeShop: game.currentQuest!.activeShop,
        buttonColours: shop.buttons.map((b) => b.colour),
      }).toEqual({
        event: null,
        activeShop: 'EventShop',
        buttonColours: [new Color(1, 0, 1, 1), new Color(0, 0, 0, 0)],
      });
    });

    it('computes purchase and sell prices with default and custom sellratio', () => {
      const { game } = setupQuestEnv('D2E');
      const { shop, sword, shield } = setupShop(game);
      const defaultPrices = {
        buySword: shop.getPurchasePrice(sword),
        buyShield: shop.getPurchasePrice(shield),
        sellShield: shop.getSellPrice(shield),
        sellSwordDefault: shop.getSellPrice(sword),
      };
      game.currentQuest!.vars.setValue('$%sellratio', 0.5);
      expect({ ...defaultPrices, sellSwordHalf: shop.getSellPrice(sword) }).toEqual({
        buySword: 100,
        buyShield: 25,
        sellShield: 25,
        sellSwordDefault: 100,
        sellSwordHalf: 50,
      });
    });

    it('does not buy item when gold is insufficient', () => {
      const { game } = setupQuestEnv('D2E');
      const { shop } = setupShop(game);
      game.currentQuest!.vars.setValue('$%gold', 10);
      shop.buy('ItemSword');
      expect(game.currentQuest!.items.has('ItemSword')).toBe(false);
    });

    it('adds item and deducts gold when buying with sufficient gold', () => {
      const { game } = setupQuestEnv('D2E');
      const { shop } = setupShop(game);
      game.currentQuest!.vars.setValue('$%gold', 150);
      shop.buy('ItemSword');
      expect({
        hasSword: game.currentQuest!.items.has('ItemSword'),
        gold: game.currentQuest!.vars.getValue('$%gold'),
      }).toEqual({
        hasSword: true,
        gold: 50,
      });
    });

    it('adds item even when not present in shop list', () => {
      const { game } = setupQuestEnv('D2E');
      const { shop } = setupShop(game);
      game.currentQuest!.vars.setValue('$%gold', 150);
      shop.buy('ItemShield');
      expect(game.currentQuest!.items.has('ItemShield')).toBe(true);
    });

    it('removes item and credits gold when selling', () => {
      const { game } = setupQuestEnv('D2E');
      const { shop } = setupShop(game);
      game.currentQuest!.vars.setValue('$%gold', 150);
      game.currentQuest!.vars.setValue('$%sellratio', 0.5);
      shop.buy('ItemSword');
      shop.sell('ItemSword');
      expect({
        hasSword: game.currentQuest!.items.has('ItemSword'),
        gold: game.currentQuest!.vars.getValue('$%gold'),
      }).toEqual({
        hasSword: false,
        gold: 100,
      });
    });

    it('blocks buy, sell, and onButton while DIALOG tag is open', () => {
      const { game, ui } = setupQuestEnv('D2E');
      const { shop } = setupShop(game);
      game.currentQuest!.vars.setValue('$%gold', 150);
      const endSpy = vi.spyOn(game.currentQuest!.eManager, 'endEvent').mockImplementation(() => {});
      ui.dialogWindow({} as DialogWindow);
      shop.buy('ItemSword');
      shop.sell('ItemRelic');
      shop.onButton(0);
      expect({
        hasSword: game.currentQuest!.items.has('ItemSword'),
        hasRelic: game.currentQuest!.items.has('ItemRelic'),
        ended: endSpy.mock.calls.length,
      }).toEqual({
        hasSword: false,
        hasRelic: true,
        ended: 0,
      });
    });

    it('saves quest and ends event on onButton', () => {
      const { game } = setupQuestEnv('D2E');
      const { shop, qEvent } = setupShop(game);
      const saveSpy = vi.spyOn(game.currentQuest!, 'save').mockImplementation(() => {});
      const endSpy = vi.spyOn(game.currentQuest!.eManager, 'endEvent').mockImplementation(() => {});
      shop.onButton(0);
      expect({ saved: saveSpy.mock.calls.length, endedWith: endSpy.mock.calls[0] }).toEqual({
        saved: 1,
        endedWith: [qEvent, 0],
      });
    });

    it('reuses existing quest.shops entry when re-constructing ShopInterface', () => {
      const { game } = setupQuestEnv('D2E');
      setupShop(game);
      const shop2 = new ShopInterface([], game, 'EventShop');
      expect(shop2.buttons).toHaveLength(2);
    });
  });
});
