// Split from QuestData.ts (Apache-2.0)
import { Game } from '../../Game.ts';
import { NewLine, boolToString, boolTryParse, floatToString, intTryParse, isNullOrEmpty, split } from '../../platform/CSharp.ts';
import { Path } from '../../platform/SystemIO.ts';
import { type IniData } from '../../ValkyrieTools/IniRead.ts';
import { MonsterData } from '../ContentTypes.ts';
import { LocalizationRead } from '../LocalizationRead.ts';
import { StringKey } from '../StringKey.ts';
import { DOT, QuestComponent, joinWithSpaces, parseInvariantFloat } from './QuestComponent.ts';

// Valkyrie: QuestData.cs QuestData.CustomMonster
export class CustomMonster extends QuestComponent {
  static override type = 'CustomMonster';
  // A bast type is used for default values
  baseMonster = '';
  imagePath = '';
  imagePlace = '';
  activations: string[] = [];
  traits: string[] = [];
  path = '';
  healthBase = 0;
  healthPerHero = 0;
  healthDefined = false;
  evadeEvent = '';
  horrorEvent = '';
  horror = 0;
  horrorDefined = false;
  awareness = 0;
  awarenessDefined = false;
  investigatorAttacks = new Map<string, StringKey[]>();

  get monstername_key(): string {
    return this.genKey('monstername');
  }

  get info_key(): string {
    return this.genKey('info');
  }

  get monsterName(): StringKey {
    return this.genQuery('monstername');
  }

  get info(): StringKey {
    return this.genQuery('info');
  }

  /** CustomMonster(string s) creates a new monster in the editor; CustomMonster(iniName, data, pathIn) reads it. */
  // Valkyrie: QuestData.cs CustomMonster.CustomMonster
  constructor(iniName: string, data?: Map<string, string>, pathIn?: string) {
    super(iniName, data, pathIn);
    if (data === undefined) {
      this.source = 'monsters.ini';
      LocalizationRead.updateScenarioText(this.monstername_key, this.sectionName);
      LocalizationRead.updateScenarioText(this.info_key, '-');
      this.activations = [];
      this.traits = [];
      this.typeDynamic = CustomMonster.type;
      return;
    }
    this.typeDynamic = CustomMonster.type;
    this.path = Path.getDirectoryName(pathIn as string) as string;
    // Get base derived monster type
    if (data.has('base')) {
      this.baseMonster = data.get('base')!;
    }

    this.traits = [];
    if (data.has('traits')) {
      this.traits = split(data.get('traits')!, [' '], undefined, true);
    }

    if (data.has('image')) {
      const value = data.get('image');
      this.imagePath = value !== undefined && value !== null ? value.replace(/\\/g, '/') : (value as unknown as string);
    }

    this.imagePlace = this.imagePath;
    if (data.has('imageplace')) {
      this.imagePlace = data.get('imageplace')!;
    }

    this.activations = [];
    if (data.has('activation')) {
      this.activations = split(data.get('activation')!, [' '], undefined, true);
    }

    if (data.has('health')) {
      this.healthDefined = true;
      this.healthBase = parseInvariantFloat(data.get('health'));
    }
    if (data.has('healthperhero')) {
      this.healthDefined = true;
      this.healthPerHero = parseInvariantFloat(data.get('healthperhero'));
    }

    if (data.has('evadeevent')) {
      this.evadeEvent = data.get('evadeevent')!;
    }
    if (data.has('horrorevent')) {
      this.horrorEvent = data.get('horrorevent')!;
    }

    if (data.has('horror')) {
      this.horrorDefined = true;
      this.horror = intTryParse(data.get('horror')).value;
    }
    if (data.has('awareness')) {
      this.awarenessDefined = true;
      this.awareness = intTryParse(data.get('awareness')).value;
    }

    if (data.has('attacks')) {
      for (const typeEntry of split(data.get('attacks')!, [' '], undefined, true)) {
        let type = typeEntry;
        let typeCount = 1;
        const typeSeparator = typeEntry.indexOf(':');
        if (typeSeparator >= 0) {
          type = typeEntry.substring(0, typeSeparator);
          typeCount = intTryParse(typeEntry.substring(typeSeparator + 1)).value;
        }

        if (!this.investigatorAttacks.has(type)) {
          this.investigatorAttacks.set(type, []);
        }

        for (let i = 1; i <= typeCount; i++) {
          this.investigatorAttacks.get(type)!.push(this.genQuery('Attack_' + type + '_' + i));
        }
      }
    }
  }

