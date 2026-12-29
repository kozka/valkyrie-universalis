// Not ported from Valkyrie (29 December 2026): one game of a Descent adventure or a DooM mission played by made-up heroes
// or marines, for the editor's analysis (analyze.ts); simulate.ts is its like for Mansions. The app's part follows
// Valkyrie with variables of its own, never through the engine's Game, which holds the quest being edited: a stack of
// events, the first of a button's events whose tests pass or one at random, a spawn joining the group its monster
// already has (whose defeat keeps the first spawn's name), a hero then a random group in turns, the morale and NoMorale,
// the end of the round and its perils. The table's part is a guess: heroes with the dice of the core box on the map's
// squares, monsters that come for the nearest and strike. What a text tells the heroes to suffer is not read, nor are
// skills, search cards, conditions, line of sight or the space big monsters take. Pure: no DOM.
import { Game, MonsterData, QuestButtonAction, QuestData, VarOperation, type QuestButtonData, type VarTests } from '@universalis/engine';
import { squareAt, type SquareMap } from './squares.ts';
import type { Kind, RunResult, SimOptions, Spend } from './simulate.ts';
import { applied, createChoices, interesting, operandOf, passes, translated, words } from './table.ts';

/** What only a Descent or DooM game has to tell. */
export interface DescentRun {
  /** Times a hero was knocked out (a marine fragged), and by which monsters. */
  knockouts: number;
  knockedBy: Map<string, number>;
  /** Spawns that joined another's group though a trigger waits for their own defeat, with the spawn whose name the group keeps. */
  joined: Map<string, string>;
  /** The morale fell below 0 and nothing answered it. */
  noDefeat: boolean;
  /** Turns of heroes on their feet, and those with nothing but steps. */
  turns: number;
  marched: number;
  /** Rounds the toughest unique monster stood on the board, and its spawn. */
  boss: { spawn: string; rounds: number } | null;
}

/** A table's minutes (aloud, discussing). */
const MINUTES = { move: 0.5, interact: 0.8, attack: 1, wordsPerMinute: 130, roll: 0.5, spawn: 0.8, activation: 0.7, figure: 0.4, peril: 1, roundTalk: 0.5 };

const PASS_WORDS = ['superac', 'superad', 'pasa', 'éxito', 'exito', 'consigu', 'pass', 'success', 'succeed'];
const FAIL_WORDS = ['falla', 'fallo', 'fracas', 'fail'];
/** A mission's own report of how it ended (DooM's objective token offers both). */
const DEFEAT = /\b(derrota|defeat|derrotados|heroes defeated|lose|perdido)\b/i;
/** An event's name that tells of a defeat. */
const LOST = /defeat(?!ed)|derrota(?!d)|lost|lose/i;
/** Gray and black dice against an attribute of 1 to 5; the table sends whoever does best. */
const TEST_CHANCE = 0.6;

/** Faces of the dice: hearts and surges; the blue one misses with its X. Defence: shields. */
type Face = [hearts: number, surges: number];
const DICE: Record<string, (Face | null)[]> = {
  blue: [null, [2, 1], [2, 0], [2, 0], [1, 0], [1, 1]],
  red: [[1, 0], [2, 0], [2, 0], [2, 0], [3, 0], [3, 1]],
  yellow: [[1, 1], [1, 0], [2, 0], [2, 0], [0, 1], [1, 1]],
  doomRed: [[0, 0], [1, 0], [1, 0], [1, 0], [2, 0], [2, 0]],
  doomBlack: [[1, 0], [1, 0], [2, 0], [2, 0], [2, 0], [3, 0]],
};
const SHIELDS: Record<string, number[]> = {
  brown: [0, 0, 0, 1, 1, 2],
  gray: [0, 1, 1, 1, 2, 3],
  black: [0, 2, 2, 2, 3, 4],
  // DOOM defends with a card: mostly a shield or none, and now and then a dodge
  card: [0, 0, 1, 1, 2, 9],
};

interface Fighter {
  life: number;
  speed: number;
  attack: string[];
  /** Squares its attack reaches: 1 is a blow. */
  reach: number;
  defence: string[];
  /** Attacks in one activation. */
  attacks?: number;
}

/** One hero of each archetype, with the weapon it starts with (Descent's core box). */
const HEROES: (Fighter & { healer?: boolean })[] = [
  { life: 12, speed: 4, attack: ['blue', 'red'], reach: 1, defence: ['gray'] },
  { life: 10, speed: 4, attack: ['blue', 'yellow'], reach: 1, defence: ['gray'], healer: true },
  { life: 8, speed: 4, attack: ['blue', 'yellow'], reach: 4, defence: ['gray'] },
  { life: 8, speed: 5, attack: ['blue', 'yellow'], reach: 4, defence: ['gray'] },
];
/** What is not played (skills, surges, shop items and search cards, fatigue, standing out of sight) told in hearts: what a
 * hero's hit adds and what a blow on a hero or a marine loses. Set so that the store's adventures with 20 games or more are
 * won about as often as their players win them (analysis-calibration.test.ts). */
const POWER = 3;
const GUARD = 2.5;
const MARINE_GUARD = 2;
const MARINE: Fighter = { life: 10, speed: 5, attack: ['doomRed', 'doomRed', 'doomBlack'], reach: 5, defence: ['card'] };

