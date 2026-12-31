// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/Scripts/Content/QuestData.cs
// The nested classes (QuestData.Tile, QuestData.Event...) are split under Content/questData/ and re-exposed as
// static members and types of QuestData, so ported code reads as in C#.
import { Game } from '../Game.ts';
import { Application } from '../platform/Application.ts';
import { NewLine, dictAdd, isNullOrEmpty } from '../platform/CSharp.ts';
import { Path } from '../platform/SystemIO.ts';
import { IniRead, type IniData } from '../ValkyrieTools/IniRead.ts';
import { ValkyrieDebug } from '../ValkyrieTools/ValkyrieDebug.ts';
import { ActivationData } from './ContentTypes.ts';
import { DictionaryI18n } from './DictionaryI18n.ts';
import { LocalizationRead } from './LocalizationRead.ts';
import { QuestComponent } from './questData/QuestComponent.ts';
import { Event } from './questData/Event.ts';
import { Door, Tile, Token, UI } from './questData/BoardComponents.ts';
import { MPlace, Puzzle, Spawn } from './questData/EncounterComponents.ts';
import { Activation, CustomMonster, QItem } from './questData/MonsterAndItemComponents.ts';
import { QuestData_Quest, QuestLoaderContext } from './questData/QuestManifest.ts';


// Class to manage all static data for the current quest
// Valkyrie: QuestData.cs QuestData
export class QuestData {
  static readonly QuestComponent = QuestComponent;
  static readonly Event = Event;
  static readonly Tile = Tile;
  static readonly Door = Door;
  static readonly Token = Token;
  static readonly UI = UI;
  static readonly Spawn = Spawn;
  static readonly MPlace = MPlace;
  static readonly Puzzle = Puzzle;
  static readonly CustomMonster = CustomMonster;
  static readonly Activation = Activation;
  static readonly QItem = QItem;
  static readonly QuestLoaderContext = QuestLoaderContext;
  static readonly Quest = QuestData_Quest;

  // All components in the quest
  components = new Map<string, QuestComponent>();

  // Custom activations
  questActivations = new Map<string, ActivationData>();

  // List of ini files containing quest data
  private iniFiles: string[] = [];
  // List of localization files containing quest texts
  private localizationFiles: string[] = [];

  // Location of the quest.ini file
  questPath = '';

  // Dictionary of items to rename on reading
  rename = new Map<string, string>();

  // Data from 'Quest' section
  quest: QuestData_Quest = null as unknown as QuestData_Quest;

  private game: Game = null as unknown as Game;

  /** QuestData(QuestData.Quest q) loads from a quest loader entry; QuestData(string path) from a quest.ini path. */
  // Valkyrie: QuestData.cs QuestData.QuestData
  constructor(source: QuestData_Quest | string) {
    if (typeof source === 'string') {
      this.questPath = source;
    } else {
      this.questPath = source.path + Path.DirectorySeparatorChar + 'quest.ini';
    }
    this.loadQuestData();
  }

  // Populate data
  // Valkyrie: QuestData.cs QuestData.LoadQuestData
  loadQuestData(): void {
    ValkyrieDebug.log('Loading quest from: "' + this.questPath + '"' + NewLine);
    this.game = Game.get();

    this.components = new Map();
    this.questActivations = new Map();

    // Read the main quest file
    let questIniData: IniData | null = IniRead.readFromIni(this.questPath);
    // Failure to read quest is fatal
    if (questIniData === null) {
      ValkyrieDebug.log('Failed to load quest from: "' + this.questPath + '"');
      Application.quit('quest-unreadable', this.questPath, 'Failed to load quest from: "' + this.questPath + '"');
    }

    // List of data files
    this.iniFiles = [];
    this.localizationFiles = [];
    // The main data file is included
    this.iniFiles.push('quest.ini');

    // Quest is a special component, must be in quest.ini
    if (questIniData!.get('Quest') === null) {
      ValkyrieDebug.log('Error: Quest section missing from quest.ini');
      return;
    }
    this.quest = new QuestData_Quest('', questIniData!.get('Quest')!);

    // Find others (no addition files is not fatal)
    const questData = questIniData!.get('QuestData');
    if (questData !== null) {
      for (const file of questData.keys()) {
        if (file !== null && file.length > 0) {
          // path is relative to the main file (absolute not supported)
          this.iniFiles.push(file);
        }
      }
    } else {
      ValkyrieDebug.log('No QuestData extra files');
    }

    // Find Localization texts
    const questText = questIniData!.get('QuestText');
    if (questText !== null) {
      for (const file of questText.keys()) {
        if (file !== null && file.length > 0) {
          // path is relative to the main file (absolute not supported)
          this.localizationFiles.push(Path.getDirectoryName(this.questPath) + Path.DirectorySeparatorChar + file);
        }
      }
    } else {
      ValkyrieDebug.log('No QuestText extra files');
    }

    // Reset scenario dict
    const qstDict = new DictionaryI18n(this.game.currentLang);
    if (!isNullOrEmpty(this.game.fallbackLang)) {
      qstDict.addRequiredLanguage(this.game.fallbackLang);
    }
    for (const file of this.localizationFiles) {
      qstDict.addDataFromFile(file);
    }
    LocalizationRead.removeDictionary('qst');
    LocalizationRead.addDictionary('qst', qstDict);

    for (const f of this.iniFiles) {
      const fullPath = Path.combine(Path.getDirectoryName(this.questPath) as string, f);
      // Read each file
      questIniData = IniRead.readFromIni(fullPath);
      // Failure to read a file is fatal
      if (questIniData === null) {
        ValkyrieDebug.log('Unable to read quest file: "' + fullPath + '"');
        Application.quit('quest-file-unreadable', fullPath, 'Unable to read quest file: "' + fullPath + '"');
      }

      this.rename = new Map();
      // Loop through all ini sections
      for (const [sectionName, section] of questIniData!.data) {
        // Add the section to our quest data
        this.addData(sectionName, section, f);
      }

      // Update all references to this component
      for (const qc of this.components.values()) {
        for (const [oldName, newName] of this.rename) {
          qc.changeReference(oldName, newName);
          LocalizationRead.dicts.get('qst')!.renamePrefix(oldName + '.', newName + '.');
        }
      }
    }
  }

