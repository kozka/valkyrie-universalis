// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/Scripts/Quest/Quest.cs
// Board components keep the state Unity's objects would hold (platform/GameObject.ts) and hand them to the app through
// game.ui; the quest UI elements are laid out by the app from their QuestData.UI. Nested C# classes are module classes
// exposed as static members, as in QuestData.ts; BoardComponent and LogEntry have their own modules (porting rules).
import { ContentData } from '../Content/ContentData.ts';
import {
  ActivationData,
  AudioData,
  HeroData,
  ImageData,
  ItemData,
  MonsterData,
  SkillData,
  TileSideData,
  TokenData,
} from '../Content/ContentTypes.ts';
import { QuestData } from '../Content/QuestData.ts';
import { StringKey } from '../Content/StringKey.ts';
import { Game } from '../Game.ts';
import { Application } from '../platform/Application.ts';
import { Color } from '../platform/Color.ts';
import {
  NewLine,
  boolToString,
  boolTryParse,
  dateTimeToString,
  dictAdd,
  dictGet,
  floatToString,
  floatTryParse,
  intTryParse,
  isNullOrEmpty,
  listGet,
  replace,
  split,
  substring,
} from '../platform/CSharp.ts';
import { GameObject } from '../platform/GameObject.ts';
import { Mathf } from '../platform/Mathf.ts';
import { Random } from '../platform/Random.ts';
import { Stack } from '../platform/Stack.ts';
import { File, Path } from '../platform/SystemIO.ts';
import type { Texture2D } from '../platform/Texture2D.ts';
import { Vector2 } from '../platform/Vector2.ts';
import { Vector3 } from '../platform/Vector3.ts';
import { SaveManager } from '../SaveManager.ts';
import { ColorUtil } from '../UI/ColorUtil.ts';
import { ValkyrieConstants } from '../ValkyrieConstants.ts';
import { IniData, IniRead } from '../ValkyrieTools/IniRead.ts';
import { ValkyrieDebug } from '../ValkyrieTools/ValkyrieDebug.ts';
import { BoardComponent } from './BoardComponent.ts';
import { EventManager } from './EventManager.ts';
import { LogEntry } from './LogEntry.ts';
import { NextStageButton } from './NextStageButton.ts';
import type { Puzzle } from './Puzzle.ts';
import { PuzzleCode } from './PuzzleCode.ts';
import { PuzzleImage } from './PuzzleImage.ts';
import { PuzzleSlide } from './PuzzleSlide.ts';
import { PuzzleTower } from './PuzzleTower.ts';
import { QuestActivation, QuestMonster } from './QuestMonster.ts';
import { QuestLog } from './QuestLog.ts';
import { ShopInterface } from './ShopInterface.ts';
import { VarManager } from './VarManager.ts';

// Valkyrie: Quest.cs Quest.MoMPhase
const MoMPhase = {
  investigator: 0,
  mythos: 1,
  monsters: 2,
  horror: 3,
} as const;
type MoMPhase = number;

const MAX_PARTS = Number.MAX_SAFE_INTEGER;

import { ActivationInstance, Hero, Monster } from './quest/ActorInstances.ts';
import { Door, Tile, Token, UI, destroy } from './quest/BoardInstances.ts';
import { findLocalisedMultimediaFile } from './quest/multimediaFile.ts';


type _Tile = Tile;
type _Token = Token;
type _UI = UI;
type _Door = Door;
type _BoardComponent = BoardComponent;
type _Hero = Hero;
type _Monster = Monster;
type _ActivationInstance = ActivationInstance;
type _LogEntry = LogEntry;

// Class to manage all data for the current quest
// Valkyrie: Quest.cs Quest
export class Quest {
  static readonly Tile = Tile;
  static readonly Token = Token;
  static readonly UI = UI;
  static readonly Door = Door;
  static readonly BoardComponent = BoardComponent;
  static readonly Hero = Hero;
  static readonly Monster = Monster;
  static readonly MoMPhase = MoMPhase;
  static readonly LogEntry = LogEntry;

  /** QuestData */
  qd: QuestData = null as unknown as QuestData;

  /** Current Quest Path */
  questPath = '';

  /** Original Quest Path (required for quest within a quest) */
  originalPath = '';

  /** components on the board (tiles, tokens, doors) */
  boardItems: Map<string, BoardComponent> = null as unknown as Map<string, BoardComponent>;

  /**
   * list of components on the board (tiles, tokens, doors) in the right order for savegames
   * we need to use an ordered list of board item, to preserve items stacking order, Dictionary do not preserve order
   */
  ordered_boardItems: string[] = null as unknown as string[];

  /** vars for the quest */
  vars: VarManager = null as unknown as VarManager;

  // A list of items that have been given to the investigators
  items: Set<string> = null as unknown as Set<string>;

  // Dictionary of shops and items
  shops: Map<string, string[]> = null as unknown as Map<string, string[]>;

  // The open shop
  activeShop = '';

  // Dictionary of picked items
  itemSelect: Map<string, string> = null as unknown as Map<string, string>;

  // Dictionary item inspect events
  itemInspect: Map<string, string> = null as unknown as Map<string, string>;

  // A dictionary of heros that have been selected in events
  heroSelection: Map<string, Hero[]> = null as unknown as Map<string, Hero[]>;

  // A dictionary of puzzle state
  puzzle: Map<string, Puzzle> = null as unknown as Map<string, Puzzle>;

  // A count of successes from events
  eventQuota: Map<string, number> = null as unknown as Map<string, number>;

