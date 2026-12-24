import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setupBasicGame } from './helpers/engineTestHelpers.ts';
import {
  Application,
  Audio,
  AudioData,
  DefaultGameProvider,
  Directory,
  Destroyer,
  File,
  Game,
  GameStateManager,
  HTTPManager,
  HeadlessUI,
  IniRead,
  NoGameType,
  Path,
  Quest,
  QuestData,
  ValkyrieConstants,
  ValkyrieDebug,
  type HTTPReply,
} from '../src/index.ts';
import type { GameObject } from '../src/platform/GameObject.ts';
import type { DialogWindow } from '../src/Quest/DialogWindow.ts';
import type { HeroSelection } from '../src/Quest/HeroSelection.ts';
import type { InvestigatorItems } from '../src/Quest/InvestigatorItems.ts';
import type { LogWindow } from '../src/Quest/LogWindow.ts';
import type { ClassSelectionScreen } from '../src/UI/Screens/ClassSelectionScreen.ts';

function writeMinimalQuestFiles(questDir: string, type = 'D2E'): void {
  Directory.createDirectory(questDir);
  File.writeAllText(
    Path.combine(questDir, 'quest.ini'),
    `[Quest]\nformat=21\ntype=${type}\ndefaultlanguage=English\nminhero=1\nmaxhero=4\n\n[QuestText]\nLocalization.English.txt\n\n[QuestData]\nevents.ini\n`,
  );
  File.writeAllText(
    Path.combine(questDir, 'Localization.English.txt'),
    '.,English\nquest.name,Test Quest\nEventStart.text,Hello\n',
  );
  File.writeAllText(
    Path.combine(questDir, 'events.ini'),
    '[EventStart]\ntrigger=EventStart\nbuttons=0\n',
  );
}

