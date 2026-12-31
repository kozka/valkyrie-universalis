// Split from QuestData.ts (Apache-2.0)
import { Game } from '../../Game.ts';
import { NewLine, boolToString, boolTryParse, floatToString, intTryParse, split } from '../../platform/CSharp.ts';
import { Path } from '../../platform/SystemIO.ts';
import { type IniData } from '../../ValkyrieTools/IniRead.ts';
import { MonsterData } from '../ContentTypes.ts';
import { LocalizationRead } from '../LocalizationRead.ts';
import { QuestButtonData } from '../QuestButtonData.ts';
import { StringKey } from '../StringKey.ts';
import { Event } from './Event.ts';
import { DOT, QuestComponent, joinWithSpaces, parseInvariantFloat } from './QuestComponent.ts';
import { QuestData_Quest } from './QuestManifest.ts';

// Valkyrie: QuestData.cs QuestData.Spawn
export class Spawn extends Event {
  static override type = 'Spawn';
  // Array of placements by hero count
  placement: string[][] = [];
  activated = false;
  unique = false;
  uniqueHealthBase = 0;
  uniqueHealthHero = 0;
  mTypes: string[] = [];
  mTraitsRequired: string[] = [];
  mTraitsPool: string[] = [];

  get uniquetitle_key(): string {
    return this.genKey('uniquetitle');
  }

  get uniquetext_key(): string {
    return this.genKey('uniquetext');
  }

  get uniqueTitle(): StringKey {
    return this.genQuery('uniquetitle');
  }

  get uniqueText(): StringKey {
    return this.genQuery('uniquetext');
  }

  /** Spawn(string s) creates a new spawn in the editor; Spawn(name, data, game, path) reads it from ini data. */
  // Valkyrie: QuestData.cs Spawn.Spawn
  constructor(name: string, data?: Map<string, string>, game?: Game | null, path?: string) {
    super(name, data, path, QuestData_Quest.currentFormat);
    if (data === undefined) {
      this.source = 'spawns.ini';
      // Location defaults to specified
      this.locationSpecified = true;
      this.typeDynamic = Spawn.type;
      const editorGame = Game.get();
      const firstMonster = editorGame.cd.keys(MonsterData)[0];
      if (firstMonster === undefined) throw new Error('InvalidOperationException: Sequence contains no elements');
      this.mTypes = [firstMonster];

      this.mTraitsRequired = [];
      this.mTraitsPool = [];

      // Initialise array
      let maxHeroes = 4;
      if (editorGame != null && editorGame.gameType != null) {
        maxHeroes = editorGame.gameType.maxHeroes() + 1;
      }
      this.placement = [];
      for (let i = 0; i < maxHeroes; i++) {
        this.placement.push([]);
      }
      return;
    }
    this.typeDynamic = Spawn.type;
    // First try to a list of specific types
    if (data.has('monster')) {
      this.mTypes = split(data.get('monster')!, [' '], undefined, true);
    } else {
      this.mTypes = [];
    }

    // A list of traits to match
    this.mTraitsRequired = [];
    if (data.has('traits')) {
      this.mTraitsRequired = split(data.get('traits')!, [' '], undefined, true);
    }

    // A list of traits to match
    this.mTraitsPool = [];
    if (data.has('traitpool')) {
      this.mTraitsPool = split(data.get('traitpool')!, [' '], undefined, true);
    }

    // Array of placements by hero count
    let maxHeroes = 4;
    if (game != null && game.gameType != null) {
      maxHeroes = game.gameType.maxHeroes() + 1;
    }
    this.placement = [];
    for (let i = 0; i < maxHeroes; i++) {
      let placement: string[] = [];
      if (data.has('placement' + i)) {
        placement = split(data.get('placement' + i)!, [' '], undefined, true);
      }
      this.placement.push(placement);
    }

    if (data.has('unique')) {
      this.unique = boolTryParse(data.get('unique')).value;
    }
    if (data.has('activated')) {
      this.activated = boolTryParse(data.get('activated')).value;
    }
    if (data.has('uniquehealth')) {
      this.uniqueHealthBase = parseInvariantFloat(data.get('uniquehealth'));
    }
    if (data.has('uniquehealthhero')) {
      this.uniqueHealthHero = parseInvariantFloat(data.get('uniquehealthhero'));
    }
  }

  // When changing the name placement event need to update in array
  // Valkyrie: QuestData.cs Spawn.ChangeReference
  override changeReference(oldName: string, newName: string): void {
    super.changeReference(oldName, newName);

    for (let j = 0; j < this.placement.length; j++) {
      const placement = this.placement[j]!;
      for (let i = 0; i < placement.length; i++) {
        // Placement used is being renamed
        if (placement[i] === oldName) {
          placement[i] = newName;
        }
      }
      // If any were replaced with "", remove them
      this.placement[j] = QuestComponent.removeFromArray(placement, '');
    }

    for (let i = 0; i < this.mTypes.length; i++) {
      // Placement used is being renamed
      if (this.mTypes[i] === oldName && oldName.indexOf('Monster') !== 0) {
        this.mTypes[i] = newName;
      }
    }
    // If any were replaced with "", remove them
    this.mTypes = QuestComponent.removeFromArray(this.mTypes, '');
  }

  // Save to string (editor)
  // Valkyrie: QuestData.cs Spawn.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();