/** Act I monsters by their size, as the cards of the core box go: a minion's life and a master's, and the group's figures. */
const MONSTERS: Record<string, { minion: Fighter; master: number; group: (heroes: number) => [minions: number, masters: number] }> = {
  small: { minion: { life: 3, speed: 4, attack: ['blue', 'yellow'], reach: 1, defence: ['gray'] }, master: 5, group: (n) => [Math.max(2, n), 1] },
  medium: { minion: { life: 4, speed: 4, attack: ['blue', 'red'], reach: 1, defence: ['gray'] }, master: 6, group: (n) => [Math.max(1, n - 1), 1] },
  huge: { minion: { life: 6, speed: 3, attack: ['blue', 'red'], reach: 1, defence: ['gray', 'brown'] }, master: 9, group: (n) => (n <= 2 ? [1, 0] : n === 3 ? [0, 1] : [1, 1]) },
  massive: { minion: { life: 7, speed: 3, attack: ['blue', 'red'], reach: 1, defence: ['gray', 'gray'] }, master: 10, group: (n) => (n <= 2 ? [1, 0] : n === 3 ? [0, 1] : [1, 1]) },
  lieutenant: { minion: { life: 12, speed: 4, attack: ['blue', 'red'], reach: 1, defence: ['gray', 'gray'] }, master: 12, group: () => [0, 1] },
};
/** DOOM's demons, some of them estimated from their activations and what players tell. */
const DEMONS: Record<string, Fighter> = {
  MonsterImp: { life: 3, speed: 4, attack: ['doomRed', 'doomRed'], reach: 4, defence: ['card'] },
  MonsterPossessed: { life: 5, speed: 4, attack: ['doomRed', 'doomRed', 'doomRed'], reach: 5, defence: ['card'] },
  MonsterCacoDemon: { life: 6, speed: 5, attack: ['doomRed', 'doomRed', 'doomRed'], reach: 4, defence: ['card'] },
  MonsterPinky: { life: 7, speed: 5, attack: ['doomBlack', 'doomRed', 'doomRed'], reach: 1, defence: ['card'] },
  MonsterRevenant: { life: 9, speed: 5, attack: ['doomRed', 'doomRed', 'doomBlack'], reach: 5, defence: ['card'], attacks: 2 },
  MonsterMancubus: { life: 12, speed: 4, attack: ['doomRed', 'doomRed', 'doomRed', 'doomRed'], reach: 5, defence: ['card'] },
  MonsterBaron_of_Hell: { life: 13, speed: 5, attack: ['doomBlack', 'doomBlack', 'doomRed'], reach: 1, defence: ['card'] },
  MonsterCyberDemon: { life: 18, speed: 5, attack: ['doomRed', 'doomRed', 'doomRed', 'doomRed'], reach: 6, defence: ['card'] },
};
/** The perils' levels (their variables) and the hearts each costs: how many heroes, how much. */
const PERILS: [string, (heroes: number) => number, number][] = [
  ['$perilMinor', () => 1, 1],
  ['$perilMajor', (n) => Math.ceil(n / 2), 1],
  ['$perilDeadly', (n) => Math.ceil(n / 2), 2],
];
/** Rounds after which a game is cut short. */
const MAX_ROUNDS = 30;

interface Hero {
  stats: Fighter & { healer?: boolean };
  square: number | null;
  hurt: number;
  down: boolean;
  potions: number;
  target: string | null;
  /** Moves left to reach a target the map does not join. */
  across: number;
}

interface Group {
  type: string;
  /** The spawn whose name its defeat calls: the first that brought this monster. */
  spawn: string;
  unique: boolean;
  activated: boolean;
}

interface Figure {
  group: Group;
  stats: Fighter;
  master: boolean;
  unique: boolean;
  square: number | null;
  hurt: number;
  /** The spawn that brought it. */
  spawn: string;
}

/** An event waiting to run: which led to it, and whether the lost morale did. */
interface Queued {
  name: string;
  from: Queued | null;
  lost: boolean;
}

/** The heroes' variables (#HeroSyndrael) the quest's tests read. */
function heroesRead(components: QuestData['components']): string[] {
  const out = new Set<string>();
  for (const c of components.values()) {
    if (!(c instanceof QuestData.Event)) continue;
    for (const tests of [c.tests, ...c.buttons.map((b) => b.condition)])
      for (const t of tests?.varTestsComponents ?? []) if (t instanceof VarOperation && t.var.startsWith('#Hero')) out.add(t.var);
  }
  return [...out];
}

export function isDoom(qd: QuestData): boolean {
  return qd.quest.packs.includes('DooM');
}