  // Add a section from an ini file to the quest data.  Duplicates are not allowed
  // Valkyrie: QuestData.cs QuestData.AddData
  private addData(name: string, content: Map<string, string>, source: string): void {
    // Fatal error on duplicates
    if (this.components.has(name)) {
      ValkyrieDebug.log('Duplicate component in quest: ' + name);
      Application.quit('duplicate-component', name, 'Duplicate component in quest: ' + name);
    }

    // Check for known types and create
    if (name.indexOf(Tile.type) === 0) {
      dictAdd(this.components, name, new Tile(name, content, source));
    }
    if (name.indexOf(Door.type) === 0) {
      dictAdd(this.components, name, new Door(name, content, this.game, source));
    }
    if (name.indexOf(Token.type) === 0) {
      dictAdd(this.components, name, new Token(name, content, this.game, source));
    }
    if (name.indexOf(UI.type) === 0) {
      dictAdd(this.components, name, new UI(name, content, this.game, source));
    }
    if (name.indexOf(Event.type) === 0) {
      dictAdd(this.components, name, new Event(name, content, source, this.quest.format));
    }
    if (name.indexOf(Spawn.type) === 0) {
      dictAdd(this.components, name, new Spawn(name, content, this.game, source));
    }
    if (name.indexOf(MPlace.type) === 0) {
      dictAdd(this.components, name, new MPlace(name, content, source));
    }
    if (name.indexOf(QItem.type) === 0) {
      dictAdd(this.components, name, new QItem(name, content, source));
    }
    // Depreciated (format 3)
    if (name.indexOf('StartingItem') === 0) {
      const fixedName = 'QItem' + name.substring('StartingItem'.length);
      dictAdd(this.components, fixedName, new QItem(fixedName, content, source));
    }
    if (name.indexOf(Puzzle.type) === 0) {
      dictAdd(this.components, name, new Puzzle(name, content, source));
    }
    if (name.indexOf(CustomMonster.type) === 0) {
      dictAdd(this.components, name, new CustomMonster(name, content, source));
    }
    if (name.indexOf(Activation.type) === 0) {
      dictAdd(this.components, name, new Activation(name, content, source));
    }
    // If not known ignore
  }
}

type _QuestComponent = QuestComponent;
type _Event = Event;
type _Tile = Tile;
type _Door = Door;
type _Token = Token;
type _UI = UI;
type _Spawn = Spawn;
type _MPlace = MPlace;
type _Puzzle = Puzzle;
type _CustomMonster = CustomMonster;
type _Activation = Activation;
type _QItem = QItem;
type _QuestLoaderContext = QuestLoaderContext;
type _Quest = QuestData_Quest;

export declare namespace QuestData {
  type QuestComponent = _QuestComponent;
  type Event = _Event;
  type Tile = _Tile;
  type Door = _Door;
  type Token = _Token;
  type UI = _UI;
  type Spawn = _Spawn;
  type MPlace = _MPlace;
  type Puzzle = _Puzzle;
  type CustomMonster = _CustomMonster;
  type Activation = _Activation;
  type QItem = _QItem;
  type QuestLoaderContext = _QuestLoaderContext;
  type Quest = _Quest;
}