    if (this.mTypes.length > 0) {
      r += 'monster=' + joinWithSpaces(this.mTypes) + nl;
    }
    if (this.mTraitsRequired.length > 0) {
      r += 'traits=' + joinWithSpaces(this.mTraitsRequired) + nl;
    }
    if (this.mTraitsPool.length > 0) {
      r += 'traitpool=' + joinWithSpaces(this.mTraitsPool) + nl;
    }
    for (let i = 0; i < this.placement.length; i++) {
      if (this.placement[i]!.length > 0) {
        r += 'placement' + i + '=' + joinWithSpaces(this.placement[i]!) + nl;
      }
    }
    if (this.unique) {
      r += 'unique=true' + nl;
      r += 'uniquehealth=' + floatToString(this.uniqueHealthBase) + nl;
      r += 'uniquehealthhero=' + floatToString(this.uniqueHealthHero) + nl;
    }
    if (this.uniqueHealthBase !== 0 && !this.unique) {
      r += 'uniquehealth=' + floatToString(this.uniqueHealthBase) + nl;
    }
    if (this.uniqueHealthHero !== 0 && !this.unique) {
      r += 'uniquehealthhero=' + floatToString(this.uniqueHealthHero) + nl;
    }

    if (this.activated) {
      r += 'activated=true' + nl;
    }
    return r;
  }
}

// MPlaces are used to position individual monsters
// Valkyrie: QuestData.cs QuestData.MPlace
export class MPlace extends QuestComponent {
  static readonly KEY_MASTER = 'master';
  static readonly KEY_ROTATE = 'rotate';
  static readonly KEY_TOKENSIZE = 'tokensize';

  master = false;
  static override type = 'MPlace';
  rotate = false;
  tokenSize = '';

  /** MPlace(string s) creates a new mplace in the editor; MPlace(name, data, path) reads it from ini data. */
  // Valkyrie: QuestData.cs MPlace.MPlace
  constructor(name: string, data?: Map<string, string>, path?: string) {
    super(name, data, path);
    if (data === undefined) {
      this.source = 'mplaces.ini';
      this.locationSpecified = true;
      this.typeDynamic = MPlace.type;
      return;
    }
    // Must have a location
    this.locationSpecified = true;
    this.typeDynamic = MPlace.type;
    this.master = false;

    if (data.has(MPlace.KEY_MASTER)) {
      this.master = QuestComponent.parseBool(data.get(MPlace.KEY_MASTER)!);
    }
    if (data.has(MPlace.KEY_ROTATE)) {
      this.rotate = QuestComponent.parseBool(data.get(MPlace.KEY_ROTATE)!);
    }
    if (data.has(MPlace.KEY_TOKENSIZE)) {
      this.tokenSize = data.get(MPlace.KEY_TOKENSIZE)!;
    }
  }

  // Save to string (editor)
  // Valkyrie: QuestData.cs MPlace.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();
    if (this.master) {
      r += MPlace.KEY_MASTER + '=true' + nl;
    }
    if (this.rotate) {
      r += MPlace.KEY_ROTATE + '=true' + nl;
    }
    if (this.tokenSize.length > 0) {
      r += MPlace.KEY_TOKENSIZE + '=' + this.tokenSize + nl;
    }
    return r;
  }
}

// Puzzle component
// Valkyrie: QuestData.cs QuestData.Puzzle
export class Puzzle extends Event {
  static override type = 'Puzzle';
  puzzleClass = 'slide';
  skill = '{observation}';
  puzzleLevel = 4;
  puzzleAltLevel = 3;
  puzzleSolution = '';

  imageType = '';
  fadeSpeed = 'instant';

  /** Puzzle(string s) creates a new puzzle in the editor; Puzzle(name, data, path) reads it from ini data. */
  // Valkyrie: QuestData.cs Puzzle.Puzzle
  constructor(name: string, data?: Map<string, string>, path?: string) {
    super(name, data, path, QuestData_Quest.currentFormat);
    if (data === undefined) {
      this.source = 'puzzles.ini';
      this.typeDynamic = Puzzle.type;
      this.buttons.push(new QuestButtonData(this.genQuery('button1')));
      LocalizationRead.updateScenarioText(this.genKey('button1'), new StringKey('val', 'PUZZLE_GUESS').translate());
      return;
    }
    this.typeDynamic = Puzzle.type;

    if (data.has('class')) {
      this.puzzleClass = data.get('class')!;
    }
    if (data.has('image')) {
      const value = data.get('image');
      this.imageType = value !== undefined && value !== null ? value.replace(/\\/g, '/') : (value as unknown as string);
    }
    if (data.has('fadespeed')) {
      this.fadeSpeed = data.get('fadespeed')!;
    }
    if (data.has('skill')) {
      this.skill = data.get('skill')!;
    }
    if (data.has('puzzlelevel')) {
      this.puzzleLevel = intTryParse(data.get('puzzlelevel')).value;
    }
    if (data.has('puzzlealtlevel')) {
      this.puzzleAltLevel = intTryParse(data.get('puzzlealtlevel')).value;
    }
    if (data.has('puzzlesolution')) {
      this.puzzleSolution = data.get('puzzlesolution')!;
    }
  }

  // Save to string (editor)
  // Valkyrie: QuestData.cs Puzzle.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();

    if (this.puzzleClass !== 'slide') {
      r += 'class=' + this.puzzleClass + nl;
    }
    if (this.skill !== '{observation}') {
      r += 'skill=' + this.skill + nl;
    }
    if (this.imageType !== '') {
      r += 'image=' + this.imageType + nl;
    }
    if (this.puzzleLevel !== 4) {
      r += 'puzzlelevel=' + this.puzzleLevel + nl;
    }
    if (this.puzzleAltLevel !== 3) {
      r += 'puzzlealtlevel=' + this.puzzleAltLevel + nl;
    }
    if (this.puzzleSolution !== '') {
      r += 'puzzlesolution=' + this.puzzleSolution + nl;
    }
    if (this.fadeSpeed !== 'instant') {
      r += 'fadespeed=' + this.fadeSpeed + nl;
    }
    return r;
  }
}

// Monster defined in the quest
