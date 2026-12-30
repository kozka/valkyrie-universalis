// What every template is made of: what one asks and what it gives (templates.ts), and the texts, places and links they
// share. Not in Valkyrie.
import { Game, MonsterData, QuestData, ValkyrieConstants } from '@universalis/engine';
import { playingDoom } from '../../screens/doom.ts';

export type TemplateGame = 'MoM' | 'D2E' | 'DooM';

export function templateGame(): TemplateGame {
  if (Game.get().gameType.typeName() !== ValkyrieConstants.typeDescent) return 'MoM';
  return playingDoom() ? 'DooM' : 'D2E';
}

/** What a template asks before it is made, besides its name. */
export type TemplateOption =
  /** One of these: EDITOR_TEMPLATE_<id>_<value>. */
  | { kind: 'choice'; id: string; values: string[] }
  | { kind: 'toggle'; id: string; on: boolean }
  /** The pieces already on the map that no event shows yet, to appear with it. */
  | { kind: 'reveals'; label?: string }
  /** A group of the scenario or a new one of a monster; `none` when it can go without. */
  | { kind: 'monsters'; id: string; none: boolean }
  /** The event that puts its piece on the board, without which it is never seen. */
  | { kind: 'appears'; id: 'appears' }
  /** The event that ends where this begins: its button, which leads nowhere yet, leads here. */
  | { kind: 'follows'; id: 'follows' };

export type Section = readonly [string, Record<string, string>];
export type Say = readonly [es: string, en: string];

export interface Made {
  sections: Section[];
  texts: Record<string, Say>;
  /** The component to select: the one to go on from. */
  select: string;
  /** What the event chosen in `appears` puts on the board. */
  pieces?: string[];
  /** What the event chosen in `follows` leads to. */
  entry?: string;
  pictures?: Placeholder[];
  /** What it changes in what was there. */
  after?: () => void;
}

export interface Ask {
  /** The name in the names of what it makes. */
  stem: string;
  /** The name as it was written, for the texts. */
  said: string;
  at: { x: number; y: number };
  /** Each option's value; a toggle's is '1' or ''. */
  opt: Record<string, string>;
  reveals: string[];
  /** The part of a name that says what an event does, in the language written in. */
  n: (es: string, en: string) => string;
}

export interface Template {
  id: string;
  games: TemplateGame[];
  /** The screens, which every game has, or the game's own. */
  group: 'screens' | 'game';
  /** The name it takes when none is written. */
  stem: Say;
  options: () => TemplateOption[];
  make: (ask: Ask) => Made;
}

export interface Placeholder {
  file: string;
  width: number;
  height: number;
  colour: string;
  /** Whether it says its size, to be changed for the author's own. */
  says: boolean;
}

/* What the texts are made of, as the editor's Styles write them (textStyles.ts) */

export const place = (text: string) => `<color=#FFD700>⪻${text}⪼</color>`;
export const gain = (text: string) => `<color=#7CFC00>«${text}»</color>`;
export const act = '<color=#7B68EE>{action}</color> ';
export const test = (skill: string, needs: string) => `\n<color=#BDB76B>━━━━⊱⋆⊰━━━━</color>\n<color=#00BFFF><b>{${skill}}</b></color>${needs}`;
export const GO_ON: Say = ['Continuar', 'Continue'];
export const NOT_NOW: Say = ['Ahora no', 'Not now'];
export const PASS: Say = ['Éxito', 'Pass'];
export const FAIL: Say = ['Fallo', 'Fail'];

/** What a scenario has: every event, to see what is taken. */
export function events(): QuestData.Event[] {
  return [...Game.get().currentQuest!.qd.components.values()].filter((c): c is QuestData.Event => c instanceof QuestData.Event);
}

export function eventOn(trigger: string): QuestData.Event | undefined {
  return events().find((e) => e.trigger === trigger);
}

/** The pieces of the map no event puts on the board: laid out by the author, waiting for something to reveal them. */
export function unshown(): string[] {
  const shown = new Set(events().flatMap((e) => e.addComponents));
  return [...Game.get().currentQuest!.qd.components.values()]
    .filter((c) => (c instanceof QuestData.Tile || c instanceof QuestData.Door || c instanceof QuestData.Token) && !shown.has(c.sectionName))
    .map((c) => c.sectionName);
}

/** The variables that say a key was found: asked for somewhere, for a search to give. */
export function keyVariables(): string[] {
  const found = new Set<string>();
  for (const e of events()) {
    for (const [name] of e.toString().matchAll(/\b(?:llave|key)_\w+/g)) found.add(name);
  }
  return [...found];
}

/** The events a piece can appear with, and the one it does unless told: the last of the start that sets the board. */
export function showingEvents(): { all: string[]; start: string } {
  const components = Game.get().currentQuest!.qd.components;
  const first = eventOn('EventStart');
  let start = first?.sectionName ?? '';
  const seen = new Set<string>();
  for (let e = first; e !== undefined && !seen.has(e.sectionName); ) {
    seen.add(e.sectionName);
    const [adds, removes] = [e.addComponents, e.removeComponents];
    if ([...adds, ...removes].some((name) => /^(Tile|Door|Token)/.test(name))) start = e.sectionName;
    // A screen goes on from its first button
    const on = [e, ...adds.map((name) => components.get(name)).filter((c) => c instanceof QuestData.UI)].flatMap((c) => c.buttons[0]?.eventNames ?? []);
    const next = components.get(on[0] ?? '');
    e = next instanceof QuestData.Event ? next : undefined;
  }
  return { all: events().filter((e) => e.typeDynamic === 'Event').map((e) => e.sectionName), start };
}