export function simulateDescent(qd: QuestData, map: SquareMap, options: SimOptions): RunResult & { descent: DescentRun } {
  const { heroes, profile, random, trace } = options;
  const maxRounds = options.maxRounds ?? MAX_ROUNDS;
  const doom = isDoom(qd);
  const components = qd.components;
  const byTrigger = new Map<string, string[]>();
  for (const c of components.values()) {
    if (c instanceof QuestData.Event && c.trigger.length > 0) byTrigger.set(c.trigger, [...(byTrigger.get(c.trigger) ?? []), c.sectionName]);
  }

  // Valkyrie: Game.EndSelection: the morale starts at the number of heroes
  const vars = new Map<string, number>([
    ['#heroes', heroes],
    ['#round', 1],
    ['$%morale', heroes],
  ]);
  for (const pack of qd.quest.packs) vars.set('#' + pack, 1);
  // Valkyrie sets #Hero… for the heroes chosen: a table that plays an adventure of a hero's own takes that hero
  for (const hero of heroesRead(components).slice(0, heroes)) vars.set(hero, 1);
  let varsVersion = 0;
  const changedAt = new Map<string, number>();
  const onBoard = new Set<string>();
  const open = new Set<number>();
  /** Valkyrie keeps the monster a spawn chose for the whole game. */
  const selected = new Map<string, string>();
  const spawned = new Set<string>();
  const groups: Group[] = [];
  const figures: Figure[] = [];
  const uiQueue: string[] = [];
  const readTexts = new Set<string>();
  const tokenTried = new Map<string, { at: number; nothing: boolean; strikes: number; seen: number }>();
  const skipped = new Map<string, boolean>();
  const quotaDone = new Map<string, number>();

  const descent: DescentRun = { knockouts: 0, knockedBy: new Map(), joined: new Map(), noDefeat: false, turns: 0, marched: 0, boss: null };
  const result: RunResult & { descent: DescentRun } = {
    ending: 'rounds',
    endEvent: null,
    endVia: null,
    rounds: 0,
    minutes: 0,
    actions: { total: 0, move: 0, interact: 0, wasted: 0, idle: 0, fight: 0, carry: 0 },
    perRound: [],
    pressed: new Set(),
    shown: new Set(),
    firstRound: new Map(),
    leftOnBoard: [],
    vars,
    gaps: [],
    spent: { read: 0, roll: 0, spawn: 0, puzzle: 0, carry: 0, fight: 0, interact: 0, move: 0, talk: 0, mythos: 0, monsters: 0 },
    descent,
  };
  let round = 1;
  let ended = false;
  let minutes = 0;
  let novelties = 0;
  let newSoFar = 0;
  let kinds: Partial<Record<Kind, number>> = {};
  let somethingNew = false;
  let skippedNew = false;
  let quietRounds = 0;
  /** Rounds in a row fighting with nothing new met. */
  let pinned = 0;
  /** The start or the end of a round, whose texts are the app's threat and not something the heroes found. */
  let threatening = false;
  const spend = (kind: Spend, m: number): void => {
    minutes += m;
    result.spent[kind] += m;
  };
  const novel = (kind: Kind): void => {
    kinds[kind] = (kinds[kind] ?? 0) + 1;
    newSoFar++;
    somethingNew = true;
    if (kind !== 'mythos') novelties++;
  };
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;

  const value = (name: string): number => vars.get(name) ?? 0;
  const test = (tests: VarTests | null): boolean => passes(tests, value, random);
  const perform = (ops: readonly VarOperation[] | null): void => {
    for (const op of ops ?? []) {
      if (op.var.length === 0 || op.operation.length === 0 || op.value.length === 0 || op.var.startsWith('#')) continue;
      const before = value(op.var);
      const after = applied(op.operation, before, operandOf(op, value, random));
      vars.set(op.var, after);
      if (after !== before) {
        varsVersion++;
        changedAt.set(op.var, varsVersion);
        somethingNew = true;
      }
    }
  };

  // ------------------------------------------------------------------ The board: squares, figures and steps
  const starting = Math.floor(random() * 4);
  const team: Hero[] = Array.from({ length: heroes }, (_, i) => ({
    stats: doom ? { ...MARINE, life: heroes === 1 ? 15 : MARINE.life } : HEROES[(starting + i) % 4]!,
    square: null,
    hurt: 0,
    down: false,
    potions: 0,
    target: null,
    across: 0,
  }));
  const seen = new Int32Array(map.squares.length);
  const before = new Int32Array(map.squares.length);
  const queue = new Int32Array(map.squares.length);
  const taken = (except: Hero | Figure | null = null): Set<number> => {
    const out = new Set<number>();
    for (const h of team) if (h !== except && !h.down && h.square !== null) out.add(h.square);
    for (const f of figures) if (f !== except && f.square !== null) out.add(f.square);
    return out;
  };
  /** Steps from a square to every other (−1 when it cannot be reached), through open tiles and doors and round the blocked
   * squares; `before` keeps the way. The arrays are used again by the next call. */
  const walk = (from: number, blocked: ReadonlySet<number>): Int32Array => {
    seen.fill(-1);
    seen[from] = 0;
    before[from] = from;
    let head = 0;
    let tail = 0;
    queue[tail++] = from;
    while (head < tail) {
      const s = queue[head++]!;
      for (const step of map.near[s]!) {
        if (seen[step.to] !== -1 || !open.has(step.to) || blocked.has(step.to) || step.doors.some((d) => onBoard.has(d))) continue;
        seen[step.to] = seen[s]! + 1;
        before[step.to] = s;
        queue[tail++] = step.to;
      }
    }
    return seen;
  };
  const enemySquares = (): Set<number> => new Set(figures.flatMap((f) => (f.square === null ? [] : [f.square])));
  const freeNear = (square: number | null): number | null => {
    if (open.size === 0) return null;
    const from = square !== null && open.has(square) ? square : square !== null ? squareAt(map, map.squares[square]!.x, map.squares[square]!.y, open) : [...open][0]!;
    if (from === null) return null;
    const busy = taken();
    if (!busy.has(from)) return from;
    const steps = walk(from, new Set());
    let best: number | null = null;
    for (const id of open) if (steps[id]! >= 0 && !busy.has(id) && (best === null || steps[id]! < steps[best]!)) best = id;
    return best;
  };
  /** Walks a figure up to `speed` steps to the nearest free square within reach of any of the goals. */
  const walkTo = (who: Hero | Figure, goals: ReadonlySet<number>, reach: number, speed: number, blocked: ReadonlySet<number>): 'there' | 'nearer' | 'no way' => {
    const from = who.square!;
    // The squares from which a goal is within reach, by steps (walls count)
    const within = new Set<number>();
    for (const goal of goals) {
      const steps = walk(goal, new Set());
      for (const id of open) if (steps[id]! >= 0 && steps[id]! <= reach) within.add(id);
    }
    if (within.has(from)) return 'there';
    const steps = walk(from, blocked);
    const busy = taken(who);
    let best = -1;
    for (const id of within) if (steps[id]! > 0 && !busy.has(id) && (best < 0 || steps[id]! < steps[best]!)) best = id;
    if (best < 0) return 'no way';
    const there = steps[best]! <= speed;
    while (steps[best]! > speed || (best !== from && busy.has(best))) best = before[best]!;
    who.square = best;
    return there ? 'there' : 'nearer';
  };

  const boardChanged = (): void => {
    open.clear();
    for (const name of onBoard) for (const id of map.byTile.get(name) ?? []) open.add(id);
    // Whoever stood on a tile taken away goes to the nearest square left
    for (const who of [...team, ...figures]) if (who.square !== null && !open.has(who.square)) who.square = freeNear(who.square);
  };

  // ------------------------------------------------------------------ The app: events, spawns and the morale
  const monster = (type: string): MonsterData | undefined => {
    const custom = components.get(type);
    const base = custom instanceof QuestData.CustomMonster ? custom.baseMonster : type;
    return Game.get().cd.tryGet(MonsterData, base);
  };
  const traits = (type: string): string[] => {
    const custom = components.get(type);
    return [...(custom instanceof QuestData.CustomMonster ? custom.traits : []), ...(monster(type)?.traits ?? [])];
  };
  const demon = (type: string): Fighter | undefined => DEMONS[type] ?? DEMONS[monster(type)?.sectionName ?? ''];

  /** Valkyrie: Quest.AttemptMonsterMatch: the first of its kinds there is, or one at random with its traits, not one in play. */
  const chooseMonster = (spawn: QuestData.Spawn): string => {
    const known = selected.get(spawn.sectionName);
    if (known !== undefined) return known;
    let type = '';
    if (spawn.mTraitsPool.length + spawn.mTraitsRequired.length === 0) {
      for (const t of spawn.mTypes) {
        if (selected.has(t)) type = selected.get(t)!;
        else type = [t, 'Monster' + t].find((n) => components.has(n) || Game.get().cd.tryGet(MonsterData, n) !== undefined) ?? '';
        if (type !== '') break;
      }
      type ||= spawn.mTypes[0] ?? '';
    } else {
      const out = new Set([...spawn.mTypes, ...selected.values(), ...groups.map((g) => g.type)]);
      const fits = [...Game.get().cd.getAll(MonsterData)].filter(
        ([name, m]) => !out.has(name) && spawn.mTraitsRequired.every((t) => m.containsTrait(t)) && (spawn.mTraitsPool.length === 0 || spawn.mTraitsPool.some((t) => m.containsTrait(t))),
      );
      type = fits.length > 0 ? pick(fits)[0] : 'Monster';
    }
    selected.set(spawn.sectionName, type);
    return type;
  };

  /** The figures a spawn puts on the board: in its places for this many heroes, or the card's group by its place. */
  const place = (spawn: QuestData.Spawn, group: Group, again: boolean): void => {
    const own = traits(group.type);
    const size = own.includes('lieutenant') ? 'lieutenant' : (['massive', 'huge', 'medium', 'small'].find((s) => own.includes(s)) ?? 'medium');
    const card = MONSTERS[size]!;
    const fiend = demon(group.type);
    const [minions, masters] = card.group(heroes);
    const places = (spawn.placement[heroes] ?? []).map((n) => components.get(n)).filter((p): p is QuestData.MPlace => p instanceof QuestData.MPlace);
    const list = places.map((p) => ({ x: p.location.x, y: p.location.y, master: p.master }));
    if (list.length === 0) {
      const last = [...onBoard].reverse().find((n) => (map.byTile.get(n)?.length ?? 0) > 0);
      const there = spawn.locationSpecified ? spawn.location : last !== undefined ? map.squares[pick(map.byTile.get(last)!)]! : { x: 0, y: 0 };
      // A spawn that comes back is a reinforcement: one or two figures
      const many = spawn.unique ? 1 : Math.min(again ? 2 : Infinity, fiend !== undefined ? heroes : minions + masters);
      for (let i = 0; i < many; i++) list.push({ x: there.x, y: there.y, master: i < masters || spawn.unique });
    }
    // The card's limit, with what the group has on the board; a scenario's own places stand for it when they are fewer
    const limit = fiend !== undefined ? 8 : Math.max(minions + masters, size === 'lieutenant' ? list.length : 0);
    const room = Math.max(spawn.unique ? 1 : 0, limit - figures.filter((f) => f.group === group).length);
    list.sort((a, b) => Number(b.master) - Number(a.master));
    let leader = spawn.unique;
    for (const p of list.slice(0, room)) {
      const base: Fighter = fiend ?? { ...card.minion, life: p.master || leader ? card.master : card.minion.life, reach: own.includes('ranged') ? 4 : card.minion.reach };
      const extra = leader ? Math.round(spawn.uniqueHealthBase + heroes * spawn.uniqueHealthHero) : 0;
      const near = squareAt(map, p.x, p.y, open);
      figures.push({ group, stats: { ...base, life: base.life + extra }, master: p.master || leader, unique: leader, square: freeNear(near), hurt: 0, spawn: spawn.sectionName });
      leader = false;
    }
    spend('spawn', MINUTES.spawn);
    novel('monster');
  };

  const spawnMonsters = (spawn: QuestData.Spawn): void => {
    const again = spawned.has(spawn.sectionName);
    spawned.add(spawn.sectionName);
    const type = chooseMonster(spawn);
    let group = groups.find((g) => g.type === type);
    if (group === undefined) {
      group = { type, spawn: spawn.sectionName, unique: spawn.unique, activated: spawn.activated };
      groups.push(group);
    } else {
      if (group.spawn !== spawn.sectionName && ['Defeated', 'DefeatedUnique'].some((t) => byTrigger.has(t + spawn.sectionName))) descent.joined.set(spawn.sectionName, group.spawn);
      if (spawn.unique) group.unique = true;
    }
    vars.set('#monsters', groups.length);
    place(spawn, group, again);
  };

  const add = (name: string): void => {
    const c = components.get(name);
    if (c === undefined) return;
    if (c instanceof QuestData.QItem) {
      novel('item');
      return;
    }
    if (onBoard.has(name)) return;
    onBoard.add(name);
    if (c instanceof QuestData.Tile) {
      novel('place');
      boardChanged();
    } else if (c instanceof QuestData.Token || c instanceof QuestData.Door) {
      if (interesting(c)) novel('token');
      result.shown.add(name);
    } else if (c instanceof QuestData.UI) {
      spend('read', words(translated(c, 'uitext')) / MINUTES.wordsPerMinute);
      if (c.enableClick) uiQueue.push(name);
    }
  };
  /** The event whose shop is open: its buttons stay until something removes #shop. */
  let shop: Queued | null = null;

  const dropGroups = (gone: (g: Group) => boolean): void => {
    for (const g of groups.filter(gone)) {
      groups.splice(groups.indexOf(g), 1);
      for (const f of figures.filter((x) => x.group === g)) figures.splice(figures.indexOf(f), 1);
    }
    vars.set('#monsters', groups.length);
  };
  const remove = (name: string): void => {
    const all = (kind: abstract new (...args: never[]) => QuestData.QuestComponent) => {
      for (const n of [...onBoard]) if (components.get(n) instanceof kind) onBoard.delete(n);
    };
    const tiles = name === '#tiles' || name === '#boardcomponents' || components.get(name) instanceof QuestData.Tile;
    if (name === '#monsters') dropGroups(() => true);
    else if (name === '#shop') shop = null;
    else if (name === '#boardcomponents') {
      onBoard.clear();
      shop = null;
    }
    else if (name === '#uicomponents') all(QuestData.UI);
    else if (name === '#tokens') all(QuestData.Token);
    else if (name === '#tiles') all(QuestData.Tile);
    else if (name === '#doors') all(QuestData.Door);
    else {
      onBoard.delete(name);
      // Valkyrie: Quest.Remove of a spawn takes every group of the monster it chose
      if (selected.has(name)) dropGroups((g) => g.type === selected.get(name));
    }
    if (tiles) boardChanged();
  };

  const stack: Queued[] = [];
  let running: Queued | null = null;
  const push = (name: string, from: Queued | null, lost: boolean): void => {
    const c = components.get(name);
    const enabled = name.toLowerCase().endsWith('.ini') || (c instanceof QuestData.Event && test(c.tests));
    if (enabled) stack.push({ name, from, lost: lost || (from?.lost ?? false) });
  };
  /** Valkyrie: EventManager.EventTriggerType: every event of the trigger on the stack, the last of them to run first. */
  const trigger = (kind: string): void => {
    for (const name of byTrigger.get(kind) ?? []) push(name, null, kind === 'NoMorale');
  };

  /** The same with nothing running: each starts as it is queued, so that the next is tested after it. */
  const fire = (kind: string): void => {
    for (const name of byTrigger.get(kind) ?? []) {
      push(name, null, kind === 'NoMorale');
      settle();
    }
  };

  /** How low the morale was when NoMorale was last answered: it starts once for each loss. */
  let answered = 0;
  const checkMorale = (): void => {
    const morale = value('$%morale');
    if (morale >= 0) answered = 0;
    else if (morale < answered) {
      answered = morale;
      if (!byTrigger.has('NoMorale')) {
        // Nothing ends the game: a table would know it has lost
        descent.noDefeat = true;
        result.ending = 'eliminated';
        ended = true;
      } else trigger('NoMorale');
    }
  };

  const finish = (e: Queued): void => {
    ended = true;
    result.endEvent = e.name;
    result.endVia = e.from?.name ?? null;
    result.ending = e.lost || value('$%morale') < 0 ? 'eliminated' : 'end';
  };

  const { choose, readsOf, endsGame } = createChoices({
    defeat: DEFEAT,
    retries: true,
    components,
    random,
    passWords: PASS_WORDS,
    failWords: FAIL_WORDS,
    passChance: () => TEST_CHANCE,
    test,
    ran: (name) => result.firstRound.has(name),
    met: (name) => result.shown.has(name) || onBoard.has(name),
    busy: () => wanted().some((n) => !concludes(n)),
    rolled: () => spend('roll', MINUTES.roll),
    decided: () => novel('decision'),
    leftForLater: () => {
      skippedNew = true;
    },
    ...(trace !== undefined ? { trace } : {}),
  });
  /** Whether a token ends the mission: its exit, or where the table tells how it ended. */
  const concludes = (name: string): boolean => (components.get(name) as QuestData.Event).buttons.some((b) => b.eventNames.some(endsGame));

  /** Valkyrie: EventManager.TriggerEvent and the window it opens. */
  const runEvent = (e: Queued): void => {
    if (e.name.toLowerCase().endsWith('.ini')) {
      ended = true;
      result.ending = e.lost ? 'eliminated' : 'quest-change';
      result.endEvent = e.from?.name ?? null;
      return;
    }
    const c = components.get(e.name) as QuestData.Event;
    if (!test(c.tests)) return;
    trace?.push(`  ${e.name}`);
    if (!result.firstRound.has(e.name)) result.firstRound.set(e.name, round);
    perform(c.operations);
    checkMorale();
    if (ended) return;
    for (const a of c.addComponents) add(a);
    if (c instanceof QuestData.Spawn) spawnMonsters(c);
    for (const r of c.removeComponents) remove(r);
    if (c.display) {
      const length = words(translated(c, 'text'));
      spend('read', length / MINUTES.wordsPerMinute);
      if (!readTexts.has(e.name) && length >= 15) {
        readTexts.add(e.name);
        novel(threatening ? 'mythos' : 'story');
      }
    }
    if (c.addComponents.filter((a) => components.get(a) instanceof QuestData.QItem).length > 1) shop = e;
    answer(e, c);
  };

  /** The button pressed in an event's window, or in its shop, and what follows (Valkyrie: EventManager.EndEvent). */
  const answer = (e: Queued, c: QuestData.Event): void => {
    const usable = (b: QuestButtonData) => b.conditionFailedAction === QuestButtonAction.NONE || test(b.condition);
    const shown = c.buttons.filter(usable);
    let button: QuestButtonData | null;
    if (c.quota > 0 && c.buttons.length >= 2) {
      const successes = (quotaDone.get(e.name) ?? 0) + 1 + Math.floor(random() * 2);
      quotaDone.set(e.name, successes);
      spend('roll', MINUTES.roll);
      button = successes >= c.quota ? c.buttons[0]! : c.buttons[1]!;
      if (successes < c.quota) skippedNew = true;
    } else button = c.display ? choose(c, shown, null) : (shown[0] ?? null);
    if (button !== null) perform(button.operations);
    if (value('$end') !== 0) {
      finish(e);
      return;
    }
    const next = (button?.eventNames ?? []).filter((n) => n.toLowerCase().endsWith('.ini') || (components.get(n) instanceof QuestData.Event && test((components.get(n) as QuestData.Event).tests)));
    if (next.length > 0) push(c.randomEvents ? pick(next) : next[0]!, e, false);
    // Valkyrie: EventManager.AddCustomTriggers: a variable named @x (or $@x) set above 0 goes back to 0 and starts Varx
    for (const [key, v] of [...vars]) {
      const custom = key.startsWith('@') ? 'Var' + key.substring(1) : key.startsWith('$@') ? 'Var$' + key.substring(2) : null;
      if (custom === null || v <= 0) continue;
      vars.set(key, 0);
      trigger(custom);
    }
  };

  /** Runs what waits, and presses the scenario's own UI elements in turn, the topmost first, as a table reads a story. */
  const settle = (): void => {
    if (running !== null) return;
    for (let guard = 0; guard < 2000 && !ended; guard++) {
      running = stack.pop() ?? null;
      if (running === null && shop !== null && guard < 200) {
        answer(shop, components.get(shop.name) as QuestData.Event);
        continue;
      }
      if (running === null) {
        // A screen with no board under it holds the table until it is left: what stayed on it is pressed again
        if (uiQueue.length === 0 && open.size === 0 && guard < 200) uiQueue.push(...[...onBoard].filter((n) => components.get(n) instanceof QuestData.UI));
        const name = uiQueue.pop();
        if (name === undefined) break;
        const ui = components.get(name) as QuestData.UI;
        if (!onBoard.has(name) || (ui.buttons.every((b) => b.eventNames.length === 0) && ui.operations.length === 0)) continue;
        running = { name, from: null, lost: value('$%morale') < 0 };
      }
      runEvent(running);
    }
    running = null;
  };

  // ------------------------------------------------------------------ The table: heroes and monsters
  const roll = (dice: string[], bonus: number, surge: number): number => {
    let hearts = 0;
    for (const die of dice) {
      const face = pick(DICE[die]!);
      if (face === null) return 0;
      hearts += face[0] + face[1] * surge;
    }
    return hearts + bonus;
  };
  const shields = (dice: string[]): number => dice.reduce((s, die) => s + pick(SHIELDS[die]!), 0);

  /** Valkyrie: HeroDialog.defeated: the morale falls by one; NoMorale waits for the activation to end (settle). */
  const strike = (hero: Hero, hearts: number, by: string): void => {
    if (hero.down || hearts <= 0) return;
    hero.hurt += hearts;
    if (hero.hurt < hero.stats.life) return;
    hero.down = true;
    descent.knockouts++;
    descent.knockedBy.set(by, (descent.knockedBy.get(by) ?? 0) + 1);
    vars.set('$%morale', value('$%morale') - 1);
    varsVersion++;
    changedAt.set('$%morale', varsVersion);
    trace?.push(`R${round} hero ${team.indexOf(hero)} down by ${by}`);
    checkMorale();
  };

  const wound = (figure: Figure, hearts: number): void => {
    figure.hurt += hearts;
    if (figure.hurt < figure.stats.life) return;
    figures.splice(figures.indexOf(figure), 1);
    const { group } = figure;
    const wasUnique = group.unique;
    if (!figures.some((f) => f.group === group)) {
      groups.splice(groups.indexOf(group), 1);
      vars.set('#monsters', groups.length);
      // Valkyrie: MonsterDialog.Defeated: by the monster and then by the spawn, each run as it is queued
      for (const kind of wasUnique ? ['Defeated', 'DefeatedUnique'] : ['Defeated']) {
        for (const name of [group.type, group.spawn]) {
          fire(kind + name);
        }
      }
    } else if (figure.unique) {
      group.unique = false;
      for (const name of [group.type, group.spawn]) {
        fire('DefeatedUnique' + name);
      }
    }
  };

  /** Whether a table would go back to something it tried: only when what it reads has changed since. */
  const worthAgain = (name: string): boolean => {
    const tried = tokenTried.get(name);
    if (tried === undefined || !tried.nothing) return true;
    if (tried.strikes >= 2 && newSoFar === tried.seen) return false;
    return [...readsOf(name)].some((v) => (changedAt.get(v) ?? 0) > tried.at);
  };
  const goalsOf = (name: string): Set<number> => {
    const door = map.byDoor.get(name);
    if (door !== undefined) return new Set(door.filter((id) => open.has(id)));
    const c = components.get(name) as QuestData.Event;
    const square = squareAt(map, c.location.x, c.location.y, open);
    return new Set(square === null ? [] : [square]);
  };
  /** The tokens and doors on the board somebody could go for: a table in a hurry passes some searches by, and what ends the
   * mission (its exit, the token where its result is told) is left for last. */
  const wanted = (): string[] => {
    const out: string[] = [];
    const later: string[] = [];
    const last: string[] = [];
    for (const name of onBoard) {
      const c = components.get(name);
      if (!(c instanceof QuestData.Door || (c instanceof QuestData.Token && c.enableClick)) || !interesting(c) || !worthAgain(name)) continue;
      // Where only a defeat is told
      if (concludes(name) && c.buttons.every((b) => b.eventNames.length === 0 || b.eventNames.every((n) => LOST.test(n)))) continue;
      const search = c instanceof QuestData.Token && c.tokenName.startsWith('TokenSearch');
      if (search && !skipped.has(name)) skipped.set(name, random() < (profile === 'curious' ? 0 : profile === 'normal' ? 0.15 : 0.6));
      (concludes(name) ? last : skipped.get(name) === true ? later : out).push(name);
    }
    return [out, later, last].find((l) => l.length > 0) ?? [];
  };

  const press = (hero: Hero, name: string): boolean => {
    const c = components.get(name) as QuestData.Event;
    trace?.push(`R${round} ${team.indexOf(hero)} ${name}`);
    result.pressed.add(name);
    const version = varsVersion;
    const board = onBoard.size;
    somethingNew = false;
    skippedNew = false;
    if (c instanceof QuestData.Token && c.tokenName.startsWith('TokenSearch')) hero.potions++;
    // DOOM: the medpacks heal whoever takes them
    if (c instanceof QuestData.Token && c.tokenName === 'Token_DM_MedPack') hero.hurt = Math.max(0, hero.hurt - 4);
    stack.push({ name, from: null, lost: false });
    settle();
    const nothing = !somethingNew && version === varsVersion && !skippedNew && board === onBoard.size;
    tokenTried.set(name, { at: varsVersion, nothing, strikes: nothing ? (tokenTried.get(name)?.strikes ?? 0) + 1 : 0, seen: newSoFar });
    if (nothing) result.actions.wasted++;
    return !nothing;
  };

  /** One action of a hero: what it did, or 'idle'. */
  const act = (hero: Hero, onwards: boolean): 'fight' | 'interact' | 'move' | 'idle' | 'nothing' => {
    // A healer mends who is worst off, nearby
    if (hero.stats.healer) {
      const worst = team.filter((h) => !h.down && h.hurt >= h.stats.life / 2).sort((a, b) => b.hurt - a.hurt)[0];
      if (worst !== undefined && figures.length > 0) {
        const steps = walk(hero.square!, new Set());
        if (worst.square !== null && steps[worst.square]! >= 0 && steps[worst.square]! <= 3) {
          worst.hurt = Math.max(0, worst.hurt - 1 - Math.floor(random() * 3));
          spend('fight', MINUTES.roll);
          return 'fight';
        }
      }
    }
    const steps = walk(hero.square!, new Set());
    const reachable = figures.filter((f) => f.square !== null && steps[f.square]! >= 0).map((f) => ({ f, steps: steps[f.square!]! }));
    const inReach = reachable.filter((x) => x.steps <= hero.stats.reach).sort((a, b) => a.f.stats.life - a.f.hurt - (b.f.stats.life - b.f.hurt));
    const strikeAt = (figure: Figure): 'fight' => {
      spend('fight', MINUTES.attack);
      let hearts = roll(hero.stats.attack, doom ? 0 : POWER, 1);
      if (hearts > 0) hearts = Math.max(0, hearts - shields(figure.stats.defence));
      // DOOM: a demon nearly dead falls to an execution, which mends the marine
      if (doom && figure.hurt + hearts < figure.stats.life && figure.hurt + hearts >= figure.stats.life * 0.7 && steps[figure.square!]! <= hero.stats.speed) {
        hearts = figure.stats.life;
        hero.hurt = Math.max(0, hero.hurt - 2);
        hero.square = figure.square;
      }
      trace?.push(`R${round} ${team.indexOf(hero)} hits ${figure.group.type} ${hearts}`);
      wound(figure, hearts);
      return 'fight';
    };
    // A table clears what is close before going on; one in a hurry only what stands in its way
    const close = reachable.filter((x) => x.steps <= (profile === 'direct' ? hero.stats.reach : 6)).sort((a, b) => a.steps - b.steps);
    const goals = wanted();
    // After a first blow, whoever has somewhere to go goes on, or monsters that keep coming would hold the table for ever
    const pressOn = onwards && goals.length > 0 && profile !== 'curious';
    if (inReach.length > 0 && !pressOn) return strikeAt(inReach[0]!.f);
    const chase = (figure: Figure): boolean => {
      const from = hero.square;
      walkTo(hero, new Set([figure.square!]), hero.stats.reach, hero.stats.speed, enemySquares());
      return hero.square !== from;
    };
    if (close.length > 0 && !pressOn && chase(close[0]!.f)) return 'move';
    const others = new Set(team.filter((h) => h !== hero).map((h) => h.target));
    const blocked = enemySquares();
    const distance = (name: string): number => {
      let best = Infinity;
      for (const id of goalsOf(name)) if (steps[id]! >= 0) best = Math.min(best, steps[id]!);
      return best;
    };
    const far = goals.map((name) => ({ name, steps: distance(name) })).sort((a, b) => a.steps - b.steps || random() - 0.5);
    const target = far.find((t) => !others.has(t.name)) ?? far[0];
    if (target !== undefined) {
      if (hero.target !== target.name) hero.across = 0;
      hero.target = target.name;
      const spots = goalsOf(target.name);
      if (spots.size === 0 || target.steps <= 1) {
        spend('interact', MINUTES.interact);
        return press(hero, target.name) ? 'interact' : 'nothing';
      }
      const from = hero.square;
      if (Number.isFinite(target.steps)) {
        walkTo(hero, spots, 1, hero.stats.speed, blocked);
        if (hero.square !== from) return 'move';
        // Somebody stands in the way
        if (reachable.length > 0 && chase(reachable.sort((a, b) => a.steps - b.steps)[0]!.f)) return 'move';
        return 'idle';
      }
      // Where the map does not join (a tile it does not know): straight on, as a table would
      const goal = map.squares[[...spots][0]!]!;
      const here = map.squares[from!]!;
      if (hero.across === 0) hero.across = Math.max(1, Math.ceil(Math.max(Math.abs(goal.x - here.x), Math.abs(goal.y - here.y)) / hero.stats.speed));
      hero.across--;
      if (hero.across === 0) hero.square = freeNear(goal.id);
      return 'move';
    }
    hero.target = null;
    if (reachable.length > 0 && chase(reachable.sort((a, b) => a.steps - b.steps)[0]!.f)) return 'move';
    // Monsters where nobody can walk to
    const lone = figures.find((f) => f.square !== null && steps[f.square]! < 0);
    if (lone !== undefined && reachable.length === 0) {
      hero.square = freeNear(lone.square);
      return 'move';
    }
    return 'idle';
  };

  const activate = (group: Group): void => {
    group.activated = true;
    spend('monsters', MINUTES.activation);
    for (const f of figures.filter((x) => x.group === group)) {
      if (ended || f.square === null) continue;
      spend('monsters', MINUTES.figure);
      const standing = team.filter((h) => !h.down && h.square !== null);
      if (standing.length === 0) return;
      // Two actions: it comes within reach of the nearest hero, and strikes once
      const squares = new Set(standing.map((h) => h.square!));
      const came = walkTo(f, squares, f.stats.reach, f.stats.speed * (doom ? 1 : 2), squares);
      const steps = walk(f.square, new Set());
      const near = standing.filter((h) => steps[h.square!]! >= 0 && steps[h.square!]! <= f.stats.reach).sort((a, b) => steps[a.square!]! - steps[b.square!]! || a.stats.life - a.hurt - (b.stats.life - b.hurt))[0];
      if (near === undefined || came === 'no way') continue;
      for (let i = 0; i < (f.stats.attacks ?? 1); i++) strike(near, Math.max(0, roll(f.stats.attack, 0, 1) - shields(near.stats.defence) - (doom ? MARINE_GUARD : GUARD)), group.type);
    }
    settle();
  };

  const start = (): number | null => {
    const entrance = [...onBoard].find((n) => map.entrances.has(n) && map.byTile.get(n)!.length > 0);
    const pad = [...onBoard].map((n) => components.get(n)).find((c): c is QuestData.Token => c instanceof QuestData.Token && c.tokenName === 'Token_DM_A_Teleport');
    if (doom && pad !== undefined) return squareAt(map, pad.location.x, pad.location.y, open);
    const tile = entrance ?? [...onBoard].find((n) => (map.byTile.get(n)?.length ?? 0) > 0);
    return tile === undefined ? null : map.byTile.get(tile)![0]!;
  };

  // ------------------------------------------------------------------ The game
  // Valkyrie: Game.QuestStartEvent: the first round's events wait under the start's
  trigger('StartRound');
  trigger('EventStart');
  settle();
  const from = start();
  for (const hero of team) hero.square = freeNear(from);

  const sinceBeat = team.map(() => 0);
  const bosses = new Map<string, number>();
  while (!ended && round <= maxRounds) {
    novelties = 0;
    kinds = {};
    const busy = team.map(() => false);
    const roundStart = minutes;
    let idle = 0;
    for (const g of groups) g.activated = false;
    for (const [who, hero] of team.entries()) {
      if (ended) break;
      hero.square ??= freeNear(start());
      const rises = hero.down && !doom;
      if (hero.down) {
        // It gets up with two red dice of life, and that is its turn; a marine comes back at the teleporter, whole, and plays
        hero.down = false;
        hero.hurt = doom ? 0 : Math.max(0, hero.stats.life - roll(['red', 'red'], 0, 0));
        hero.square = freeNear(doom ? start() : hero.square);
      }
      if (!rises) {
        const stood = { moved: 0, did: 0 };
        // A lone marine has two activations a round
        for (let action = 0; action < (doom && heroes === 1 ? 4 : 2) && !ended && !hero.down; action++) {
          if (hero.potions > 0 && hero.hurt > hero.stats.life / 2) {
            hero.potions--;
            hero.hurt = Math.max(0, hero.hurt - 3);
          }
          result.actions.total++;
          const did = hero.square === null ? 'idle' : act(hero, pinned >= 1 && action % 2 === 1 && stood.did > 0);
          if (did === 'fight') result.actions.fight++;
          else if (did === 'interact' || did === 'nothing') result.actions.interact++;
          else if (did === 'move') {
            result.actions.move++;
            stood.moved++;
            spend('move', MINUTES.move);
          } else {
            result.actions.idle++;
            idle++;
          }
          if (did === 'nothing') idle++;
          if (did === 'fight' || did === 'interact') {
            result.gaps.push(sinceBeat[who]!);
            sinceBeat[who] = 0;
            busy[who] = true;
            stood.did++;
          } else sinceBeat[who]!++;
        }
        descent.turns++;
        if (stood.moved > 0 && stood.did === 0) descent.marched++;
      }
      // Valkyrie: RoundController.HeroActivated: a random group that has not played yet
      const waiting = groups.filter((g) => !g.activated);
      if (!ended && waiting.length > 0) activate(pick(waiting));
    }
    for (let guard = 0; guard < 30 && !ended && groups.some((g) => !g.activated); guard++) activate(pick(groups.filter((g) => !g.activated)));
    spend('talk', MINUTES.roundTalk * heroes);
    if (ended) break;
    for (const f of figures) if (f.unique) bosses.set(f.spawn, (bosses.get(f.spawn) ?? 0) + 1);

    // Valkyrie: RoundController.EndRound, whose perils are events of the content with the trigger EndRound
    threatening = true;
    for (const [level, many, hearts] of PERILS) {
      if (value(level) <= 0) continue;
      vars.set(level, 0);
      novel('mythos');
      spend('mythos', MINUTES.peril);
      const standing = team.filter((h) => !h.down);
      for (let i = 0; i < Math.min(many(heroes), standing.length); i++) strike(standing.length > many(heroes) ? pick(standing) : standing[i]!, hearts, 'Peril');
    }
    trigger('EndRound');
    trigger('EndRound' + round);
    settle();
    if (ended) break;
    round++;
    vars.set('#round', round);
    fire('StartRound');
    threatening = false;
    result.perRound.push({ novelties, kinds, idleHeroes: busy.filter((b) => !b).length, monsters: figures.length, minutes: minutes - roundStart });
    pinned = figures.length > 0 && novelties === (kinds.monster ?? 0) ? pinned + 1 : 0;
    quietRounds = novelties === 0 && idle >= heroes * 2 ? quietRounds + 1 : 0;
    if (quietRounds >= 6 && !ended) {
      result.ending = 'stuck';
      break;
    }
  }
  for (const name of onBoard) {
    const c = components.get(name);
    if (!(c instanceof QuestData.Token) || !c.enableClick || !interesting(c)) continue;
    result.leftOnBoard.push({ name, why: skipped.get(name) === true ? 'look' : 'tried' });
  }
  for (const g of sinceBeat) if (g > 0) result.gaps.push(g);
  const longest = [...bosses].sort((a, b) => b[1] - a[1])[0];
  if (longest !== undefined) descent.boss = { spawn: longest[0], rounds: longest[1] };
  result.rounds = Math.min(round, maxRounds);
  result.minutes = minutes;
  return result;
}
