// Split from QuestData.ts (Apache-2.0)
import { Game } from '../../Game.ts';
import { NewLine, boolToString, boolTryParse, floatToString, intTryParse, isNumber, split } from '../../platform/CSharp.ts';
import { VarOperation, VarTests, VarTestsLogicalOperator } from '../../Quest/VarTests.ts';
import { type IniData } from '../../ValkyrieTools/IniRead.ts';
import { QuestButtonData, QuestButtonDataSerializer } from '../QuestButtonData.ts';
import { StringKey } from '../StringKey.ts';
import { DOT, QuestComponent, joinWithSpaces } from './QuestComponent.ts';

// Valkyrie: QuestData.cs QuestData.Event
export class Event extends QuestComponent {
  static override type = 'Event';

  display = true;
  trigger = '';
  buttons: QuestButtonData[] = [];
  heroListName = '';
  minHeroes = 0;
  maxHeroes = 0;
  addComponents: string[] = [];
  removeComponents: string[] = [];
  cancelable = false;
  highlight = false;
  randomEvents = false;
  minCam = false;
  maxCam = false;
  quota = 0;
  quotaVar = '';
  audio = '';
  music: string[] = [];

  get text_key(): string {
    return this.genKey('text');
  }

  get text(): StringKey {
    return this.genQuery('text');
  }

  /** Event(string s) creates a new event in the editor; Event(name, data, path, format) reads it from ini data. */
  // Valkyrie: QuestData.cs Event.Event
  constructor(name: string, data?: Map<string, string>, path?: string, format?: number) {
    super(name, data, path, format);
    if (data === undefined) {
      this.source = 'events.ini';
      this.display = false;
      this.typeDynamic = Event.type;
      this.buttons = [];
      this.addComponents = [];
      this.removeComponents = [];
      this.operations = [];
      this.tests = new VarTests();
      this.minCam = false;
      this.maxCam = false;
      this.music = [];
      return;
    }
    this.typeDynamic = Event.type;

    if (data.has('display')) {
      this.display = boolTryParse(data.get('display')).value;
    }

    // Should the target location by highlighted?
    if (data.has('highlight')) {
      this.highlight = boolTryParse(data.get('highlight')).value;
    }

    this.buttons = [];

    let buttonCount = 0;
    if (data.has('buttons')) {
      buttonCount = intTryParse(data.get('buttons')).value;
    }

    // Displayed events must have a button
    if (this.display && buttonCount === 0) {
      buttonCount = 1;
    }

    for (let buttonNum = 1; buttonNum <= buttonCount; buttonNum++) {
      this.buttons.push(QuestButtonDataSerializer.fromData(data, buttonNum, this.sectionName));
    }

    // Heros from another event can be hilighted
    if (data.has('hero')) {
      this.heroListName = data.get('hero')!;
    }

    // Success quota
    if (data.has('quota')) {
      const quota = data.get('quota')!;
      this.quota = intTryParse(quota).value;
      if (quota.length > 0 && !isNumber(quota[0])) {
        this.quotaVar = quota;
      }
    }

    // minimum heros required to be selected for event
    if (data.has('minhero')) {
      this.minHeroes = intTryParse(data.get('minhero')).value;
    }

    // maximum heros selectable for event (0 disables)
    if (data.has('maxhero')) {
      this.maxHeroes = intTryParse(data.get('maxhero')).value;
    }

    // Display hidden components (space separated list)
    if (data.has('add')) {
      this.addComponents = split(data.get('add')!, [' '], undefined, true);
    } else {
      this.addComponents = [];
    }

    // Hide components (space separated list)
    if (data.has('remove')) {
      this.removeComponents = split(data.get('remove')!, [' '], undefined, true);
    } else {
      this.removeComponents = [];
    }

    // trigger event on condition
    if (data.has('trigger')) {
      this.trigger = data.get('trigger')!;
    }

    // Randomise next event setting
    if (data.has('randomevents')) {
      this.randomEvents = boolTryParse(data.get('randomevents')).value;
    }
    // Randomise next event setting
    if (data.has('mincam')) {
      this.locationSpecified = false;
      this.minCam = boolTryParse(data.get('mincam')).value;
    }
    // Randomise next event setting
    if (data.has('maxcam')) {
      this.locationSpecified = false;
      this.maxCam = boolTryParse(data.get('maxcam')).value;
    }
    if (data.has('audio')) {
      const value = data.get('audio');
      this.audio = value !== undefined && value !== null ? value.replace(/\\/g, '/') : (value as unknown as string);
    }
    this.music = [];
    if (data.has('music')) {
      this.music = split(data.get('music')!, [' '], undefined, true);
      for (let i = 0; i < this.music.length; i++) {
        this.music[i] = this.music[i]!.replace(/\\/g, '/');
      }
    }
  }