  // Event manager handles the events
  eManager: EventManager = null as unknown as EventManager;

  /** List of heros and their status */
  heroes: Hero[] = null as unknown as Hero[];

  /** List of active monsters and their status */
  monsters: Monster[] = null as unknown as Monster[];

  // Stack of saved game state for undo (C#: undo, renamed because the Undo method becomes undo in camelCase)
  undoStack: Stack<string> = null as unknown as Stack<string>;

  // Event Log
  log: QuestLog = null as unknown as QuestLog;

  // Event list
  eventList: string[] = null as unknown as string[];

  // Dictionary of picked monster types
  monsterSelect: Map<string, string> = null as unknown as Map<string, string>;

  // game state variables
  phase: MoMPhase = MoMPhase.investigator;

  // This is true when the quest is finished
  questHasEnded = false;

  // This is true once heros are selected and the quest is started
  heroesSelected = false;

  // This is true once the first tile has been displayed
  firstTileDisplayed = false;

  // This is true once the first autoSave has been done
  firstAutoSaveDone = false;

  // This is true if the game is loaded from a savegame
  fromSavegame = false;

  // Quest start time (or load time)
  start_time: Date = new Date();

  // Quest gameplay duration
  duration = 0;

  // Default music will be played when you start the quest
  defaultMusicOn = false;

  // A list of music if custom music has been selected - used for save games
  music: string[] = [];

  // Reference back to the game object
  game: Game = null as unknown as Game;

  /**
   * Find and return audio or picture file for localization. Use only for scenarios.
   * name is the path from the scenario root folder to the file, as in the .ini; source is the scenario root folder.
   * Without currentLang, fallbackLang and editMode it reads them from the current Game, as the 2-argument C# overload does.
   */
  // Valkyrie: Quest.cs Quest.FindLocalisedMultimediaFile
  static findLocalisedMultimediaFile(
    name: string,
    source: string,
    currentLang?: string,
    fallbackLang?: string | null,
    editMode?: boolean,
  ): string {
    return findLocalisedMultimediaFile(name, source, currentLang, fallbackLang, editMode);
  }

  /**
   * Quest(q) starts a quest from quest data; Quest(save) and Quest(saveData) load one from save data, as undo does.
   */
  // Valkyrie: Quest.cs Quest.Quest
  constructor(source: QuestData.Quest | string | IniData) {
    if (typeof source === 'string') {
      this.loadQuest(IniRead.readFromString(source));
      return;
    }
    if (source instanceof IniData) {
      this.loadQuest(source);
      return;
    }
    const q = source;
    this.game = Game.get();

    // This happens anyway but we need it to be here before the following code is executed
    this.game.currentQuest = this;

    // Static data from the quest file
    this.qd = new QuestData(q);
    this.questPath = Path.getDirectoryName(this.qd.questPath)!;
    this.originalPath = Path.getDirectoryName(this.qd.questPath)!;

    // Initialise data
    this.boardItems = new Map();
    this.ordered_boardItems = [];
    this.vars = new VarManager();
    this.items = new Set();
    this.shops = new Map();
    this.itemSelect = new Map();
    this.itemInspect = new Map();
    this.monsters = [];
    this.heroSelection = new Map();
    this.puzzle = new Map();
    this.eventQuota = new Map();
    this.undoStack = new Stack();
    this.log = new QuestLog();
    this.eventList = [];
    this.monsterSelect = new Map();

    this.start_time = new Date();
    this.duration = 0;
    this.defaultMusicOn = q.defaultMusicOn;

    this.generateItemSelection();
    this.eManager = new EventManager();

    // Populate null hero list, these can then be selected as hero types
    this.heroes = [];
    for (let i = 1; i <= this.qd.quest.maxHero; i++) {
      this.heroes.push(new Hero(null, i));
    }

    // Set quest vars for selected expansions
    const packs = this.game.cd.getLoadedPackIDs();
    for (const s of packs) {
      if (s.length > 0) {
        this.vars.setValue('#' + s, 1);
      }
    }

    // Depreciated support for quest formats < 6
    if (packs.includes('MoM1ET') && packs.includes('MoM1EI') && packs.includes('MoM1EM')) {
      this.vars.setValue('#MoM1E', 1);
    }

    if (packs.includes('CotWT') && packs.includes('CotWI') && packs.includes('CotWM')) {
      this.vars.setValue('#CotW', 1);
    }

    if (packs.includes('FAT') && packs.includes('FAI') && packs.includes('FAM')) {
      this.vars.setValue('#FA', 1);
    }

    this.vars.setValue('#round', 1);
  }

  // Valkyrie: Quest.cs Quest.GenerateItemSelection
  generateItemSelection(): void {
    // Clear shops
    this.shops = new Map();

    // Clear item matches
    this.itemSelect = new Map();

    // Determine fame level
    let fame = 1;
    if (this.vars.getValue('$%fame') >= this.vars.getValue('$%famenoteworthy')) fame = 2;
    if (this.vars.getValue('$%fame') >= this.vars.getValue('$%fameimpressive')) fame = 3;
    if (this.vars.getValue('$%fame') >= this.vars.getValue('$%famecelebrated')) fame = 4;
    if (this.vars.getValue('$%fame') >= this.vars.getValue('$%fameheroic')) fame = 5;
    if (this.vars.getValue('$%fame') >= this.vars.getValue('$%famelegendary')) fame = 6;

    // Determine monster types
    let progress = false;
    let force = false;
    let done = false;
    while (!done) {
      progress = false;
      for (const [, value] of this.qd.components) {
        if (value instanceof QuestData.QItem) {
          progress = this.attemptItemMatch(value, fame, force) || progress;
          if (progress && force) force = false;
        }
      }

      if (!progress && !force) {
        force = true;
      } else if (!progress && force) {
        done = true;
      }
    }

    this.vars.setValue('$restock', 0);
  }

