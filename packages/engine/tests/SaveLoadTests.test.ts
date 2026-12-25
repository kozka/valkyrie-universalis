// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/UnitTests/Editor/SaveLoadTests.cs
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Quest, SaveManager, ValkyrieDebug, VersionManager } from '../src/index.ts';
import { NewLine } from '../src/platform/CSharp.ts';

/**
 * Unit tests for SaveManager class and related save/load functionality.
 * Tests focus on testable static methods, version comparison, path generation,
 * and data structures without requiring full Unity runtime context.
 */
describe('SaveLoadTests', () => {
  beforeEach(() => {
    // Disable ValkyrieDebug to prevent Unity logging during tests
    ValkyrieDebug.enabled = false;
  });

  afterEach(() => {
    ValkyrieDebug.enabled = true;
  });

  // SaveManager Constants Tests

  it('MinValkyieVersion_HasExpectedFormat', () => {
    // Arrange & Act
    const version = SaveManager.minValkyieVersion;

    // Assert - Should be in format X.Y.Z
    expect(version).not.toBeNullable();
    expect(version.includes('.'), 'Version should contain at least one dot separator').toBe(true);
    const parts = version.split('.');
    expect(parts.length >= 2, 'Version should have at least 2 components (major.minor)').toBe(true);
  });

  it('MinValkyieVersion_IsNotEmpty', () => {
    // Arrange & Act
    const version = SaveManager.minValkyieVersion;

    // Assert
    expect(version).not.toBe('');
  });

  it('MinValkyieVersion_HasExpectedValue', () => {
    // Arrange & Act
    const version = SaveManager.minValkyieVersion;

    // Assert - Current expected value
    expect(version).toBe('0.7.3');
  });

  it('MinValkyieVersion_ComponentsAreParsableAsIntegers', () => {
    // Arrange
    const version = SaveManager.minValkyieVersion;
    const parts = version.split('.');

    // Act & Assert - Each part should be parseable as an integer (int.Parse)
    for (const part of parts) {
      expect(/^[+-]?[0-9]+$/.test(part.trim()), `Version component '${part}' should be parseable as integer`).toBe(true);
    }
  });

  // VersionManager.VersionNewer Tests

  it('VersionNewer_NewerMajorVersion_ReturnsTrue', () => {
    expect(VersionManager.versionNewer('1.0.0', '2.0.0')).toBe(true);
  });

  it('VersionNewer_NewerMinorVersion_ReturnsTrue', () => {
    expect(VersionManager.versionNewer('1.0.0', '1.1.0')).toBe(true);
  });

  it('VersionNewer_NewerPatchVersion_ReturnsTrue', () => {
    expect(VersionManager.versionNewer('1.0.0', '1.0.1')).toBe(true);
  });

  it('VersionNewer_SameVersion_ReturnsFalse', () => {
    expect(VersionManager.versionNewer('1.0.0', '1.0.0')).toBe(false);
  });

  it('VersionNewer_OlderVersion_ReturnsFalse', () => {
    expect(VersionManager.versionNewer('2.0.0', '1.0.0')).toBe(false);
  });

  it('VersionNewer_EmptyNewVersion_ReturnsFalse', () => {
    expect(VersionManager.versionNewer('1.0.0', '')).toBe(false);
  });

  it('VersionNewer_EmptyOldVersion_ReturnsTrue', () => {
    expect(VersionManager.versionNewer('', '1.0.0')).toBe(true);
  });

  it('VersionNewer_DifferentComponentCount_ReturnsTrue', () => {
    // Arrange - In our logic, 1.0.0 has 3 components and is considered Beta.
    // 1.0 has 2 components and is considered Stable.
    // So 1.0 (Stable) IS newer than 1.0.0 (Beta).
    expect(VersionManager.versionNewer('1.0.0', '1.0')).toBe(true);
  });

  // VersionManager.VersionNewerOrEqual Tests

  it('VersionNewerOrEqual_SameVersion_ReturnsTrue', () => {
    expect(VersionManager.versionNewerOrEqual('1.5.3', '1.5.3')).toBe(true);
  });

  it('VersionNewerOrEqual_NewerVersion_ReturnsTrue', () => {
    expect(VersionManager.versionNewerOrEqual('1.0.0', '1.0.1')).toBe(true);
  });

  it('VersionNewerOrEqual_OlderVersion_ReturnsFalse', () => {
    expect(VersionManager.versionNewerOrEqual('1.0.1', '1.0.0')).toBe(false);
  });

  it('VersionNewerOrEqual_MinValkyieVersion_ChecksCorrectly', () => {
    // Arrange - Test against actual minimum version
    const minVersion = SaveManager.minValkyieVersion;
    const sameVersion = SaveManager.minValkyieVersion;

    // Act & Assert
    expect(VersionManager.versionNewerOrEqual(minVersion, sameVersion)).toBe(true);
  });

  it('VersionNewerOrEqual_VersionWithExtraCharacters_StillCompares', () => {
    // Arrange - Versions might have non-numeric characters
    expect(VersionManager.versionNewerOrEqual('1.0.0', '1.0.1-beta')).toBe(true);
  });

  // Quest.LogEntry Tests

  it('LogEntry_Constructor_SingleParam_SetsEntry', () => {
    // Arrange & Act
    const logEntry = new Quest.LogEntry('Test log message');

    // Assert
    const output = logEntry.toString(1);
    expect(output.includes('quest1=')).toBe(true);
    expect(output.includes('Test log message')).toBe(true);
  });

  it('LogEntry_Constructor_WithEditorFlag_SetsEditorPrefix', () => {
    // Arrange & Act
    const logEntry = new Quest.LogEntry('Editor message', true);

    // Assert
    expect(logEntry.toString(1).includes('editor1=')).toBe(true);
  });

  it('LogEntry_Constructor_WithValkyrieFlag_SetsValkyriePrefix', () => {
    // Arrange & Act
    const logEntry = new Quest.LogEntry('Valkyrie message', false, true);

    // Assert
    expect(logEntry.toString(1).includes('valkyrie1=')).toBe(true);
  });

  it('LogEntry_Constructor_TypeString_ValkyrieType_SetsValkyriePrefix', () => {
    // Arrange & Act
    const logEntry = new Quest.LogEntry('valkyrie', 'System message');

    // Assert
    expect(logEntry.toString(5).includes('valkyrie5=')).toBe(true);
  });

  it('LogEntry_Constructor_TypeString_EditorType_SetsEditorPrefix', () => {
    // Arrange & Act
    const logEntry = new Quest.LogEntry('editor', 'Editor system message');

    // Assert
    expect(logEntry.toString(3).includes('editor3=')).toBe(true);
  });

  it('LogEntry_Constructor_TypeString_QuestType_SetsQuestPrefix', () => {
    // Arrange & Act
    const logEntry = new Quest.LogEntry('quest', 'Quest message');

    // Assert
    expect(logEntry.toString(2).includes('quest2=')).toBe(true);
  });

  it('LogEntry_ToString_FormatsIdCorrectly', () => {
    // Arrange
    const logEntry = new Quest.LogEntry('Test message');

    // Act & Assert
    expect(logEntry.toString(1).includes('quest1=')).toBe(true);
    expect(logEntry.toString(10).includes('quest10=')).toBe(true);
    expect(logEntry.toString(100).includes('quest100=')).toBe(true);
  });

  it('LogEntry_ToString_EscapesNewlines', () => {
    // Arrange
    const logEntry = new Quest.LogEntry('Line1\nLine2\nLine3');

    // Act
    const output = logEntry.toString(1);

    // Assert - Newlines should be escaped as \\n in output
    expect(output.includes('Line1\\nLine2\\nLine3')).toBe(true);
  });

  it('LogEntry_ToString_EndsWithNewline', () => {
    // Arrange
    const logEntry = new Quest.LogEntry('Test message');

    // Act & Assert
    expect(logEntry.toString(1).endsWith(NewLine)).toBe(true);
  });

  // Save File Path Format Tests

  it('SaveFilePath_Format_ContainsSaveDirectory', () => {
    // Note: GetSaveFilePath requires ContentData.GameTypePath which depends on Game.Get()
    // We test the path format logic conceptually here

    // Arrange - Expected format: {GameTypePath}/Save/saveX.vSave
    const expectedSuffix = '.vSave';

    // Assert - The file extension should be .vSave
    expect(expectedSuffix).toBe('.vSave');
  });

  it('SaveFilePath_AutoSaveNumber_UsesAutoPrefix', () => {
    // Testing the logic: when num == 0, it should use "Auto" instead of "0"
    // In GetSaveFilePath: if (num == 0) number = "Auto";
    const saveNum: number = 0;
    const expectedNumber = saveNum === 0 ? 'Auto' : String(saveNum);

    expect(expectedNumber).toBe('Auto');
  });

  it('SaveFilePath_NumberedSave_UsesNumberAsString', () => {
    // Testing the logic: when num != 0, it should use the number
    const saveNum: number = 1;
    const expectedNumber = saveNum === 0 ? 'Auto' : String(saveNum);

    expect(expectedNumber).toBe('1');
  });

  it('SaveFilePath_HigherNumberedSave_UsesNumberAsString', () => {
    const saveNum: number = 3;
    const expectedNumber = saveNum === 0 ? 'Auto' : String(saveNum);

    expect(expectedNumber).toBe('3');
  });

  // Integration Version Compatibility Tests

  it('MinVersion_IsOlderThanCurrentVersion', () => {
    // Arrange
    const minVersion = SaveManager.minValkyieVersion;
    // Assume current version is at least 3.10 based on CLAUDE.md
    const currentVersion = '3.10';

    // Act & Assert
    expect(
      VersionManager.versionNewer(minVersion, currentVersion),
      `Current version (${currentVersion}) should be newer than min version (${minVersion})`,
    ).toBe(true);
  });

  it('FutureVersion_WouldBeRejected', () => {
    // Arrange - Test the logic that would detect a save from the future
    const currentVersion = '3.10';
    const futureVersion = '4.0.0';

    // Act & Assert
    expect(VersionManager.versionNewer(currentVersion, futureVersion), 'Future version should be detected as newer').toBe(true);
  });

  it('OldVersion_BelowMinimum_WouldBeRejected', () => {
    // Arrange - Test the logic that would detect a save from too old version
    const tooOldVersion = '0.5.0';
    const minVersion = SaveManager.minValkyieVersion; // 0.7.3

    // Act & Assert
    expect(
      VersionManager.versionNewerOrEqual(minVersion, tooOldVersion),
      `Version ${tooOldVersion} should not meet minimum requirement of ${minVersion}`,
    ).toBe(false);
  });

  it('MinVersion_ExactMatch_WouldBeAccepted', () => {
    // Arrange
    const saveVersion = SaveManager.minValkyieVersion;
    const minVersion = SaveManager.minValkyieVersion;

    // Act & Assert
    expect(VersionManager.versionNewerOrEqual(minVersion, saveVersion), 'Exact minimum version should be accepted').toBe(true);
  });

  it('SaveData_NormalizesDesktopWindowsPaths', async () => {
    const {
      Application,
      ContentData,
      Directory,
      File,
      Game,
      HeadlessUI,
      Path,
      QuestsManager,
      SaveData,
      ValkyrieDebug,
      VirtualFileSystem,
      ZipManager,
      setFileSystem,
    } = await import('../src/index.ts');
    const logs: string[] = [];
    const off = ValkyrieDebug.onLog((m) => { if (m !== undefined) logs.push(m); });
    ValkyrieDebug.enabled = true;

    const prevGame = Game.game;
    try {
      setFileSystem(new VirtualFileSystem());
      Application.applicationDataPath = '/AppData';
      Application.temporaryCachePath = '/Temp';
      Application.streamingAssetsPath = '/StreamingAssets';
      Directory.createDirectory('/AppData/Valkyrie/Save/D2E');
      Directory.createDirectory('/AppData/Valkyrie/Content');
      Directory.createDirectory('/StreamingAssets/content');
      Directory.createDirectory('/Temp/Valkyrie/preload/quest');

      const game = new Game();
      game.version = '3.28.0';
      game.gameType.typeName = () => 'D2E';
      game.cd = new ContentData('/AppData/Valkyrie/Content');
      game.ui = new HeadlessUI();
      Game.game = game;
      game.questsList = new QuestsManager();

      const saveDir = '/Temp/win-save';
      Directory.createDirectory(saveDir);
      const staging = '/Temp/win-save-staging';
      Directory.createDirectory(staging);
      File.writeAllBytes(
        saveDir + '/image.png',
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]),
      );
      File.writeAllText(
        saveDir + '/save.ini',
        [
          '[Quest]',
          'valkyrie=3.28.0',
          'path=C:\\Users\\alice\\AppData\\Local\\Temp\\Valkyrie\\load\\quest\\quest.ini',
          'originalpath=C:\\Users\\alice\\AppData\\Roaming\\Valkyrie\\D2E\\MyQuest',
          'questname=Desktop Save',
          'time=12/24/2026 12:00:00',
        ].join('\n'),
      );
      File.writeAllText(
        staging + '/quest.ini',
        '[Quest]\nformat=21\ntype=D2E\ndefaultlanguage=English\nminhero=1\nmaxhero=4\n\n[QuestText]\nLocalization.English.txt\n',
      );
      File.writeAllText(staging + '/Localization.English.txt', '.,English\nquest.name,Desktop Save\n');
      ZipManager.writeZipAsync(saveDir, staging, SaveManager.getSaveFilePath(9), false);
      expect(Path.combine(ContentData.valkyriePreloadPath, 'quest', 'quest.ini')).toBe('/Temp/Valkyrie/Preload/quest/quest.ini');
      const save = new SaveData(9);
      off();
      expect(save.valid, logs.join(' | ')).toBe(true);
      expect(save.quest_name).toBe('Desktop Save');
    } finally {
      Game.game = prevGame;
    }
  });

  it('SaveData rejects unsupported quest format, old valkyrie version, and invalid save time', async () => {
    const {
      Application,
      ContentData,
      Directory,
      File,
      Game,
      HeadlessUI,
      QuestsManager,
      SaveData,
      SaveManager,
      ValkyrieDebug,
      VirtualFileSystem,
      ZipManager,
      setFileSystem,
    } = await import('../src/index.ts');
    const logs: string[] = [];
    const off = ValkyrieDebug.onLog((m) => { if (m !== undefined) logs.push(m); });
    const prevEnabled = ValkyrieDebug.enabled;
    ValkyrieDebug.enabled = true;
    const prevGame = Game.game;
    try {
      setFileSystem(new VirtualFileSystem());
      Application.applicationDataPath = '/AppData';
      Application.temporaryCachePath = '/Temp';
      Application.streamingAssetsPath = '/StreamingAssets';
      Directory.createDirectory('/AppData/Valkyrie/Save/D2E');
      Directory.createDirectory('/AppData/Valkyrie/Content');
      Directory.createDirectory('/StreamingAssets/content');

      const game = new Game();
      game.version = '3.28.0';
      game.gameType.typeName = () => 'D2E';
      game.cd = new ContentData('/AppData/Valkyrie/Content');
      game.ui = new HeadlessUI();
      Game.game = game;
      game.questsList = new QuestsManager();

      const makeSave = (slot: number, valkyrieVer: string, time: string, format: number) => {
        const dir = `/Temp/s-${slot}`;
        const stg = `/Temp/stg-${slot}`;
        Directory.createDirectory(dir);
        Directory.createDirectory(stg);
        File.writeAllBytes(dir + '/image.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]));
        File.writeAllText(
          dir + '/save.ini',
          `[Quest]\nvalkyrie=${valkyrieVer}\npath=/Temp/Valkyrie/Load/quest/quest.ini\noriginalpath=/MyQuest\nquestname=Bad\ntime=${time}\n`,
        );
        File.writeAllText(stg + '/quest.ini', `[Quest]\nformat=${format}\ntype=${format === 999 ? 'MoM' : 'D2E'}\ndefaultlanguage=English\nminhero=1\nmaxhero=4\n`);
        ZipManager.writeZipAsync(dir, stg, SaveManager.getSaveFilePath(slot), false);
        return new SaveData(slot);
      };

      expect(makeSave(10, '3.28.0', '12/24/2026 12:00:00', 999).valid).toBe(false);
      expect(makeSave(11, '0.1.0', '12/24/2026 12:00:00', 21).valid).toBe(false);
      expect(makeSave(12, '3.28.0', 'not-a-date', 21).valid).toBe(false);
      expect(logs.some((l) => l.includes('unsupported quest version')), logs.join(' | ')).toBe(true);
      expect(logs.some((l) => l.includes('old unsupported version')), logs.join(' | ')).toBe(true);
      expect(logs.some((l) => l.includes('Unable to open save file'))).toBe(true);
    } finally {
      ValkyrieDebug.enabled = prevEnabled;
      off();
      Game.game = prevGame;
    }
  });

  it('SaveManager.saveWithScreen handles missing dirs, zip failure, exceptions, and quit error', async () => {
    const {
      Application,
      ContentData,
      Directory,
      File,
      Game,
      GameStateManager,
      HeadlessUI,
      IOException,
      SaveManager,
      ValkyrieDebug,
      VirtualFileSystem,
      ZipManager,
      setFileSystem,
    } = await import('../src/index.ts');
    const logs: string[] = [];
    const off = ValkyrieDebug.onLog((m) => { if (m !== undefined) logs.push(m); });
    const prevEnabled = ValkyrieDebug.enabled;
    ValkyrieDebug.enabled = true;
    const prevGame = Game.game;
    const origWrite = ZipManager.writeZipAsync;
    const origWait = ZipManager.wait4PreviousSave;
    const origMainMenu = GameStateManager.mainMenu;
    try {
      setFileSystem(new VirtualFileSystem());
      Application.applicationDataPath = '/AppData';
      Application.temporaryCachePath = '/Temp';
      Application.streamingAssetsPath = '/StreamingAssets';
      Directory.createDirectory('/StreamingAssets/content');

      const game = new Game();
      game.gameType.typeName = () => 'D2E';
      game.ui = new HeadlessUI();
      game.currentQuest = {
        firstAutoSaveDone: false,
        fromSavegame: false,
        originalPath: '/q',
        toString: () => '[Quest]\n',
      } as unknown as typeof game.currentQuest;
      Game.game = game;

      ZipManager.writeZipAsync = () => {
        ZipManager.lastError = 'disk full';
        return false;
      };
      SaveManager.saveWithScreen(1, false);
      expect(SaveManager.lastSaveError).toContain('disk full');

      game.currentQuest = {
        toString: () => { throw new IOException('io fail'); },
      } as unknown as typeof game.currentQuest;
      SaveManager.saveWithScreen(1, false);
      expect(SaveManager.lastSaveError).toBe('io fail');

      game.currentQuest = {
        toString: () => { throw new Error('generic fail'); },
      } as unknown as typeof game.currentQuest;
      ZipManager.wait4PreviousSave = () => { throw new Error('wait fail'); };
      GameStateManager.mainMenu = () => {};
      SaveManager.saveWithScreen(1, true);
      expect(SaveManager.lastSaveError).toBe('generic fail');
      expect(logs.some((l) => l.includes('Unable to finalize save file'))).toBe(true);
    } finally {
      ZipManager.writeZipAsync = origWrite;
      ZipManager.wait4PreviousSave = origWait;
      GameStateManager.mainMenu = origMainMenu;
      off();
      Game.game = prevGame;
    }
  });

  it('SaveManager.load handles invalid quest, old version, legacy packs, hidden heroes, and errors', async () => {
    const {
      Application,
      ContentData,
      Directory,
      File,
      Game,
      GameStateManager,
      HeadlessUI,
      IOException,
      QuestsManager,
      SaveManager,
      ValkyrieDebug,
      VirtualFileSystem,
      ZipManager,
      setFileSystem,
    } = await import('../src/index.ts');
    const logs: string[] = [];
    const off = ValkyrieDebug.onLog((m) => { if (m !== undefined) logs.push(m); });
    const prevEnabled = ValkyrieDebug.enabled;
    ValkyrieDebug.enabled = true;
    const prevGame = Game.game;
    const origMainMenu = GameStateManager.mainMenu;
    const origQuit = Application.quit;
    const origExtract = ZipManager.extract;
    try {
      setFileSystem(new VirtualFileSystem());
      Application.applicationDataPath = '/AppData';
      Application.temporaryCachePath = '/Temp';
      Application.streamingAssetsPath = '/StreamingAssets';
      Directory.createDirectory('/AppData/Valkyrie/Save/MoM');
      Directory.createDirectory('/AppData/Valkyrie/Content');
      Directory.createDirectory('/StreamingAssets/content');

      const loadedPacks: string[] = [];
      const game = new Game();
      game.version = '3.28.0';
      game.gameType.typeName = () => 'MoM';
      game.gameType.displayHeroes = () => false;
      game.gameType.displayMorale = () => false;
      game.cd = new ContentData('/AppData/Valkyrie/Content');
      game.ui = new HeadlessUI();
      Game.game = game;
      game.questsList = new QuestsManager();
      game.contentLoader.loadContentID = (id: string) => { loadedPacks.push(id); };
      game.heroCanvas = {
        setupUI: () => {},
        updateImages: () => {},
        updateStatus: () => {},
        clean: () => {},
      } as unknown as typeof game.heroCanvas;

      let mainMenuCalls = 0;
      GameStateManager.mainMenu = () => { mainMenuCalls++; };

      const writeSave = (slot: number, valkyrieVer: string, format: number, packs: string) => {
        const dir = `/Temp/ld-${slot}`;
        const stg = `/Temp/ld-stg-${slot}`;
        Directory.createDirectory(dir);
        Directory.createDirectory(stg);
        File.writeAllBytes(dir + '/image.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]));
        File.writeAllText(
          dir + '/save.ini',
          `[Quest]\nvalkyrie=${valkyrieVer}\npath=/Temp/Valkyrie/Load/quest/quest.ini\noriginalpath=/MyQuest\nquestname=Test\ntime=12/24/2026 12:00:00\n\n[Packs]\n${packs}\n\n[QuestData]\n\n[Log]\n\n[Items]\n\n[Board]\n\n[HeroSelection]\n\n[EventQuota]\n\n[EventManager]\n`,
        );
        File.writeAllText(stg + '/quest.ini', `[Quest]\nformat=${format}\ntype=${format === 999 ? 'D2E' : 'MoM'}\ndefaultlanguage=English\nminhero=1\nmaxhero=4\n\n[QuestText]\nLocalization.English.txt\n`);
        File.writeAllText(stg + '/Localization.English.txt', '.,English\nquest.name,Test\n');
        ZipManager.writeZipAsync(dir, stg, SaveManager.getSaveFilePath(slot), false);
      };

      writeSave(20, '3.28.0', 999, '');
      SaveManager.load(20);
      expect(mainMenuCalls, logs.join(' | ')).toBe(1);

      writeSave(21, '0.1.0', 21, '');
      SaveManager.load(21);
      expect(mainMenuCalls).toBe(2);

      writeSave(22, '3.28.0', 21, 'FA=\nCotW=\nMoM1E=\n');
      SaveManager.load(22);
      expect(loadedPacks, logs.join(' | ')).toEqual(['FAI', 'FAM', 'FAT', 'FA', 'CotWI', 'CotWM', 'CotWT', 'CotW', 'MoM1EI', 'MoM1EM', 'MoM1ET']);

      const quits: string[] = [];
      Application.quit = (reason: string) => { quits.push(reason); };
      ZipManager.extract = () => { throw new IOException('bad zip'); };
      SaveManager.load(22);
      ZipManager.extract = () => { throw new Error('unexpected'); };
      SaveManager.load(22);
      expect(quits).toEqual(['save-unreadable', 'save-unloadable']);
    } finally {
      ZipManager.extract = origExtract;
      Application.quit = origQuit;
      GameStateManager.mainMenu = origMainMenu;
      off();
      Game.game = prevGame;
    }
  });
});