  // Check all references when a component name is changed
  // Valkyrie: QuestData.cs Event.ChangeReference
  override changeReference(oldName: string, newName: string): void {
    if (this.sectionName === oldName && newName !== '') {
      for (let i = 1; i <= this.buttons.length; i++) {
        this.buttons[i - 1]!.label = new StringKey('qst', newName + '.' + 'button' + i);
      }
    }

    // hero list event is changed
    if (this.heroListName === oldName) {
      this.heroListName = newName;
    }

    const isRemoveOperation = newName === '';
    // a next event is changed
    for (let i = 0; i < this.buttons.length; i++) {
      const eventNames = this.buttons[i]!.eventNames;

      // Handle event removal
      if (isRemoveOperation) {
        const index = eventNames.indexOf(oldName);
        if (index !== -1) eventNames.splice(index, 1);
        continue;
      }

      // Handle event name change
      for (let j = 0; j < eventNames.length; j++) {
        if (eventNames[j] === oldName) {
          eventNames[j] = newName;
        }
      }
    }

    // If CustomMonster renamed update trigger
    if (this.trigger.indexOf('Defeated' + oldName) === 0) {
      this.trigger = 'Defeated' + newName;
    }
    if (this.trigger.indexOf('DefeatedUnique' + oldName) === 0) {
      this.trigger = 'DefeatedUnique' + newName;
    }

    // component to add renamed
    for (let i = 0; i < this.addComponents.length; i++) {
      if (this.addComponents[i] === oldName) {
        this.addComponents[i] = newName;
      }
    }
    // If component is deleted, trim array
    this.addComponents = QuestComponent.removeFromArray(this.addComponents, '');

    // component to remove renamed
    for (let i = 0; i < this.removeComponents.length; i++) {
      if (this.removeComponents[i] === oldName) {
        this.removeComponents[i] = newName;
      }
    }
    // If component is deleted, trim array
    this.removeComponents = QuestComponent.removeFromArray(this.removeComponents, '');
  }

  // Save event to string (editor)
  // Valkyrie: QuestData.cs Event.ToString
  override toString(): string {
    const nl = NewLine;
    let r = super.toString();

    if (!this.display) {
      r += 'display=false' + nl;
    }

    if (this.highlight) {
      r += 'highlight=true' + nl;
    }

    r += 'buttons=' + this.buttons.length + nl;

    this.buttons.forEach((buttonData, i) => {
      r += QuestButtonDataSerializer.toEventString(i + 1, buttonData);
    });

    if (this.heroListName !== '') {
      r += 'hero=' + this.heroListName + nl;
    }
    if (this.quotaVar.length > 0) {
      r += 'quota=' + this.quotaVar + nl;
    } else if (this.quota !== 0) {
      r += 'quota=' + this.quota + nl;
    }
    if (this.minHeroes !== 0) {
      r += 'minhero=' + this.minHeroes + nl;
    }
    if (this.maxHeroes !== 0) {
      r += 'maxhero=' + this.maxHeroes + nl;
    }
    if (this.addComponents.length > 0) {
      r += 'add=' + joinWithSpaces(this.addComponents) + nl;
    }
    if (this.removeComponents.length > 0) {
      r += 'remove=' + joinWithSpaces(this.removeComponents) + nl;
    }
    if (this.trigger !== '') {
      r += 'trigger=' + this.trigger + nl;
    }

    if (this.randomEvents) {
      r += 'randomevents=true' + nl;
    }
    // Randomise next event setting
    if (this.minCam) {
      r += 'mincam=true' + nl;
    }
    if (this.maxCam) {
      r += 'maxcam=true' + nl;
    }
    if (this.maxCam || this.minCam) {
      r += 'xposition=' + floatToString(this.location.x) + nl;
      r += 'yposition=' + floatToString(this.location.y) + nl;
    }

    if (this.audio.length > 0) {
      r += 'audio=' + this.audio + nl;
    }

    if (this.music.length > 0) {
      r += 'music=' + joinWithSpaces(this.music) + nl;
    }

    return r;
  }
}

// Class for Tile components (use TileSide content data)