  // Valkyrie: Quest.cs Quest.AttemptItemMatch
  attemptItemMatch(qItem: QuestData.QItem, fame: number, force = true): boolean {
    if (this.itemSelect.has(qItem.sectionName)) {
      return false;
    }

    if (qItem.traitpool.length + qItem.traits.length === 0) {
      for (const t of qItem.itemName) {
        if (this.itemSelect.has(t)) {
          dictAdd(this.itemSelect, qItem.sectionName, this.itemSelect.get(t)!);
          return true;
        }

        if (t.indexOf('QItem') === 0) {
          return false;
        }
        // Item type might exist in content packs
        else if (this.game.cd.containsKey(ItemData, t)) {
          dictAdd(this.itemSelect, qItem.sectionName, t);
          return true;
        }
      }
    } else {
      // List of exclusions
      const exclude: string[] = [];
      for (const t of qItem.itemName) {
        if (this.itemSelect.has(t)) {
          exclude.push(this.itemSelect.get(t)!);
        } else if (t.indexOf('QItem') === 0 && !force) {
          return false;
        } else {
          exclude.push(t);
        }
      }

      // add user inventory in exclude list
      exclude.push(...this.items);

      // we don't want duplicate in the shop
      exclude.push(...this.itemSelect.values());

      // Start a list of matches
      const list: string[] = [];
      for (const [key, value] of this.game.cd.getAll(ItemData)) {
        let next = false;

        for (const t of qItem.traits) {
          // Does the item have this trait?
          if (!value.containsTrait(t)) {
            // Trait missing, exclude monster
            next = true;
          }
        }

        if (next) continue;

        for (const t of exclude) {
          if (t === key) next = true;
        }

        if (next) continue;

        if (value.minFame > 0) {
          if (value.minFame > fame) continue;
          if (value.maxFame < fame) continue;
        }

        // Must have one of these traits
        let oneFound = qItem.traitpool.length === 0;
        for (const t of qItem.traitpool) {
          // Does the item have this trait?
          if (value.containsTrait(t)) {
            oneFound = true;
          }
        }

        // item has all traits
        if (oneFound) {
          list.push(key);
        }
      }

      if (list.length === 0) {
        this.game.currentQuest!.log.add(new LogEntry('Warning: Unable to find an item for QItem: ' + qItem.sectionName, true));
        return false;
      }

      // Pick item at random from candidates
      dictAdd(this.itemSelect, qItem.sectionName, listGet(list, Random.range(0, list.length)));
      return true;
    }

    return false;
  }

  // Valkyrie: Quest.cs Quest.RuntimeMonsterSelection
  runtimeMonsterSelection(spawn_name: string): boolean {
    // Determine monster types
    if (this.qd.components.has(spawn_name)) {
      const component = this.qd.components.get(spawn_name);
      return this.attemptMonsterMatch((component instanceof QuestData.Spawn ? component : null) as QuestData.Spawn);
    } else {
      return false;
    }
  }

  // Valkyrie: Quest.cs Quest.AttemptMonsterMatch
  attemptMonsterMatch(spawn: QuestData.Spawn, force = true): boolean {
    const game = this.game;
    if (this.monsterSelect.has(spawn.sectionName)) {
      return true;
    }

    if (spawn.mTraitsPool.length + spawn.mTraitsRequired.length === 0) {
      for (const t of spawn.mTypes) {
        if (this.monsterSelect.has(t)) {
          dictAdd(this.monsterSelect, spawn.sectionName, this.monsterSelect.get(t)!);
          return true;
        }

        if (t.indexOf('Spawn') === 0) {
          return false;
        }

        let monster = t;
        if (monster.indexOf('Monster') !== 0 && monster.indexOf('CustomMonster') !== 0) {
          monster = 'Monster' + monster;
        }

        // Monster type might be a unique for this quest
        if (game.currentQuest!.qd.components.has(monster)) {
          dictAdd(this.monsterSelect, spawn.sectionName, monster);
          return true;
        }
        // Monster type might exist in content packs, 'Monster' is optional
        else if (game.cd.containsKey(MonsterData, monster)) {
          dictAdd(this.monsterSelect, spawn.sectionName, monster);
          return true;
        }
      }
    } else {
      // List of exclusions
      const exclude: string[] = [];
      for (const t of spawn.mTypes) {
        if (this.monsterSelect.has(t)) {
          exclude.push(this.monsterSelect.get(t)!);
        } else if (t.indexOf('Spawn') === 0 && !force) {
          return false;
        } else {
          exclude.push(t);
        }
      }

      if (game.gameType.typeName() === 'D2E') {
        // monster already selected
        for (const [, value] of this.monsterSelect) {
          if (!exclude.includes(value)) {
            exclude.push(value);
          }
        }

        // monster already present in the board
        for (const entry of this.monsters) {
          if (!exclude.includes(entry.monsterData.sectionName)) {
            exclude.push(entry.monsterData.sectionName);
          }
        }
      }

      // Start a list of matches
      const list: string[] = [];
      for (const [key, value] of game.cd.getAll(MonsterData)) {
        let allFound = true;
        for (const t of spawn.mTraitsRequired) {
          // Does the monster have this trait?
          if (!value.containsTrait(t)) {
            // Trait missing, exclude monster
            allFound = false;
          }
        }

        // Must have one of these traits
        let oneFound = spawn.mTraitsPool.length === 0;
        for (const t of spawn.mTraitsPool) {
          // Does the monster have this trait?
          if (value.containsTrait(t)) {
            oneFound = true;
          }
        }

        let excludeBool = false;
        for (const t of exclude) {
          if (t === key) excludeBool = true;
        }

        // Monster has all traits
        if (allFound && oneFound && !excludeBool) {
          list.push(key);
        }
      }

      for (const [key, value] of game.currentQuest!.qd.components) {
        if (!(value instanceof QuestData.CustomMonster)) continue;
        const cm = value;

        let traits = cm.traits;
        // Check for content data monster defined as base
        const baseMonster = game.cd.tryGet(MonsterData, cm.baseMonster);
        if (baseMonster !== undefined) {
          if (traits.length === 0) {
            traits = baseMonster.traits;
          }
        }

        let allFound = true;
        for (const t of spawn.mTraitsRequired) {
          // Does the monster have this trait?
          if (!Quest.inArray(traits, t)) {
            // Trait missing, exclude monster
            allFound = false;
          }
        }

        // Must have one of these traits
        let oneFound = spawn.mTraitsPool.length === 0;
        for (const t of spawn.mTraitsPool) {
          // Does the monster have this trait?
          if (Quest.inArray(traits, t)) {
            oneFound = true;
          }
        }

        let excludeBool = false;
        for (const t of exclude) {
          if (t === key) excludeBool = true;
        }

        // Monster has all traits
        if (allFound && oneFound && !excludeBool) {
          list.push(key);
        }
      }

      if (list.length === 0) {
        ValkyrieDebug.log('Error: Unable to find monster of traits specified in event: ' + spawn.sectionName);
        game.currentQuest!.log.add(new LogEntry('Error: Unable to find monster of traits specified in spawn event: ' + spawn.sectionName, true));
        return false;
      }

      // Pick monster at random from candidates
      dictAdd(this.monsterSelect, spawn.sectionName, listGet(list, Random.range(0, list.length)));
      return true;
    }

    return false;
  }

