// Not ported from Valkyrie (29 December 2026): what the made-up table of the editor's analysis does alike in Mansions
// (simulate.ts) and in Descent (simulateDescent.ts): it reads a quest's tests, operations and texts as Valkyrie does,
// with variables of its own, and chooses a window's button as a table would. Pure: no DOM.
import { QuestButtonAction, QuestData, VarOperation, VarTests, VarTestsLogicalOperator, VarTestsParenthesis, type QuestButtonData } from '@universalis/engine';

/** A button that asks for a test of a skill ({will}, {strength}…): trying it is what a table does. */
export const SKILL = /\{(will|strength|agility|observation|lore|influence|horror|success|might|knowledge|awareness)\}/i;

export function label(b: QuestButtonData): string {
  try {
    return b.label.translate();
  } catch {
    return '';
  }
}

export function words(text: string): number {
  const plain = text
    .replace(/<[^>]*>/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\\n/g, ' ');
  return plain.split(/\s+/).filter((w) => w.length > 1).length;
}

export function translated(c: QuestData.QuestComponent, key: 'text' | 'uitext'): string {
  try {
    const k = key === 'text' ? (c as QuestData.Event).text : (c as QuestData.UI).uiText;
    const t = k.translate();
    return t.startsWith(c.sectionName) ? '' : t;
  } catch {
    return '';
  }
}

/** A token (or a door) that does something when pressed: a marker (a wall, the investigators' start, darkness) is not pressed. */
export function interesting(t: QuestData.Event): boolean {
  return (
    translated(t, 'text').length > 0 ||
    t.buttons.some((b) => b.eventNames.length > 0 || b.operations.length > 0) ||
    t.addComponents.length > 0 ||
    t.removeComponents.length > 0 ||
    (t.operations ?? []).length > 0
  );
}

/** The value an operation compares with or applies: a number, a die (#rand6) or another variable. */
export function operandOf(op: VarOperation, value: (name: string) => number, random: () => number): number {
  if (op.value.length === 0) return 0;
  const c = op.value[0]!;
  if ((c >= '0' && c <= '9') || c === '-' || c === '.') return Number.parseFloat(op.value) || 0;
  if (op.value.startsWith('#rand')) return 1 + Math.floor(random() * (Number.parseInt(op.value.substring(5), 10) || 1));
  return value(op.value);
}

function compare(operation: string, a: number, b: number): boolean {
  switch (operation) {
    case '==':
      return a === b;
    case '!=':
      return a !== b;
    case '>=':
      return a >= b;
    case '<=':
      return a <= b;
    case '>':
      return a > b;
    case '<':
      return a < b;
    default:
      return false;
  }
}

/** Valkyrie: VarManager.Test, with whatever holds the variables. */
export function passes(tests: VarTests | null, value: (name: string) => number, random: () => number): boolean {
  if (tests === null || tests.varTestsComponents.length === 0) return true;
  let ok = true;
  let operator = 'AND';
  let skip = 0;
  const parts = tests.varTestsComponents;
  const testOne = (op: VarOperation) => compare(op.operation, value(op.var), operandOf(op, value, random));
  for (let i = 0; i < parts.length; i++) {
    const tc = parts[i]!;
    if (skip > 0) {
      if (tc instanceof VarTestsParenthesis) skip += tc.parenthesis === '(' ? 1 : -1;
      continue;
    }
    if (tc instanceof VarOperation) ok = operator === 'AND' ? ok && testOne(tc) : ok || testOne(tc);
    else if (tc instanceof VarTestsLogicalOperator) operator = tc.op;
    else if (tc instanceof VarTestsParenthesis) {
      if (tc.parenthesis === ')') return ok;
      const inner = passes(new VarTests(parts.slice(i + 1)), value, random);
      ok = operator === 'AND' ? ok && inner : ok || inner;
      skip = 1;
    }
  }
  return ok;
}

/** Valkyrie: VarManager.Perform: what a variable holds after an operation. */
export function applied(operation: string, before: number, v: number): number {
  switch (operation) {
    case '+':
      return before + v;
    case '-':
      return before - v;
    case '*':
      return before * v;
    case '/':
      return v === 0 ? before : before / v;
    case '%':
      return v === 0 ? before : before % v;
    case '=':
      return v;
    default:
      return before;
  }
}