  // get path of monster image
  // Valkyrie: QuestData.cs CustomMonster.GetImagePath
  getImagePath(): string {
    if (this.imagePath.length === 0) {
      // this will use the base monster type
      return '';
    }
    return this.path + Path.DirectorySeparatorChar + this.imagePath;
  }

  // Valkyrie: QuestData.cs CustomMonster.GetImagePlacePath
  getImagePlacePath(): string {
    if (this.imagePlace.length === 0) {
      // this will use the base monster type
      return '';
    }
    return this.path + Path.DirectorySeparatorChar + this.imagePlace;
  }

  // Save to string (editor)
  // Valkyrie: QuestData.cs CustomMonster.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();

    if (this.baseMonster.length > 0) {
      r += 'base=' + this.baseMonster + nl;
    }
    if (this.traits.length > 0) {
      r += 'traits=' + this.traits.join(' ') + nl;
    }
    if (this.imagePath.length > 0) {
      r += 'image=' + this.imagePath + nl;
    }
    if (this.imagePlace.length > 0) {
      r += 'imageplace=' + this.imagePlace + nl;
    }
    if (this.activations.length > 0) {
      r += 'activation=' + this.activations.join(' ') + nl;
    }
    if (this.healthDefined) {
      r += 'health=' + floatToString(this.healthBase) + nl;
      r += 'healthperhero=' + floatToString(this.healthPerHero) + nl;
    }
    if (this.evadeEvent.length > 0) {
      r += 'evadeevent=' + this.evadeEvent + nl;
    }
    if (this.horrorEvent.length > 0) {
      r += 'horrorevent=' + this.horrorEvent + nl;
    }

    if (this.horrorDefined) {
      r += 'horror=' + this.horror + nl;
    }
    if (this.awarenessDefined) {
      r += 'awareness=' + this.awareness + nl;
    }

    if (this.investigatorAttacks.size > 0) {
      let attacksLine = 'attacks=';
      for (const [type, attacks] of this.investigatorAttacks) {
        attacksLine += type + ':' + attacks.length + ' ';
      }
      r += attacksLine.substring(0, attacksLine.length - 1) + nl;
    }

    return r;
  }

  // When changing the name placement event need to update in array
  // Valkyrie: QuestData.cs CustomMonster.ChangeReference
  override changeReference(oldName: string, newName: string): void {
    for (let i = 0; i < this.activations.length; i++) {
      if (this.activations[i] === oldName) {
        this.activations[i] = newName;
      } else {
        if (oldName === 'Activation' + this.activations[i]) {
          if (newName.indexOf('Activation') === 0) {
            this.activations[i] = newName.substring('Activation'.length);
          }
          if (newName.length === 0) {
            this.activations[i] = '';
          }
        }
      }
    }
    // If any were replaced with "", remove them
    this.activations = QuestComponent.removeFromArray(this.activations, '');

    if (this.evadeEvent === oldName) {
      this.evadeEvent = newName;
    }
    if (this.horrorEvent === oldName) {
      this.horrorEvent = newName;
    }
  }
}

// Quest defined Monster activation
// Valkyrie: QuestData.cs QuestData.Activation
export class Activation extends QuestComponent {
  static override type = 'Activation';
  minionFirst = false;
  masterFirst = false;

  get ability_key(): string {
    return this.genKey('ability');
  }
  get minion_key(): string {
    return this.genKey('minion');
  }
  get master_key(): string {
    return this.genKey('master');
  }
  get movebutton_key(): string {
    return this.genKey('movebutton');
  }
  get move_key(): string {
    return this.genKey('move');
  }