  // Valkyrie: Quest.cs Quest.InArray
  static inArray(array: string[], item: string): boolean {
    for (const s of array) {
      if (s === item) return true;
    }

    return false;
  }

  // Valkyrie: Quest.cs Quest.ChangeQuest
  changeQuest(path: string): void {
    const game = Game.get();

    // Clean up everything marked as 'board'
    // (Valkyrie keeps the QuestUICanvas panel, which the app recreates as needed; see issue #820)
    game.ui.destroyTag(Game.BOARD);

    game.tokenBoard.tc = [];

    this.phase = MoMPhase.investigator;
    game.cc.position = new Vector3(0, 0, -8);

    game.cc.minLimit = false;
    game.cc.maxLimit = false;

    // Set static quest data
    if (path.startsWith('\\') || path.startsWith('/')) {
      path = substring(path, 1, path.length - 1);
    }

    let questToTransition = game.currentQuest!.originalPath + Path.DirectorySeparatorChar + path;
    if (game.currentQuest!.fromSavegame) {
      questToTransition = ContentData.valkyrieLoadQuestPath + Path.DirectorySeparatorChar + path;
    }

    this.qd = new QuestData(questToTransition);
    // set questPath but do not set original path, as we are loading from within a quest here.
    this.questPath = Path.getDirectoryName(this.qd.questPath)!;

    this.vars.trimQuest();

    this.undoStack = new Stack();

    // Initialise data
    this.boardItems = new Map();
    this.ordered_boardItems = [];
    this.monsters = [];
    this.heroSelection = new Map();
    this.puzzle = new Map();
    this.eventQuota = new Map();
    this.undoStack = new Stack();
    this.monsterSelect = new Map();
    this.itemSelect = new Map();
    this.itemInspect = new Map();
    this.shops = new Map();
    this.activeShop = '';

    this.generateItemSelection();
    const started = this.eManager.started;
    this.eManager = new EventManager();
    // Not in Valkyrie: a test from the editor keeps the events of the quests it went through (EventManager.started)
    for (const s of started) this.eManager.started.push(s);

    // Set quest vars for selected expansions
    for (const s of game.cd.getLoadedPackIDs()) {
      if (s.length > 0) {
        this.vars.setValue('#' + s, 1);
      }
    }

    this.vars.setValue('#round', 1);

    // Set quest flag based on hero count
    let heroCount = 0;
    for (const h of this.heroes) {
      h.activated = false;
      h.defeated = false;
      h.selected = false;
      if (h.heroData !== null) {
        heroCount++;
        // Create variable to value 1 for each selected Hero and Class
        game.currentQuest!.vars.setValue('#' + h.heroData.sectionName, 1);
        if (!isNullOrEmpty(h.className)) {
          game.currentQuest!.vars.setValue('#' + h.className, 1);
        }
      }
    }

    game.currentQuest!.vars.setValue('#heroes', heroCount);

    const music: string[] = [];
    for (const ad of game.cd.values(AudioData)) {
      if (ad.containsTrait('quest')) music.push(ad.file);
    }

    game.audioControl.playDefaultQuestMusic(music);

    // Update the screen
    game.monsterCanvas.updateList();
    game.heroCanvas.updateStatus();

    // when starting a new quest, reset round countroller
    game.roundControl.reset();

    // Start round events
    this.eManager.eventTriggerType('StartRound', false);
    // Start the quest (top of stack)
    this.eManager.eventTriggerType('EventStart', false);
    this.eManager.triggerEvent();
    SaveManager.save(0);
  }

