// Split from Quest.ts (Apache-2.0)
import { ActivationData, HeroData, MonsterData, SkillData } from '../../Content/ContentTypes.ts';
import { QuestData } from '../../Content/QuestData.ts';
import { StringKey } from '../../Content/StringKey.ts';
import { Game } from '../../Game.ts';
import {
  NewLine,
  boolToString,
  boolTryParse,
  dictGet,
  intTryParse,
  listGet,
  replace,
  split,
} from '../../platform/CSharp.ts';
import { Mathf } from '../../platform/Mathf.ts';
import { Random } from '../../platform/Random.ts';
import type { Texture2D } from '../../platform/Texture2D.ts';
import { ValkyrieConstants } from '../../ValkyrieConstants.ts';
import { ValkyrieDebug } from '../../ValkyrieTools/ValkyrieDebug.ts';
import { EventManager } from '../EventManager.ts';
import { QuestActivation, QuestMonster } from '../QuestMonster.ts';

const MAX_PARTS = Number.MAX_SAFE_INTEGER;

// Valkyrie: Quest.cs Quest.Hero
export class Hero {
  // This can be null if not selected
  heroData: HeroData | null = null;
  activated = false;

  defeated = false;

  //  Heros are in a list so they need ID... maybe at some point this can move to an array
  id = 0;

  // Used for events that can select or highlight heros
  selected = false;
  className = '';
  hybridClass = '';
  skills: string[];
  xp = 0;

  /** Hero(HeroData h, int i) with content hero data and an index, or Hero(data) from a save. */
  constructor(h: HeroData | null | Map<string, string>, i = 0) {
    if (!(h instanceof Map)) {
      this.heroData = h;
      this.id = i;
      this.skills = [];
      return;
    }
    const data = h;
    this.activated = boolTryParse(dictGet(data, 'activated')).value;
    this.defeated = boolTryParse(dictGet(data, 'defeated')).value;
    this.id = intTryParse(dictGet(data, 'id')).value;
    if (data.has('class')) {
      const classes = split(data.get('class')!, [' '], MAX_PARTS, true);
      this.className = listGet(classes, 0);
      if (classes.length > 1) {
        this.hybridClass = classes[1]!;
      }
    }

    const game = Game.get();
    // Saved content reference, look it up
    if (data.has('type')) {
      for (const hd of game.cd.values(HeroData)) {
        if (hd.sectionName === data.get('type')) {
          this.heroData = hd;
        }
      }
    }

    this.skills = [];
    if (data.has('skills')) {
      this.skills.push(...split(data.get('skills')!, [' '], MAX_PARTS, true));
    }

    if (data.has('xp')) {
      this.xp = intTryParse(data.get('xp')).value;
    }
  }

  // Valkyrie: Quest.cs Hero.AvailableXP
  availableXP(): number {
    const game = Game.get();
    let aXP = this.xp + Mathf.roundToInt(game.currentQuest!.vars.getValue('$%xp'));
    for (const s of this.skills) {
      aXP -= game.cd.get(SkillData, s).xp;
    }

    return aXP;
  }

  // Save hero to string for saves/undo
  // Valkyrie: Quest.cs Hero.ToString
  toString(): string {
    const nl = NewLine;

    let r = '[Hero' + this.id + ']' + nl;
    r += 'id=' + this.id + nl;
    r += 'activated=' + boolToString(this.activated) + nl;
    r += 'defeated=' + boolToString(this.defeated) + nl;
    if (this.className.length > 0) {
      r += 'class=' + this.className + ' ' + this.hybridClass + nl;
    }

    if (this.heroData !== null) {
      r += 'type=' + this.heroData.sectionName + nl;
    }

    if (this.skills.length > 0) {
      r += 'skills=';
      for (const s of this.skills) {
        r += s + ' ';
      }

      r += nl;
    }

    if (this.xp !== 0) {
      r += 'xp=' + this.xp + nl;
    }

    return r + nl;
  }
}

// Activation instance is requresd to track variables in the activation
// Valkyrie: Quest.cs Quest.Monster.ActivationInstance
export class ActivationInstance {
  ad: ActivationData;

  // String is populated on creation of the activation
  effect: string;
  move: string | null = null;
  minionActions: string;
  masterActions: string;