describe('coverage_root_and_tools', () => {
  const origSend = HTTPManager.send;
  const origPost = HTTPManager.post;
  const origQuit = Application.quit;
  const origGame = Game.game;

  beforeEach(() => {
    ValkyrieDebug.enabled = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    HTTPManager.send = origSend;
    HTTPManager.post = origPost;
    Application.quit = origQuit;
    Game.game = origGame;
    ValkyrieDebug.enabled = true;
  });

  describe('ValkyrieDebug', () => {
    it('logs strings, null, undefined, and numbers when enabled and stops after disabled or unsubscribed', () => {
      ValkyrieDebug.enabled = true;
      const received: Array<string | undefined> = [];
      const off = ValkyrieDebug.onLog((msg) => received.push(msg));

      ValkyrieDebug.log('hello');
      ValkyrieDebug.log(null);
      ValkyrieDebug.log(undefined);
      ValkyrieDebug.log(42);

      ValkyrieDebug.enabled = false;
      ValkyrieDebug.log('ignored');

      off();
      ValkyrieDebug.enabled = true;
      ValkyrieDebug.log('after-off');

      expect(received).toEqual(['hello', undefined, undefined, '42']);
    });
  });

  describe('IGameProvider', () => {
    it('DefaultGameProvider falls back when Game.game is null', () => {
      Game.game = null;
      const provider = new DefaultGameProvider();
      expect({
        currentLang: provider.currentLang,
        isNoGameType: provider.gameType instanceof NoGameType,
      }).toEqual({
        currentLang: ValkyrieConstants.DefaultLanguage,
        isNoGameType: true,
      });
    });

    it('DefaultGameProvider delegates when Game.game is set', () => {
      const { game } = setupBasicGame();
      game.currentLang = 'Spanish';
      const provider = new DefaultGameProvider();
      expect({ currentLang: provider.currentLang, gameType: provider.gameType }).toEqual({
        currentLang: 'Spanish',
        gameType: game.gameType,
      });
    });
  });

  describe('Audio', () => {
    it('stopMusic delegates empty playlist with loop=false', () => {
      const { game } = setupBasicGame();
      const spy = vi.spyOn(game.ui, 'audioPlayMusic');
      new Audio().stopMusic();
      expect(spy).toHaveBeenCalledWith([], false);
    });

    it('playDefaultQuestMusic delegates playlist with loop=true', () => {
      const { game } = setupBasicGame();
      const spy = vi.spyOn(game.ui, 'audioPlayMusic');
      new Audio().playDefaultQuestMusic(['q.ogg']);
      expect(spy).toHaveBeenCalledWith(['q.ogg'], true);
    });

    it('playMusic delegates playlist with loop=false', () => {
      const { game } = setupBasicGame();
      const spy = vi.spyOn(game.ui, 'audioPlayMusic');
      new Audio().playMusic(['m1.ogg', 'm2.ogg']);
      expect(spy).toHaveBeenCalledWith(['m1.ogg', 'm2.ogg'], false);
    });

    it('play ignores empty file path', () => {
      const { game } = setupBasicGame();
      const spy = vi.spyOn(game.ui, 'audioPlayEffect');
      new Audio().play('');
      expect(spy).not.toHaveBeenCalled();
    });

    it('play forwards non-empty file path to ui.audioPlayEffect', () => {
      const { game } = setupBasicGame();
      const spy = vi.spyOn(game.ui, 'audioPlayEffect');
      new Audio().play('hit.ogg');
      expect(spy).toHaveBeenCalledWith('hit.ogg');
    });

    it('stopAudioEffect delegates to ui.audioStopAudioEffect', () => {
      const { game } = setupBasicGame();
      const spy = vi.spyOn(game.ui, 'audioStopAudioEffect');
      new Audio().stopAudioEffect();
      expect(spy).toHaveBeenCalled();
    });

    it('playTrait does nothing when no AudioData matches', () => {
      const { game } = setupBasicGame();
      const spy = vi.spyOn(game.ui, 'audioPlayEffect');
      new Audio().playTrait('nonexistent');
      expect(spy).not.toHaveBeenCalled();
    });

    it('playTrait plays file from matching AudioData entry', () => {
      const { game } = setupBasicGame();
      const spy = vi.spyOn(game.ui, 'audioPlayEffect');
      const ad1 = new AudioData('AudioA', IniRead.readFromString('[AudioA]\ntraits=other\nfile=a.ogg\n').get('AudioA')!, '', null);
      const ad2 = new AudioData('AudioB', IniRead.readFromString('[AudioB]\ntraits=combat\nfile=b.ogg\n').get('AudioB')!, '', null);
      game.cd.addOrReplace(AudioData, 'AudioA', ad1);
      game.cd.addOrReplace(AudioData, 'AudioB', ad2);
      new Audio().playTrait('combat');
      expect(spy).toHaveBeenCalledWith(ad2.file);
    });
  });

  describe('Destroyer', () => {
    it.each([
      ['tag', () => Destroyer.tag('custom'), 'custom'],
      ['logs', () => Destroyer.logs(), Game.LOGS],
      ['dialogParts', () => Destroyer.dialogParts(), Game.DIALOG_PART],
      ['setWindow', () => Destroyer.setWindow(), Game.SETWINDOW],
      ['transition', () => Destroyer.transition(), Game.TRANSITION],
    ])('%s destroys UI tag %s', (_name, invoke, expectedTag) => {
      const { ui } = setupBasicGame();
      const spy = vi.spyOn(ui, 'destroyTag');
      invoke();
      expect(spy).toHaveBeenCalledWith(expectedTag);
    });

    it('destroy resets editMode and testMode', () => {
      const { game } = setupBasicGame();
      game.editMode = true;
      game.testMode = true;
      Destroyer.destroy();
      expect({ editMode: game.editMode, testMode: game.testMode }).toEqual({ editMode: false, testMode: false });
    });
  });

  describe('HTTPManager', () => {
    const flush = () => new Promise((r) => setTimeout(r, 0));

    it.each([
      {
        label: 'null transport',
        send: null,
        post: null,
        expected: [
          ['ERROR NETWORK', true],
          ['ERROR NETWORK', true],
        ],
      },
      {
        label: 'rejected transport',
        send: async () => Promise.reject(new Error('net')),
        post: async () => Promise.reject(new Error('net')),
        expected: [
          ['ERROR NETWORK', true],
          ['ERROR NETWORK', true],
        ],
      },
      {
        label: 'HTTP error status',
        send: async (): Promise<HTTPReply> => ({ status: 404, error: 'Not Found' }),
        post: async (): Promise<HTTPReply> => ({ status: 500, error: 'Server Error' }),
        expected: [
          ['Not Found 404', true],
          ['Server Error 500', true],
        ],
      },
      {
        label: 'success response',
        send: async (): Promise<HTTPReply> => ({ text: 'ok-get' }),
        post: async (): Promise<HTTPReply> => ({ text: 'ok-post' }),
        expected: [
          ['ok-get', false],
          ['ok-post', false],
        ],
      },
    ])('handles get and upload on $label', async ({ send, post, expected }) => {
      const results: Array<[string, boolean]> = [];
      HTTPManager.send = send;
      HTTPManager.post = post;
      HTTPManager.get('https://example.test/g', (d, e) => results.push([d, e]));
      HTTPManager.upload('https://example.test/u', [['a', '1']], (d, e) => results.push([d, e]));
      await flush();
      expect(results).toEqual(expected);
    });
  });

  describe('GameUI (HeadlessUI)', () => {
    it('leaves tags empty for audio and canvas no-op hooks', () => {
      const ui = new HeadlessUI();
      ui.audioPlayMusic();
      ui.audioPlayEffect();
      ui.audioStopAudioEffect();
      ui.heroCanvasSetupUI();
      ui.heroCanvasClean();
      ui.heroCanvasUpdateStatus();
      ui.heroCanvasUpdateImages();
      ui.monsterCanvasUpdateStatus();
      ui.tokenBoardAdd();
      ui.destroyObject();
      ui.dialogItem();
      expect(ui.tags.size).toBe(0);
    });

    it('tracks logs tag for logWindow when drawsDialog is false', () => {
      const ui = new HeadlessUI();
      ui.logWindow({ drawsDialog: () => false } as unknown as LogWindow);
      const hasLogs = ui.findTag('logs');
      const hasDialog = ui.findTag('dialog');
      ui.destroyTag('logs');
      expect({ hasLogs, hasDialog, afterDestroy: ui.findTag('logs') }).toEqual({
        hasLogs: true,
        hasDialog: false,
        afterDestroy: false,
      });
    });

    it('tracks dialog tag for logWindow when drawsDialog is true', () => {
      const ui = new HeadlessUI();
      ui.logWindow({ drawsDialog: () => true } as unknown as LogWindow);
      const hasDialog = ui.findTag('dialog');
      ui.destroyTag('logs');
      expect({ hasDialog, afterDestroy: ui.findTag('dialog') }).toEqual({
        hasDialog: true,
        afterDestroy: false,
      });
    });

    it.each([
      ['heroDialog', 'dialog', true],
      ['monsterDialog', 'dialog', true],
      ['monsterDialogMoM', 'dialog', true],
      ['investigatorAttack', 'dialog', true],
      ['investigatorEvade', 'dialog', true],
      ['horrorCheck', 'dialog', true],
      ['infoDialog', 'dialog', true],
      ['inventoryWindowMoM', 'dialog', true],
      ['inventoryWindow', 'dialog', true],
      ['skillWindow', 'dialog', true],
      ['setWindow', 'setwindow', true],
      ['gameMenu', 'dialog', false],
      ['saveSelectScreen', 'dialog', false],
      ['puzzleCodeWindow', 'dialog', true],
      ['puzzleSlideWindow', 'dialog', true],
      ['puzzleImageWindow', 'dialog', true],
      ['puzzleTowerWindow', 'dialog', true],
      ['activateDialogMoM', 'dialog', true],
      ['activateDialog', 'activation', true],
      ['heroSelectionScreen', 'heroselect', false],
      ['questButtons', 'questui', false],
      ['moraleDisplay', 'questui', false],
      ['nextStageButton', 'uiphase', false],
      ['monsterCanvasUpdateList', 'monsters', false],
      ['questUICanvasAdd', 'board', false],
      ['shopInterface', 'shop', false],
    ] as Array<[keyof HeadlessUI, string, boolean]>)(
      '%s registers and destroys tag %s',
      (method, tag, tracksWindow) => {
        const ui = new HeadlessUI();
        const win = { method };
        (ui[method] as (arg?: unknown) => void)(win);
        const present = ui.findTag(tag);
        const tracked = !tracksWindow || ui.lastWindow === win;
        ui.destroyTag(tag);
        expect({ present, tracked, removed: !ui.findTag(tag) }).toEqual({
          present: true,
          tracked: true,
          removed: true,
        });
      },
    );

    it('tracks heroSelection, classSelectionScreen, and investigatorItems', () => {
      const ui = new HeadlessUI();
      const dummy = {} as Record<string, never>;
      ui.heroSelection(dummy as unknown as HeroSelection);
      ui.classSelectionScreen(dummy as unknown as ClassSelectionScreen);
      const hasHeroSelect = ui.findTag('heroselect');
      ui.destroyTag('heroselect');

      ui.investigatorItems(dummy as unknown as InvestigatorItems);
      const hasDialog = ui.findTag('dialog');
      ui.destroyTag('dialog');

      expect({
        hasHeroSelect,
        lastHeroSelection: ui.lastHeroSelection,
        lastClassSelection: ui.lastClassSelection,
        hasDialog,
        lastInvestigatorItems: ui.lastInvestigatorItems,
      }).toEqual({
        hasHeroSelect: true,
        lastHeroSelection: dummy,
        lastClassSelection: dummy,
        hasDialog: true,
        lastInvestigatorItems: dummy,
      });
    });

    it('tracks boardCanvasAdd, tokenCanvasAdd, dialogWindow, dialogQuotaWindow, drawMonster, and transitions', () => {
      const ui = new HeadlessUI();
      const dummy = {} as Record<string, never>;
      const qWin = { q: 1 } as unknown as DialogWindow;

      ui.boardCanvasAdd({ tag: 'board' } as unknown as GameObject);
      const hasBoard = ui.findTag('board');
      ui.destroyTag('board');

      ui.tokenCanvasAdd({ tag: 'token' } as unknown as GameObject);
      const hasToken = ui.findTag('token');
      ui.destroyTag('token');

      ui.dialogWindow(dummy as unknown as DialogWindow);
      const firstDialog = ui.lastDialog;
      ui.dialogQuotaWindow(qWin);
      const lastDialog = ui.lastDialog;
      ui.drawMonster(dummy as unknown as Quest.Monster);
      const lastMonsterDrawn = ui.lastMonsterDrawn;
      const hasDialog = ui.findTag('dialog');
      ui.destroyTag('dialog');

      ui.displayTransitionWindow(0 as unknown as Quest.MoMPhase);
      const hasTransition = ui.findTag('transition');
      ui.destroyTag('transition');

      expect({
        hasBoard,
        hasToken,
        hasDialog,
        firstDialog,
        lastDialog,
        lastMonsterDrawn,
        hasTransition,
        transitions: ui.transitions,
      }).toEqual({
        hasBoard: true,
        hasToken: true,
        hasDialog: true,
        firstDialog: dummy,
        lastDialog: qWin,
        lastMonsterDrawn: dummy,
        hasTransition: true,
        transitions: [0],
      });
    });

    it('records screen navigation calls and returns null screenshot', () => {
      const ui = new HeadlessUI();
      const dummy = {} as Record<string, never>;
      ui.endGameScreen();
      const hasEndgame = ui.findTag('endgame');
      ui.mainMenuScreen();
      ui.questSelectionScreen();
      ui.updateQuestButton('q1');
      ui.contentSelectDownloadScreen();
      ui.questDetailsScreen(dummy as unknown as QuestData.Quest);
      ui.questEditorScreen();

      let shot: Uint8Array | null = new Uint8Array([1]);
      ui.takeScreenshot((png) => {
        shot = png;
      });

      expect({
        hasEndgame,
        shot,
        endGames: ui.endGames,
        mainMenus: ui.mainMenus,
        questSelections: ui.questSelections,
        questButtonUpdates: ui.questButtonUpdates,
        contentSelectDownloads: ui.contentSelectDownloads,
        lastQuestDetails: ui.lastQuestDetails,
        editorScreens: ui.editorScreens,
        screenshots: ui.screenshots,
      }).toEqual({
        hasEndgame: true,
        shot: null,
        endGames: 1,
        mainMenus: 1,
        questSelections: 1,
        questButtonUpdates: ['q1'],
        contentSelectDownloads: 1,
        lastQuestDetails: dummy,
        editorScreens: 1,
        screenshots: 1,
      });
    });
  });

  describe('Game and GameStateManager', () => {
    it('returns null currentQuestPath before quest starts and userRoot from Game.appData', () => {
      const { game } = setupBasicGame();
      game.userRoot = '/CustomUserRoot';
      expect({ questPath: game.currentQuestPath(), appData: Game.appData() }).toEqual({
        questPath: null,
        appData: '/CustomUserRoot',
      });
    });

    it('selectQuest handles missing packs, packsLeftOut, packsAdded, and failing loadContentID', () => {
      const { game } = setupBasicGame();
      game.selectQuest();
      game.config.addPack('', 'SkipPack');
      game.config.addPack('', 'BadPack');
      game.packsLeftOut = ['SkipPack'];
      game.packsAdded = ['AddedBadPack'];
      const attempted: string[] = [];
      vi.spyOn(game.contentLoader, 'loadContentID').mockImplementation((id: string) => {
        attempted.push(id);
        throw new Error('fail ' + id);
      });
      game.selectQuest();
      expect(attempted).toEqual(['BadPack', 'AddedBadPack']);
    });

    it('sets currentQuestPath on startQuest and skips music when defaultMusicOn is false', () => {
      const { game } = setupBasicGame();
      const questDir = '/AppData/Valkyrie/D2E/Editor/Q1';
      writeMinimalQuestFiles(questDir);
      const qd = new QuestData.Quest(questDir);
      game.startQuest(qd);
      game.currentQuest!.defaultMusicOn = false;
      const ad = new AudioData('A', IniRead.readFromString('[A]\ntraits=other\nfile=x.ogg\n').get('A')!, '', null);
      game.cd.addOrReplace(AudioData, 'A', ad);
      const spy = vi.spyOn(game.ui, 'audioPlayMusic');
      game.playDefaultQuestMusic();
      expect({ questPath: game.currentQuestPath(), musicCalls: spy.mock.calls }).toEqual({
        questPath: questDir,
        musicCalls: [[[], true]],
      });
    });

    it('falls back to list/mainMenu when GameStateManager Quest/Editor actions run with null currentQuest', () => {
      const { game, ui } = setupBasicGame();
      game.currentQuest = null;
      GameStateManager.Quest.restart();
      GameStateManager.Quest.restartFromHeroSelection();
      GameStateManager.Editor.editCurrentQuest();
      expect({ questSelections: ui.questSelections, mainMenus: ui.mainMenus }).toEqual({
        questSelections: 2,
        mainMenus: 1,
      });
    });

    it('restarts from hero selection and opens editor for active quest', () => {
      const { game, ui } = setupBasicGame();
      vi.spyOn(game.contentLoader, 'loadContentID').mockImplementation(() => {});
      const questDir = '/AppData/Valkyrie/D2E/Editor/EditorQ';
      writeMinimalQuestFiles(questDir);
      game.currentQuest = new Quest(new QuestData.Quest(questDir));

      GameStateManager.Quest.restartFromHeroSelection();
      const hasQuestAfterRestart = game.currentQuest !== null;
      GameStateManager.Editor.editQuest(questDir);
      GameStateManager.Editor.editCurrentQuest();
      expect({ hasQuestAfterRestart, editorScreens: ui.editorScreens }).toEqual({
        hasQuestAfterRestart: true,
        editorScreens: 2,
      });
    });
  });
});