  // Read save data
  // Valkyrie: Quest.cs Quest.LoadQuest
  loadQuest(saveData: IniData): void {
    const game = Game.get();
    this.game = game;

    this.fromSavegame = true;

    // Set static quest data
    this.qd = new QuestData(saveData.get('Quest', 'path'));

    // This happens anyway but we need it to be here before the following code is executed (also needed for loading saves)
    game.currentQuest = this;

    // Get state
    this.heroesSelected = boolTryParse(saveData.get('Quest', 'heroesSelected')).value;
    const horror = boolTryParse(saveData.get('Quest', 'horror')).value;
    if (horror) {
      this.phase = MoMPhase.horror;
    }

    // Set camera
    const camx = floatTryParse(saveData.get('Quest', 'camx'), true).value;
    const camy = floatTryParse(saveData.get('Quest', 'camy'), true).value;
    const camz = floatTryParse(saveData.get('Quest', 'camz'), true).value;
    game.cc.position = new Vector3(camx, camy, camz);

    game.cc.minLimit = false;
    if (saveData.get('Quest', 'camxmin').length > 0) {
      game.cc.minLimit = true;
      game.cc.minPanX = intTryParse(saveData.get('Quest', 'camxmin')).value;
      game.cc.minPanY = intTryParse(saveData.get('Quest', 'camymin')).value;
    }

    game.cc.maxLimit = false;
    if (saveData.get('Quest', 'camxmax').length > 0) {
      game.cc.maxLimit = true;
      game.cc.maxPanX = intTryParse(saveData.get('Quest', 'camxmax')).value;
      game.cc.maxPanY = intTryParse(saveData.get('Quest', 'camymax')).value;
    }

    this.shops = new Map();
    const saveShops = saveData.get('Shops');
    if (saveShops !== null) {
      for (const [key, value] of saveShops) {
        const shopList: string[] = [];
        for (const s of split(value, [' '], MAX_PARTS, true)) {
          shopList.push(s);
        }

        dictAdd(this.shops, key, shopList);
      }
    }

    this.activeShop = '';
    const saveActiveShop = saveData.get('ActiveShop');
    if (saveActiveShop !== null) {
      for (const [key] of saveActiveShop) {
        this.activeShop = key;
      }
    }

    // Restore event log
    this.log = new QuestLog();
    for (const [key, value] of saveData.get('Log')!) {
      this.log.add(new LogEntry(key, value));
    }

    // Restore event list (do nothing if empty: '??' is here to avoid null exception)
    this.eventList = [];
    for (const [, value] of saveData.get('EventList') ?? new Map<string, string>()) {
      this.eventList.push(value);
    }

    // Set start time to now
    this.start_time = new Date();
    // get previous duration, if not present, we are using an old savegame so do not use the duration
    const duration = intTryParse(saveData.get('Quest', 'duration'));
    this.duration = duration.ok ? duration.value : -1;

    // A save without [Vars] throws here, as in C#
    const saveVars = saveData.get('Vars');
    this.vars = new VarManager(saveVars as Map<string, string>);

    const saveSelectItem = saveData.get('SelectItem');
    if (saveSelectItem === null) {
      // Support old saves
      this.itemSelect = new Map();
      this.generateItemSelection();
    } else {
      this.itemSelect = saveSelectItem;
    }

    this.itemInspect = saveData.get('ItemInspect') ?? new Map();

    // Set items
    this.items = new Set();
    for (const [key] of saveData.get('Items')!) {
      this.items.add(key);
    }

    this.originalPath = saveData.get('Quest', 'originalpath');
    this.questPath = saveData.get('Quest', 'path');

    // Support old saves
    this.monsterSelect = saveData.get('SelectMonster') ?? new Map();

    // Clear all tokens
    game.tokenBoard.clear();
    // Clean up everything marked as 'board'
    game.ui.destroyTag(Game.BOARD);

    // Repopulate items on the baord
    this.boardItems = new Map();
    this.ordered_boardItems = [];
    for (const [key] of saveData.get('Board')!) {
      let boardItem = key;
      if (boardItem[0] === '\\') {
        boardItem = boardItem.substring(1);
      }

      if (!this.qd.components.has(boardItem)) {
        ValkyrieDebug.log('Missing component:' + boardItem + 'Probably corrupted save');
      }

      if (boardItem.indexOf('Door') === 0) {
        dictAdd(this.boardItems, boardItem, new Door(dictGet(this.qd.components, boardItem) as QuestData.Door, game));
        this.ordered_boardItems.push(boardItem);
      }

      if (boardItem.indexOf('Token') === 0) {
        dictAdd(this.boardItems, boardItem, new Token(dictGet(this.qd.components, boardItem) as QuestData.Token, game));
        this.ordered_boardItems.push(boardItem);
      }

      if (boardItem.indexOf('Tile') === 0) {
        dictAdd(this.boardItems, boardItem, new Tile(dictGet(this.qd.components, boardItem) as QuestData.Tile, game));
        this.ordered_boardItems.push(boardItem);
      }

      if (boardItem.indexOf('UI') === 0) {
        dictAdd(this.boardItems, boardItem, new UI(dictGet(this.qd.components, boardItem) as QuestData.UI, game));
        this.ordered_boardItems.push(boardItem);
      }

      if (boardItem.indexOf('#shop') === 0) {
        dictAdd(this.boardItems, boardItem, new ShopInterface([], Game.get(), this.activeShop));
        this.ordered_boardItems.push(boardItem);
      }
    }

    // Clean undo stack (we don't save undo stack)
    // When performing undo this is replaced later
    this.undoStack = new Stack();

    // Fetch hero state
    this.heroes = [];
    this.monsters = [];
    let heroCount = 0;
    for (const [key, value] of saveData.data) {
      // Only real heroes contains key "type" in loaded dictionary
      if (key.indexOf('Hero') === 0 && key.indexOf('HeroSelection') !== 0 && value.has('type')) {
        heroCount++;
        this.heroes.push(new Hero(value));
      }
    }

    game.currentQuest!.vars.setValue('#heroes', heroCount);

    // Monsters must be after heros because some activations refer to heros
    for (const [key, value] of saveData.data) {
      if (key.indexOf('Monster') === 0) {
        this.monsters.push(new Monster(value));
      }
    }

    // Restore hero selections
    this.heroSelection = new Map();
    for (const [key, value] of saveData.get('HeroSelection')!) {
      // List of selected heroes
      const selectHeroes = split(value, [' '], MAX_PARTS, true);
      const heroList: Hero[] = [];

      for (const s of selectHeroes) {
        for (const h of this.heroes) {
          // Match hero id
          const id = intTryParse(s).value;
          if (id === h.id) {
            heroList.push(h);
          }
        }
      }

      // Add this selection
      dictAdd(this.heroSelection, key, heroList);
    }

    this.puzzle = new Map();
    for (const [key, value] of saveData.data) {
      if (key.indexOf('PuzzleSlide') === 0) {
        dictAdd(this.puzzle, substring(key, 'PuzzleSlide'.length, key.length - 'PuzzleSlide'.length), new PuzzleSlide(value));
      }

      if (key.indexOf('PuzzleCode') === 0) {
        dictAdd(this.puzzle, substring(key, 'PuzzleCode'.length, key.length - 'PuzzleCode'.length), new PuzzleCode(value));
      }

      if (key.indexOf('PuzzleImage') === 0) {
        dictAdd(this.puzzle, substring(key, 'PuzzleImage'.length, key.length - 'PuzzleImage'.length), new PuzzleImage(value));
      }

      if (key.indexOf('PuzzleTower') === 0) {
        dictAdd(this.puzzle, substring(key, 'PuzzleTower'.length, key.length - 'PuzzleTower'.length), new PuzzleTower(value));
      }
    }

    // Restore event quotas
    this.eventQuota = new Map();
    for (const [key, value] of saveData.get('EventQuota')!) {
      dictAdd(this.eventQuota, key, intTryParse(value).value);
    }

    this.eManager = new EventManager(saveData.get('EventManager'));

    // Update the screen
    game.stageUI = new NextStageButton();
    game.monsterCanvas.updateList();
    game.heroCanvas.updateStatus();

    const loadedDefaultOn = boolTryParse(saveData.get('Quest', 'defaultmusicon'));
    this.defaultMusicOn = !loadedDefaultOn.ok || loadedDefaultOn.value;
    // Start quest music
    game.playDefaultQuestMusic();
    const saveMusic = saveData.get('Music');
    if (saveMusic !== null) {
      const music = [...saveMusic.values()];
      const toPlay: string[] = [];
      for (const s of music) {
        const musicData = game.cd.tryGet(AudioData, s);
        if (musicData !== undefined) {
          toPlay.push(musicData.file);
        } else {
          toPlay.push(Quest.findLocalisedMultimediaFile(s, Path.getDirectoryName(this.qd.questPath)!));
        }
      }

      game.audioControl.playMusic(toPlay);
    }
  }