  // Construct activation
  constructor(contentActivation: ActivationData, monsterName: string) {
    this.ad = contentActivation;
    this.minionActions = EventManager.outputSymbolReplace(replace(this.ad.minionActions.translate(), '{0}', monsterName));
    this.masterActions = EventManager.outputSymbolReplace(replace(this.ad.masterActions.translate(), '{0}', monsterName));

    // Fill in hero, monster names
    // Note: Random hero selection is NOT kept on load/undo FIXME
    if (Game.get().gameType.typeName() === ValkyrieConstants.typeMom) {
      this.effect = replace(this.ad.ability.translate(), '{0}', monsterName);
      this.move = replace(this.ad.move.translate(), '{0}', monsterName);
      this.move = replace(EventManager.outputSymbolReplace(this.move), '\\n', '\n');
    } else {
      this.effect = replace(this.ad.ability.translate(), '{0}', Game.get().currentQuest!.getRandomHero().heroData!.name.translate());
      this.effect = replace(this.effect, '{1}', monsterName);
    }

    // Fix new lines
    this.effect = replace(EventManager.outputSymbolReplace(this.effect), '\\n', '\n');
  }
}

// Class for holding current monster status
// Valkyrie: Quest.cs Quest.Monster
export class Monster {
  static readonly ActivationInstance = ActivationInstance;

  // Content Data
  monsterData: MonsterData = null as unknown as MonsterData;

  // Spawn event name used later for defeated triggers
  spawnEventName: string | null = null;

  // What dulpicate number is the monster?
  duplicate = 0;

  // State
  activated = false;
  minionStarted = false;

  masterStarted = false;

  // Accumulated damage
  damage = 0;

  // Quest specific info
  unique = false;
  uniqueText: StringKey = StringKey.NULL;
  uniqueTitle: StringKey = StringKey.NULL;

  healthMod = 0;

  // Activation is reset each round so that master/minion use the same data and forcing doesn't re roll
  // Note that in RtL forcing activation WILL reroll the selected activation
  currentActivation: ActivationInstance | null = null;

  /** Monster(monsterEvent) when an event adds a monster group, or Monster(data) from a save. */
  constructor(source: EventManager.MonsterEvent | Map<string, string>) {
    if (source instanceof Map) {
      this.load(source);
      return;
    }
    const monsterEvent = source;
    this.monsterData = monsterEvent.cMonster;
    this.spawnEventName = monsterEvent.qMonster.sectionName;
    this.activated = monsterEvent.qMonster.activated;
    this.unique = monsterEvent.qMonster.unique;
    this.uniqueTitle = monsterEvent.getUniqueTitle();
    this.uniqueText = monsterEvent.qMonster.uniqueText;
    this.healthMod = Mathf.roundToInt(
      Math.fround(monsterEvent.qMonster.uniqueHealthBase + Math.fround(Game.get().currentQuest!.getHeroCount() * monsterEvent.qMonster.uniqueHealthHero)),
    );

    const game = Game.get();
    const dupe = new Set<number>();
    for (const m of game.currentQuest!.monsters) {
      let active_monster = '';
      let new_monster = '';

      // also check for custom monster base type
      if (m.monsterData.sectionName.indexOf('CustomMonster') === 0) active_monster = (m.monsterData as QuestMonster).derivedType;
      else active_monster = m.monsterData.sectionName;

      if (this.monsterData.sectionName.indexOf('CustomMonster') === 0) new_monster = (this.monsterData as QuestMonster).derivedType;
      else new_monster = this.monsterData.sectionName;

      if (active_monster === new_monster || m.duplicate !== 0) {
        dupe.add(m.duplicate);
      }
    }

    while (dupe.has(this.duplicate)) {
      this.duplicate++;
    }
  }

  // Create new activation
  // Valkyrie: Quest.cs Monster.NewActivation
  newActivation(contentActivation: ActivationData): void {
    this.currentActivation = new ActivationInstance(contentActivation, this.monsterData.name.translate());
  }

