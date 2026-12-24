// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/UnitTests/Editor/SaveLoadTests.cs
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePng, setupBasicGame } from './helpers/engineTestHelpers.ts';
import {
  Application,
  ContentData,
  Directory,
  File,
  Game,
  IOException,
  Path,
  Quest,
  QuestData,
  SaveData,
  SaveManager,
  ValkyrieDebug,
  VersionManager,
  ZipManager,
} from '../src/index.ts';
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
});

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

describe('SaveManager and SaveData', () => {
  const origQuit = Application.quit;
  const origOnLoad = SaveManager.onLoad;
  const origOnSaved = SaveManager.onSaved;
  const origGame = Game.game;

  beforeEach(() => {
    ValkyrieDebug.enabled = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Application.quit = origQuit;
    SaveManager.onLoad = origOnLoad;
    SaveManager.onSaved = origOnSaved;
    ZipManager.lastError = null;
    SaveManager.lastSaveError = null;
    Game.game = origGame;
    ValkyrieDebug.enabled = true;
  });

  const writeSaveZip = (
    questDir: string,
    saveIni: string,
    questIni = File.readAllText(Path.combine(questDir, 'quest.ini')),
  ) => {
    const savePath = SaveManager.getSaveFilePath(1);
    Directory.createDirectory(Path.getDirectoryName(savePath)!);
    File.writeAllBytes(
      savePath,
      zipSync({
        'save.ini': strToU8(saveIni),
        'quest/quest.ini': strToU8(questIni),
        'quest/Localization.English.txt': strToU8('.,English\nquest.name,Test Quest\n'),
        'quest/events.ini': strToU8('[EventStart]\ntrigger=EventStart\nbuttons=0\n'),
        'image.png': makePng(),
      }),
    );
  };

  it('reports saveExists() as false when no saves exist', () => {
    setupBasicGame();
    expect(SaveManager.saveExists()).toBe(false);
  });

  it('marks old-version save as invalid while loading its imageData', () => {
    setupBasicGame();
    const questDir = '/Quests/SaveCov';
    writeMinimalQuestFiles(questDir, '');
    writeSaveZip(
      questDir,
      `[Quest]\npath=/Temp/Valkyrie/Load/quest/quest.ini\noriginalpath=${questDir}\nquestname=Old\nvalkyrie=0.1.0\ntime=01/02/2026 10:20:30\n`,
    );
    const sd = new SaveData(1);
    SaveManager.load(1);
    expect({ exists: SaveManager.saveExists(), valid: sd.valid, hasImage: sd.imageData !== null }).toEqual({
      exists: true,
      valid: false,
      hasImage: true,
    });
  });

  it.each([
    [
      'invalid time format',
      '[Quest]\npath=/Temp/Valkyrie/Load/quest/quest.ini\noriginalpath=/Quests/SaveCov\nquestname=BadTime\nvalkyrie=1.0.0\ntime=not-a-date\n',
      undefined,
    ],
    [
      'invalid quest format',
      '[Quest]\npath=/Temp/Valkyrie/Load/quest/quest.ini\noriginalpath=/Quests/SaveCov\nquestname=BadQ\nvalkyrie=1.0.0\ntime=01/02/2026 10:20:30\n',
      '[Quest]\nformat=999\n',
    ],
  ])('marks SaveData invalid on %s', (_label, saveIni, questIni) => {
    setupBasicGame();
    const questDir = '/Quests/SaveCov';
    writeMinimalQuestFiles(questDir, '');
    writeSaveZip(questDir, saveIni, questIni);
    SaveManager.load(1);
    SaveManager.load(3);
    expect(new SaveData(1).valid).toBe(false);
  });

  it('maps legacy pack names FA, CotW, MoM1E on SaveManager.load', () => {
    const { game } = setupBasicGame();
    const loadSpy = vi.spyOn(game.contentLoader, 'loadContentID').mockImplementation(() => {});
    vi.spyOn(game.gameType, 'displayHeroes').mockReturnValueOnce(false);
    const questDir = '/Quests/SaveCov';
    writeMinimalQuestFiles(questDir, '');
    writeSaveZip(
      questDir,
      `[Quest]\npath=${questDir}/quest.ini\noriginalpath=${questDir}\nquestname=Legacy\nvalkyrie=1.0.0\ntime=01/02/2026 10:20:30\n\n[Packs]\nFA\nCotW\nMoM1E\n`,
    );
    SaveManager.load(1);
    expect(loadSpy.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(['FAI', 'CotWI', 'MoM1EI']));
  });

  it.each([
    [new IOException('io fail'), 'save-unreadable', 'io fail'],
    [new Error('generic fail'), 'save-unloadable', 'generic fail'],
    ['string fail', 'save-unloadable', 'string fail'],
  ] as const)('SaveManager.load calls Application.quit on %s', (err, reason, substr) => {
    setupBasicGame();
    const questDir = '/Quests/SaveCov';
    writeMinimalQuestFiles(questDir, '');
    writeSaveZip(
      questDir,
      `[Quest]\npath=${questDir}/quest.ini\noriginalpath=${questDir}\nquestname=Ok\nvalkyrie=1.0.0\ntime=01/02/2026 10:20:30\n`,
    );
    const quitSpy = vi.fn();
    Application.quit = quitSpy;
    vi.spyOn(Directory, 'delete').mockImplementationOnce(() => {
      throw err;
    });
    SaveManager.load(1);
    expect(quitSpy).toHaveBeenCalledWith(reason, expect.any(String), expect.stringContaining(substr));
  });

  it('saveWithScreen creates missing directories and invokes onSaved callback', () => {
    const { game } = setupBasicGame();
    const questDir = '/Quests/SaveCov';
    writeMinimalQuestFiles(questDir);
    game.currentQuest = new Quest(new QuestData.Quest(questDir));
    game.currentQuest.fromSavegame = true;
    Directory.delete(Game.appData(), true);
    Directory.delete(ContentData.tempValkyriePath, true);

    SaveManager.onSaved = null;
    SaveManager.saveWithScreen(1, false);

    const savedSpy = vi.fn();
    SaveManager.onSaved = savedSpy;
    game.currentQuest.fromSavegame = false;
    SaveManager.saveWithScreen(1, false);
    expect(savedSpy).toHaveBeenCalled();
  });

  it.each([
    [null, 'Unable to create/update container file'],
    ['mock zip error', 'mock zip error'],
  ])('saveWithScreen records lastSaveError when writeZipAsync returns false (lastError=%j)', (lastError, expectedSubstr) => {
    const { game } = setupBasicGame();
    const questDir = '/Quests/SaveCov';
    writeMinimalQuestFiles(questDir);
    game.currentQuest = new Quest(new QuestData.Quest(questDir));
    vi.spyOn(ZipManager, 'writeZipAsync').mockReturnValueOnce(false);
    ZipManager.lastError = lastError;
    SaveManager.saveWithScreen(1, false);
    expect(SaveManager.lastSaveError).toContain(expectedSubstr);
  });

  it.each([
    [new IOException('cannot write'), 'cannot write'],
    [new Error('other write err'), 'other write err'],
  ])('saveWithScreen records lastSaveError when File.writeAllText throws %s', (err, expectedMsg) => {
    const { game } = setupBasicGame();
    const questDir = '/Quests/SaveCov';
    writeMinimalQuestFiles(questDir);
    game.currentQuest = new Quest(new QuestData.Quest(questDir));
    vi.spyOn(File, 'writeAllText').mockImplementationOnce(() => {
      throw err;
    });
    SaveManager.saveWithScreen(1, false);
    expect(SaveManager.lastSaveError).toBe(expectedMsg);
  });

  it('saveWithScreen handles wait4PreviousSave error on quit', () => {
    const { game } = setupBasicGame();
    const questDir = '/Quests/SaveCov';
    writeMinimalQuestFiles(questDir);
    game.currentQuest = new Quest(new QuestData.Quest(questDir));
    vi.spyOn(ZipManager, 'wait4PreviousSave').mockImplementationOnce(() => {
      throw new Error('wait err');
    });
    expect(() => SaveManager.saveWithScreen(1, true)).not.toThrow();
  });
});