/** What choosing a button needs to know of the game being played. */
export interface TableView {
  components: QuestData['components'];
  random: () => number;
  /** Buttons that read as a pass and a fail, and the chance to pass a test this event asks for. */
  passWords: string[];
  failWords: string[];
  passChance: (event: QuestData.Event, buttons: QuestButtonData[]) => number;
  test: (tests: VarTests | null, actor: number | null) => boolean;
  /** Whether an event has run, and whether a tile or token has been on the board. */
  ran: (event: string) => boolean;
  met: (component: string) => boolean;
  /** Whether anybody has anything else to do. */
  busy: () => boolean;
  rolled: () => void;
  decided: () => void;
  /** A branch nobody has heard yet was left for later. */
  leftForLater: () => void;
  /** Whether a failed test can be tried again (Descent's locks and levers). */
  retries?: boolean;
  /** Buttons that own up to a defeat, not pressed while there is another. */
  defeat?: RegExp;
  trace?: string[];
}

export interface Choices {
  choose: (event: QuestData.Event, buttons: QuestButtonData[], actor: number | null) => QuestButtonData | null;
  /** The variables a token's way on reads, eight events deep. */
  readsOf: (name: string) => Set<string>;
  /** Whether an event leads to the end of the game whatever is chosen on the way. */
  endsGame: (name: string) => boolean;
}