  // Save to the undo stack
  // This is called on user actions (such as defeated monsters, heros activated)
  // Valkyrie: Quest.cs Quest.Save
  save(): void {
    this.undoStack.push(this.toString(false));
  }

  // Load from the undo stack
  // Valkyrie: Quest.cs Quest.Undo
  undo(): void {
    // Nothing to undo
    if (this.undoStack.count === 0) return;
    // Load the old state.  This will also set game.CurrentQuest
    const currentLog = this.log;
    currentLog.add(new LogEntry('Notice: Undo', true));
    const oldQuest = new Quest(this.undoStack.pop());
    // Transfer the undo stack to the loaded state
    oldQuest.undoStack = this.undoStack;
    oldQuest.log = currentLog;
  }

  // This function adjusts morale.  We don't write directly so that NoMorale can be triggered
  // Delay is used if we can't raise the nomorale event at this point (need to recall this later)
  // Valkyrie: Quest.cs Quest.AdjustMorale
  adjustMorale(m: number, delay = false): void {
    const game = Game.get();

    let morale = Math.fround(this.vars.getValue('$%morale') + m);
    this.vars.setValue('$%morale', morale);

    // Test for no morale ending
    if (morale < 0) {
      morale = 0;
      game.moraleDisplay!.update();
      // Hold loss during activation
      if (delay) {
        morale = -1;
        return;
      }

      this.eManager.eventTriggerType('NoMorale');
    } else {
      this.eManager.moraleBack();
    }

    game.moraleDisplay!.update();
  }

  // Function to return a hero at random
  // Valkyrie: Quest.cs Quest.GetRandomHero
  getRandomHero(): Hero {
    // We have to create a list with the null heroes trimmed
    const hList: Hero[] = [];
    for (const h of this.heroes) {
      if (h.heroData !== null) {
        hList.push(h);
      }
    }

    return listGet(hList, Random.range(0, hList.length));
  }

  // Valkyrie: Quest.cs Quest.GetHeroCount
  getHeroCount(): number {
    let count = 0;
    for (const h of this.heroes) {
      if (h.heroData !== null) {
        count++;
      }
    }

    return count;
  }