/** The events with a button that leads nowhere yet. */
export function openEnds(): string[] {
  return events()
    .filter((e) => (e.typeDynamic === 'Event' || e.typeDynamic === 'Spawn') && e.buttons.some((b) => b.eventNames.length === 0) && !e.toString().includes('$end,=,1'))
    .map((e) => e.sectionName);
}

export const APPEARS: TemplateOption = { kind: 'appears', id: 'appears' };
export const FOLLOWS: TemplateOption = { kind: 'follows', id: 'follows' };

/** What a chain that is to come first needs: it takes the scenario's start, whose events come after the chain. */
export function becomesStart(): { next: string; after?: () => void } {
  const start = eventOn('EventStart');
  return start === undefined ? { next: '' } : { next: start.sectionName, after: () => void (start.trigger = '') };
}

export const num = (n: number) => String(Math.fround(n));
export const on = (at: { x: number; y: number }) => ({ xposition: num(at.x), yposition: num(at.y) });

export function names(list: string[], and: string): string {
  const said = list.map((t) => `{c:${t}}`);
  return said.length < 2 ? (said[0] ?? '') : said.slice(0, -1).join(', ') + ' ' + and + ' ' + said.at(-1)!;
}

/** What to say is placed when these appear, in each language; '' when nothing does. */
export function placing(reveals: string[], game: TemplateGame): Say {
  const tiles = reveals.filter((r) => r.startsWith('Tile'));
  const others = reveals.length > tiles.length;
  if (reveals.length === 0) return ['', ''];
  const many = tiles.length > 1;
  const es = [
    tiles.length === 0 ? '' : (game === 'MoM' ? (many ? 'los módulos ' : 'el módulo ') : many ? 'las piezas ' : 'la pieza ') + names(tiles, 'y'),
    others ? (tiles.length === 0 ? 'las fichas en los lugares señalados' : 'las fichas señaladas') : '',
  ].filter((s) => s !== '');
  const en = [tiles.length === 0 ? '' : `the ${names(tiles, 'and')} ${many ? 'tiles' : 'tile'}`, others ? 'the tokens as indicated' : ''].filter((s) => s !== '');
  const said: Say = ['Coloca ' + es.join(' y '), 'Place ' + en.join(' and ')];
  return game === 'MoM' ? ['\n\n' + place(said[0]), '\n\n' + place(said[1])] : ['\n\n' + said[0] + '.', '\n\n' + said[1] + '.'];
}

/** The monsters an option chose: the event that brings them, and a new group with its texts when it is one. */
export function monsters(value: string, stem: string, at: { x: number; y: number }, game: TemplateGame): { event: string; sections: Section[]; texts: Record<string, Say> } {
  if (value === '' || value.startsWith('Spawn')) return { event: value, sections: [], texts: {} };
  const name = 'Spawn' + stem;
  const say: Say = game === 'MoM' ? [place('Coloca {type} en el lugar señalado'), place('Place {type} as indicated')] : game === 'D2E'
    ? ['Coloca un grupo de {type} aquí, respetando el límite de monstruos.', 'Place a group of {type} here, respecting group limits.']
    : ['Coloca el grupo de {type} en la zona señalada.', 'Place the {type} group in the marked area.'];
  return {
    event: name,
    sections: [[name, { monster: value, ...on(at), buttons: '1', event1: '' }]],
    texts: { [name + '.text']: say, [name + '.button1']: GO_ON },
  };
}

/** The buttons of a locked door: what each does, what it needs and what it says. */
export function lockButtons(lock: string, to: { open: string; force: string; key: string }): { data: Record<string, string>; labels: ('open' | 'force' | 'key')[] } {
  const labels = ({ none: ['open'], force: ['force'], key: ['key'], both: ['key', 'force'] } as Record<string, ('open' | 'force' | 'key')[]>)[lock] ?? ['open'];
  const data: Record<string, string> = { buttons: String(labels.length) };
  labels.forEach((label, i) => {
    data[`event${i + 1}`] = label === 'force' ? to.force : to.open;
    // Greyed until the key is found (a search can give it), so that the table knows there is one
    if (label === 'key') data[`event${i + 1}Condition`] = `VarOperation:${to.key},==,1`;
  });
  return { data, labels };
}


/** Where the figures of a group stand: the first in the middle and the others about it, as far apart as their size asks. */
const ABOUT = [[0, 0], [1, 0], [-1, 0], [0, -1], [1, -1], [-1, -1]] as const;

/** A group with its figures' places for each number of heroes, `figures` being how many there are ('3/4/5', from 2 heroes; four numbers, from 1). */
export function group(name: string, monster: string, at: { x: number; y: number }, figures: string, more: Record<string, string>): Section[] {
  const counts = figures.split('/').map(Number);
  const from = counts.length === 4 ? 1 : 2;
  const places = Array.from({ length: Math.max(...counts) }, (_, i) => `${name.replace(/^Spawn/, 'MPlace')}_${i + 1}`);
  const cd = Game.get().cd;
  const traits = cd.containsKey(MonsterData, monster) ? cd.get(MonsterData, monster).traits : [];
  const apart = traits.includes('massive') ? 3 : traits.includes('huge') || traits.includes('medium') ? 2 : 1;
  return [
    [name, { monster, ...on(at), ...Object.fromEntries(counts.map((c, i) => [`placement${from + i}`, places.slice(0, c).join(' ')])), ...more }],
    ...places.map((p, i): Section => [p, { ...on({ x: at.x + ABOUT[i]![0] * apart, y: at.y + ABOUT[i]![1] * apart }), ...(i === 0 && { master: 'True' }) }]),
  ];
}