export function createChoices(view: TableView): Choices {
  const { components, random, test, trace } = view;
  const decidedAt = new Set<string>();

  /** The button a table presses: a test by the dice; otherwise one that leads somewhere, more often than one that does not. */
  const choose = (event: QuestData.Event, buttons: QuestButtonData[], actor: number | null): QuestButtonData | null => {
    if (buttons.length === 0) return null;
    if (buttons.length === 2) {
      const labels = buttons.map((b) => label(b).toLowerCase());
      const pass = labels.findIndex((l) => view.passWords.some((w) => l.includes(w)));
      const fail = labels.findIndex((l) => view.failWords.some((w) => l.includes(w)));
      if (pass >= 0 && fail >= 0 && pass !== fail) {
        view.rolled();
        const passed = random() < view.passChance(event, buttons);
        // A test failed is tried again while passing it has something new
        if (!passed && view.retries === true && buttons[pass]!.eventNames.some((n) => promise(n, actor, 0, new Set()) > 0)) view.leftForLater();
        return buttons[passed ? pass : fail]!;
      }
    }
    // A table goes where there is more to find: a dialogue's new branch before one already heard, trying something (a test,
    // taking a thing) before leaving it be, and closing the window last
    const promises = buttons.map((b) => {
      const seen = new Set<string>();
      return b.eventNames.reduce((sum, n) => sum + promise(n, actor, 0, seen), 0);
    });
    let weights: number[] = buttons.map((b, i) => (b.eventNames.length === 0 ? 0.5 : 1 + promises[i]!) * (SKILL.test(label(b)) ? 2 : 1));
    // Nor does it end the game of its own will (give up, leave the house) while it has anything else to do; an ending earned
    // on the way (a puzzle, a test) is an attempt, not giving up
    const final = buttons.map((b) => b.eventNames.some((n) => endsGame(n)) && !SKILL.test(label(b)) && !b.eventNames.some((n) => earned(n)));
    if (final.some((f) => f) && final.some((f) => !f) && view.busy()) weights = weights.map((w, i) => (final[i] ? 0 : w));
    const defeats = buttons.map((b) => view.defeat?.test(label(b)) ?? false);
    if (defeats.some((d) => d) && defeats.some((d) => !d)) weights = weights.map((w, i) => (defeats[i] ? 0 : w));
    let pick = random() * weights.reduce((s, w) => s + w, 0);
    let chosen = buttons.length - 1;
    for (let i = 0; i < buttons.length; i++) {
      pick -= weights[i]!;
      if (pick <= 0) {
        chosen = i;
        break;
      }
    }
    // A branch left for later: the table comes back to hear it
    if (promises[chosen]! < 1 && promises.some((p, i) => p >= 1 && weights[i]! > 0)) view.leftForLater();
    // A choice of where the story goes, the first time it is offered
    if (buttons.filter((b) => b.eventNames.length > 0).length >= 2 && !decidedAt.has(event.sectionName)) {
      decidedAt.add(event.sectionName);
      view.decided();
    }
    trace?.push(`    [${weights.join(' ')}] → ${chosen + 1}`);
    return buttons[chosen]!;
  };

  /** Whether an event leads to the end of the game whatever is chosen on the way, a few steps on: it or what it puts on the
   * board (a UI element to press) sets $end, or its buttons lead to one that does. */
  const endsCache = new Map<string, boolean>();
  const endsGame = (name: string, depth = 0): boolean => {
    const known = endsCache.get(name);
    if (known !== undefined) return known;
    const e = components.get(name);
    if (!(e instanceof QuestData.Event) || depth > 6) return false;
    endsCache.set(name, false);
    const sets = (x: QuestData.Event) => [...(x.operations ?? []), ...x.buttons.flatMap((b) => b.operations ?? [])].some((o) => o.var === '$end' && o.value !== '0');
    const added = e.addComponents.map((a) => components.get(a)).filter((a): a is QuestData.Event => a instanceof QuestData.Event);
    const ways = e.buttons.filter((b) => b.eventNames.length > 0);
    const found = sets(e) || added.some(sets) || (ways.length > 0 && ways.every((b) => b.eventNames.every((n) => endsGame(n, depth + 1))));
    endsCache.set(name, found);
    return found;
  };

  /** Whether the way from an event to the end asks for an effort first: a puzzle, a cumulative test, a skill's test. */
  const earned = (name: string, depth = 0, seen = new Set<string>()): boolean => {
    const e = components.get(name);
    if (!(e instanceof QuestData.Event) || depth > 6 || seen.has(name)) return false;
    seen.add(name);
    if (e instanceof QuestData.Puzzle || e.quota > 0 || e.buttons.some((b) => SKILL.test(label(b)))) return true;
    return e.buttons.some((b) => b.eventNames.some((n) => earned(n, depth + 1, seen)));
  };

  /** How much is still to find behind an event, a few steps on along what its buttons open now: events never run, and more
   * for an item, a tile, a token or a monster they bring. */
  const promise = (name: string, actor: number | null, depth: number, seen: Set<string>): number => {
    if (depth > 6 || seen.has(name)) return 0;
    seen.add(name);
    const e = components.get(name);
    if (!(e instanceof QuestData.Event) || !test(e.tests, actor)) return 0;
    let found = 0;
    if (!view.ran(name)) {
      // A text only tells; what changes the game (a variable, something put on the board) is what a table is after
      found += (e.operations ?? []).length > 0 || e.addComponents.length > 0 || e.removeComponents.length > 0 ? 1 : 0.25;
      for (const a of e.addComponents) {
        const c = components.get(a);
        if (c instanceof QuestData.QItem || ((c instanceof QuestData.Tile || c instanceof QuestData.Token) && !view.met(a))) found += 2;
      }
      if (e instanceof QuestData.Spawn) found += 1;
    }
    for (const b of e.buttons) {
      if (b.conditionFailedAction !== QuestButtonAction.NONE && !test(b.condition, actor)) continue;
      for (const n of b.eventNames) found += promise(n, actor, depth + 1, seen);
    }
    return Math.min(found, 30);
  };

  const reads = new Map<string, Set<string>>();
  const readsOf = (name: string): Set<string> => {
    let found = reads.get(name);
    if (found !== undefined) return found;
    found = new Set<string>();
    const scan = (tests: VarTests | null) => {
      for (const tc of tests?.varTestsComponents ?? []) {
        if (!(tc instanceof VarOperation)) continue;
        found!.add(tc.var);
        if (!/^[-.\d#]/.test(tc.value)) found!.add(tc.value);
      }
    };
    const walked = new Set<string>();
    const walk = (n: string, depth: number) => {
      const e = components.get(n);
      if (!(e instanceof QuestData.Event) || depth > 8 || walked.has(n)) return;
      walked.add(n);
      scan(e.tests);
      for (const b of e.buttons) {
        scan(b.condition);
        for (const next of b.eventNames) walk(next, depth + 1);
      }
    };
    walk(name, 0);
    reads.set(name, found);
    return found;
  };

  return { choose, readsOf, endsGame };
}