  /** Add a component (token, tile, etc) to the board, or a list of them. */
  // Valkyrie: Quest.cs Quest.Add
  add(names: string | readonly string[], shop = false): void {
    if (typeof names !== 'string') {
      for (const s of names) {
        this.add(s, shop);
      }
      return;
    }
    const name = names;
    const game = this.game;

    // Check that the component is valid
    if (!game.currentQuest!.qd.components.has(name)) {
      ValkyrieDebug.log('Error: Unable to create missing quest component: ' + name);
      Application.quit('component-missing', name, 'Error: Unable to create missing quest component: ' + name);
    }

    // Add to active list (a missing component throws here, as Unity carries on after Application.Quit)
    const qc = dictGet(game.currentQuest!.qd.components, name);

    if (this.boardItems.has(name)) return;

    // Add to board
    if (qc instanceof QuestData.Tile) {
      dictAdd(this.boardItems, name, new Tile(qc, game));
      this.ordered_boardItems.push(name);
    }

    if (qc instanceof QuestData.Door) {
      dictAdd(this.boardItems, name, new Door(qc, game));
      this.ordered_boardItems.push(name);
    }

    if (qc instanceof QuestData.Token) {
      dictAdd(this.boardItems, name, new Token(qc, game));
      this.ordered_boardItems.push(name);
    }

    if (qc instanceof QuestData.UI) {
      dictAdd(this.boardItems, name, new UI(qc, game));
      this.ordered_boardItems.push(name);
    }

    if (qc instanceof QuestData.QItem && !shop) {
      if (this.itemSelect.has(name)) {
        this.items.add(this.itemSelect.get(name)!);
        if (qc.inspect.length > 0) {
          // Remove then Add puts it back in its slot of the .NET Dictionary, as Map.set does
          game.currentQuest!.itemInspect.set(this.itemSelect.get(name)!, qc.inspect);
        }
      }
    }
  }

  /** Remove an active component, or a list of them. */
  // Valkyrie: Quest.cs Quest.Remove
  remove(names: string | readonly string[]): void {
    if (typeof names !== 'string') {
      for (const s of names) {
        this.remove(s);
      }
      return;
    }
    const name = names;
    const game = this.game;

    if (this.boardItems.has(name)) {
      this.boardItems.get(name)!.remove();
      this.boardItems.delete(name);
      removeFirst(this.ordered_boardItems, name);
    }

    if (this.monsterSelect.has(name)) {
      const toRemove: Monster[] = [];
      for (const m of this.monsters) {
        if (m.monsterData.sectionName === this.monsterSelect.get(name)) {
          toRemove.push(m);
        }
      }

      for (const m of toRemove) {
        removeFirst(this.monsters, m);
        game.monsterCanvas.updateList();
        game.currentQuest!.vars.setValue('#monsters', game.currentQuest!.monsters.length);
      }
    }

    if (this.itemSelect.has(name) && this.items.has(this.itemSelect.get(name)!)) {
      this.items.delete(this.itemSelect.get(name)!);
      if (this.itemInspect.has(this.itemSelect.get(name)!)) {
        this.itemInspect.delete(this.itemSelect.get(name)!);
      }
    }

    if (name === '#monsters') {
      this.monsters.length = 0;
      game.monsterCanvas.updateList();
      game.currentQuest!.vars.setValue('#monsters', 0);
    }

    if (name === '#boardcomponents') {
      for (const bc of this.boardItems.values()) {
        bc.remove();
      }

      this.boardItems.clear();
      this.ordered_boardItems.length = 0;
    }

    if (name === '#uicomponents') {
      this.removeWhere((c) => c instanceof UI);
    }

    if (name === '#doors') {
      this.removeWhere((c) => c instanceof Door);
    }

    if (name === '#tiles') {
      this.removeWhere((c) => c instanceof Tile);
    }

    if (name === '#qitems') {
      for (const [, value] of this.itemSelect) {
        if (this.items.has(value)) {
          this.items.delete(value);
          if (this.itemInspect.has(value)) {
            this.itemInspect.delete(value);
          }
        }
      }
    }

    if (name === '#tokens') {
      this.removeWhere((c) => c instanceof Token);
    }
  }

  // The loops of Remove for #uicomponents, #doors, #tiles and #tokens
  private removeWhere(test: (c: BoardComponent) => boolean): void {
    const toRemove: string[] = [];
    for (const [key, value] of this.boardItems) {
      if (test(value)) {
        value.remove();
        toRemove.push(key);
      }
    }

    for (const s of toRemove) {
      this.boardItems.delete(s);
      removeFirst(this.ordered_boardItems, s);
    }
  }

  // Valkyrie: Quest.cs Quest.UIItemsPresent
  uiItemsPresent(): boolean {
    for (const c of this.boardItems.values()) {
      if (c instanceof UI) return true;
      if (c instanceof ShopInterface) return true;
    }

    return false;
  }

  // Remove all active components
  // Valkyrie: Quest.cs Quest.RemoveAll
  removeAll(): void {
    for (const [, value] of this.boardItems) {
      value.remove();
    }

    this.boardItems.clear();
    this.ordered_boardItems.length = 0;
  }

  // Change the transparency of a component on the board
  // Valkyrie: Quest.cs Quest.ChangeAlpha
  changeAlpha(name: string, alpha: number): void {
    // Check is component is active
    if (!this.boardItems.has(name)) return;
    this.boardItems.get(name)!.setVisible(alpha);
  }