  get ability(): StringKey {
    return this.genQuery('ability');
  }
  get minionActions(): StringKey {
    return this.genQuery('minion');
  }
  get masterActions(): StringKey {
    return this.genQuery('master');
  }
  get moveButton(): StringKey {
    return this.genQuery('movebutton');
  }
  get move(): StringKey {
    return this.genQuery('move');
  }

  /** Activation(string s) creates a new activation in the editor; Activation(name, data, path) reads it. */
  // Valkyrie: QuestData.cs Activation.Activation
  constructor(name: string, data?: Map<string, string>, path?: string) {
    super(name, data, path);
    if (data === undefined) {
      this.source = 'monsters.ini';
      LocalizationRead.updateScenarioText(this.ability_key, '-');
      this.typeDynamic = Activation.type;
      return;
    }
    this.typeDynamic = Activation.type;
    if (data.has('minionfirst')) {
      this.minionFirst = boolTryParse(data.get('minionfirst')).value;
    }
    if (data.has('masterfirst')) {
      this.masterFirst = boolTryParse(data.get('masterfirst')).value;
    }
  }

  // Save to string
  // Valkyrie: QuestData.cs Activation.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();

    if (this.minionFirst) {
      r += 'minionfirst=' + boolToString(this.minionFirst) + nl;
    }
    if (this.masterFirst) {
      r += 'masterfirst=' + boolToString(this.masterFirst) + nl;
    }
    return r;
  }
}

// Scenario starting item
// Valkyrie: QuestData.cs QuestData.QItem
export class QItem extends QuestComponent {
  static override type = 'QItem';
  itemName: string[] = [];
  traits: string[] = [];
  traitpool: string[] = [];
  starting = false;
  inspect = '';

  /** QItem(string s) creates a new item in the editor; QItem(name, data, path) reads it from ini data. */
  // Valkyrie: QuestData.cs QItem.QItem
  constructor(name: string, data?: Map<string, string>, path?: string) {
    super(name, data, path);
    if (data === undefined) {
      this.source = 'items.ini';
      this.typeDynamic = QItem.type;
      this.itemName = [];
      this.traits = ['weapon'];
      this.traitpool = [];
      return;
    }
    this.typeDynamic = QItem.type;
    if (data.has('itemname')) {
      this.itemName = split(data.get('itemname')!, [' '], undefined, true);
    } else {
      this.itemName = [];
    }

    if (data.has('starting')) {
      this.starting = boolTryParse(data.get('starting')).value;
    } else {
      // Depreciated (Format 3)
      this.starting = true;
    }

    if (data.has('traits')) {
      this.traits = split(data.get('traits')!, [' '], undefined, true);
    } else {
      this.traits = [];
    }
    if (data.has('traitpool')) {
      this.traitpool = split(data.get('traitpool')!, [' '], undefined, true);
    } else {
      this.traitpool = [];
    }
    if (data.has('inspect')) {
      this.inspect = data.get('inspect')!;
    }
  }

  // Save to string
  // Valkyrie: QuestData.cs QItem.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();

    if (this.itemName.length > 0) {
      r += 'itemname=' + joinWithSpaces(this.itemName) + nl;
    }

    // Depreciated (Format 3) - To make default false
    r += 'starting=' + boolToString(this.starting) + nl;

    if (this.traits.length > 0) {
      r += 'traits=' + joinWithSpaces(this.traits) + nl;
    }
    if (this.traitpool.length > 0) {
      r += 'traitpool=' + joinWithSpaces(this.traitpool) + nl;
    }

    if (this.inspect.length > 0) {
      r += 'inspect=' + this.inspect + nl;
    }
    return r;
  }

  // When changing the name placement event need to update in array
  // Valkyrie: QuestData.cs QItem.ChangeReference
  override changeReference(oldName: string, newName: string): void {
    if (this.inspect === oldName) {
      this.inspect = newName;
    }
    for (let i = 0; i < this.itemName.length; i++) {
      if (this.itemName[i] === oldName) {
        this.itemName[i] = newName;
      }
    }
    // If any were replaced with "", remove them
    this.itemName = QuestComponent.removeFromArray(this.itemName, '');
  }
}