  // Construct from save data
  // Valkyrie: Quest.cs Monster.Monster(Dictionary<string, string>)
  private load(data: Map<string, string>): void {
    this.activated = boolTryParse(dictGet(data, 'activated')).value;
    this.minionStarted = boolTryParse(dictGet(data, 'minionStarted')).value;
    this.masterStarted = boolTryParse(dictGet(data, 'masterStarted')).value;
    this.unique = boolTryParse(dictGet(data, 'unique')).value;
    this.damage = intTryParse(dictGet(data, 'damage')).value;
    this.duplicate = intTryParse(dictGet(data, 'duplicate')).value;

    if (data.has('healthmod')) {
      this.healthMod = intTryParse(data.get('healthmod')).value;
    }

    this.spawnEventName = data.get('spawnEventName') ?? null;

    this.uniqueText = new StringKey(dictGet(data, 'uniqueText'));
    this.uniqueTitle = new StringKey(dictGet(data, 'uniqueTitle'));

    // Support old saves (deprectiated)
    if (dictGet(data, 'type').indexOf('UniqueMonster') === 0) {
      data.set('type', 'CustomMonster' + data.get('type')!.substring('UniqueMonster'.length));
    }

    // Find base type
    const game = Game.get();
    const quest = game.currentQuest!;
    const type = dictGet(data, 'type');

    this.monsterData = (game.cd.tryGet(MonsterData, type) ?? null) as MonsterData;

    // Check if type is a special quest specific type
    const typeComponent = quest.qd.components.get(type);
    if (typeComponent instanceof QuestData.CustomMonster) {
      this.monsterData = new QuestMonster(typeComponent);
    }

    // If we have already selected an activation find it
    if (data.has('activation')) {
      const activation = data.get('activation')!;
      let saveActivation = (game.cd.tryGet(ActivationData, activation) ?? null) as ActivationData;
      // Activations can be specific to the quest
      if (quest.qd.components.has(activation)) {
        const component = quest.qd.components.get(activation);
        saveActivation = new QuestActivation((component instanceof QuestData.Activation ? component : null) as QuestData.Activation);
      }

      this.currentActivation = new ActivationInstance(saveActivation, this.monsterData.name.translate());
    }
  }

  // Valkyrie: Quest.cs Monster.GetIdentifier
  getIdentifier(): string {
    return this.monsterData.sectionName + ':' + this.duplicate;
  }

  // Valkyrie: Quest.cs Monster.GetMonster
  static getMonster(identifier: string): Monster | null {
    const game = Game.get();
    const parts = identifier.split(':');
    if (parts.length !== 2) return null;
    const d = intTryParse(parts[1]).value;
    for (const m of game.currentQuest!.monsters) {
      if (m.monsterData.sectionName === parts[0] && m.duplicate === d) {
        return m;
      }
    }

    return null;
  }

  // Valkyrie: Quest.cs Monster.GetHealth
  getHealth(): number {
    return (
      Mathf.roundToInt(Math.fround(this.monsterData.healthBase + Math.fround(Game.get().currentQuest!.getHeroCount() * this.monsterData.healthPerHero))) +
      this.healthMod
    );
  }

  // Save monster data to string
  // Valkyrie: Quest.cs Monster.ToString
  toString(): string {
    const nl = NewLine;

    // Section name must be unique
    let r = '[Monster' + this.monsterData.sectionName + this.duplicate + ']' + nl;
    r += 'activated=' + boolToString(this.activated) + nl;
    r += 'type=' + this.monsterData.sectionName + nl;
    r += 'minionStarted=' + boolToString(this.minionStarted) + nl;
    r += 'masterStarted=' + boolToString(this.masterStarted) + nl;
    r += 'unique=' + boolToString(this.unique) + nl;
    r += 'uniqueText=' + this.uniqueText.toString() + nl;
    r += 'uniqueTitle=' + this.uniqueTitle.toString() + nl;
    r += 'damage=' + this.damage + nl;
    r += 'duplicate=' + this.duplicate + nl;
    r += 'healthmod=' + this.healthMod + nl;
    r += 'spawnEventName=' + (this.spawnEventName ?? '') + nl;
    // Save the activation (currently doesn't save the effect string)
    if (this.currentActivation !== null) {
      r += 'activation=' + this.currentActivation.ad.sectionName + nl;
    }

    return r;
  }
}