  // Change the transparency of all board components
  // Valkyrie: Quest.cs Quest.ChangeAlphaAll
  changeAlphaAll(): void {
    for (const [, value] of this.boardItems) {
      value.setVisible(this.game.editorTransparency);
    }
  }

  /** Fades the board components; the app calls it every frame with the seconds since the last one (Time.deltaTime). */
  // Valkyrie: Quest.cs Quest.Update
  update(deltaTime: number): void {
    for (const [, value] of this.boardItems) {
      value.updateAlpha(deltaTime);
    }
  }

  /** Save the quest state to a string for save games and undo; the log is left out for undo. */
  // Valkyrie: Quest.cs Quest.ToString
  toString(includeLog = true): string {
    const game = this.game;
    const nl = NewLine;
    // General quest state block
    let r = '[Quest]' + nl;

    r += 'time=' + dateTimeToString(new Date()) + nl;

    // Current game duration + duration of previous game session before loading
    if (this.duration >= 0) {
      const currentMinutes = (Date.now() - this.start_time.getTime()) / 60000;
      r += 'duration=' + Math.trunc(this.duration + currentMinutes) + nl;
    } else {
      // if previous duration is invalid, we are using an old savegame do not try to calculate anything
      r += 'duration=' + -1 + nl;
    }

    // Save valkyrie version
    r += 'valkyrie=' + game.version + nl;

    r += 'path=' + this.qd.questPath + nl;
    r += 'originalpath=' + this.originalPath + nl;
    r += 'questname=' + this.qd.quest.name.translate() + nl;

    if (this.phase === MoMPhase.horror) {
      r += 'horror=true' + nl;
    } else {
      r += 'horror=false' + nl;
    }

    r += 'heroesSelected=' + boolToString(this.heroesSelected) + nl;
    r += 'camx=' + floatToString(game.cc.position.x) + nl;
    r += 'camy=' + floatToString(game.cc.position.y) + nl;
    r += 'camz=' + floatToString(game.cc.position.z) + nl;
    if (game.cc.minLimit) {
      r += 'camxmin=' + game.cc.minPanX + nl;
      r += 'camymin=' + game.cc.minPanY + nl;
    }

    if (game.cc.maxLimit) {
      r += 'camxmax=' + game.cc.maxPanX + nl;
      r += 'camymax=' + game.cc.maxPanY + nl;
    }

    r += '[Packs]' + nl;
    for (const pack of game.cd.getLoadedPackIDs()) {
      r += pack + nl;
    }

    r += '[Board]' + nl;
    // we need to use an ordered list of board item, to preserve items stacking order, Dictionary do not preserve order
    for (const item of this.ordered_boardItems) {
      // Hack to prevent items from being treated as comments
      r += '\\' + item + nl;
    }

    r += this.vars.toString();

    r += '[Items]' + nl;
    for (const s of this.items) {
      r += s + nl;
    }

    // Hero selection is a list of selections, each with space separated hero lists
    r += '[HeroSelection]' + nl;
    for (const [key, value] of this.heroSelection) {
      r += key + '=';
      for (const h of value) {
        r += h.id + ' ';
      }

      r = r.substring(0, r.length - 1) + nl;
    }

    // Save event quotas
    r += '[EventQuota]' + nl;
    for (const [key, value] of this.eventQuota) {
      r += key + '=' + value + nl;
    }

    // Save hero state
    for (const h of this.heroes) {
      r += h.toString();
    }

    // Save monster state
    for (const m of this.monsters) {
      r += m.toString();
    }

    for (const [key, value] of this.puzzle) {
      r += value.toString(key);
    }

    let i = 0;
    r += '[Log]' + nl;

    if (includeLog) {
      for (const e of this.log) {
        r += e.toString(i++);
      }
    }

    r += '[EventList]' + nl;
    i = 0;
    for (const eventName of this.eventList) {
      r += 'Event' + i + '=' + eventName + nl;
      i++;
    }

    r += '[SelectMonster]' + nl;
    for (const [key, value] of this.monsterSelect) {
      r += key + '=' + value + nl;
    }

    r += '[SelectItem]' + nl;
    for (const [key, value] of this.itemSelect) {
      r += key + '=' + value + nl;
    }

    r += '[ItemInspect]' + nl;
    for (const [key, value] of this.itemInspect) {
      r += key + '=' + value + nl;
    }

    if (this.activeShop.length > 0) {
      r += '[ActiveShop]' + nl;
      r += this.activeShop + nl;
    }

    r += this.eManager.toString();

    r += '[Shops]' + nl;
    for (const [key, value] of this.shops) {
      r += key + '=';
      for (const s of value) {
        r += s + ' ';
      }

      r = r.substring(0, r.length - 1) + nl;
    }

    if (this.music.length > 0) {
      r += '[Music]' + nl;
      for (let j = 0; j < this.music.length; j++) {
        r += 'track' + j + '=' + this.music[j] + nl;
      }

      r += nl;
    }

    return r;
  }
}

// List<T>.Remove: the first occurrence
function removeFirst<T>(list: T[], item: T): void {
  const index = list.indexOf(item);
  if (index >= 0) list.splice(index, 1);
}

export declare namespace Quest {
  type Tile = _Tile;
  type Token = _Token;
  type UI = _UI;
  type Door = _Door;
  type BoardComponent = _BoardComponent;
  type Hero = _Hero;
  type Monster = _Monster;
  type MoMPhase = number;
  type LogEntry = _LogEntry;
  namespace Monster {
    type ActivationInstance = _ActivationInstance;
  }
}
