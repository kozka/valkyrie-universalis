// Split from QuestChecks.ts (Apache-2.0)
import { LocalizationRead } from '../../Content/LocalizationRead.ts';

export function lookups(text: string, dictionaries: readonly string[]): { dict: string; key: string | null }[] {
  const found: { dict: string; key: string | null }[] = [];
  const pattern = new RegExp('\\{(' + dictionaries.map((d) => d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + '):', 'g');
  for (const m of text.matchAll(pattern)) {
    // DictLookup takes every dictionary's name to have three letters, and looks for the end from the second character on
    const start = m.index + 5;
    const dict = text.substring(m.index + 1, m.index + 4);
    let level = 1;
    let end = start;
    while (level > 0 && end < text.length) {
      end++;
      if (text[end] === '{') level++;
      if (text[end] === '}') level--;
    }
    if (level > 0) {
      found.push({ dict, key: null });
      continue;
    }
    const input = text.substring(start, end);
    let key = input;
    if (input.includes('{')) {
      let depth = 0;
      for (let i = 0; i < input.length; i++) {
        if (input[i] === '{') depth++;
        if (input[i] === '}') depth--;
        if (input[i] === ':' && depth === 0) {
          key = input.substring(0, i);
          break;
        }
      }
    }
    found.push({ dict, key });
  }
  return found;
}

/** The tags of Unity's rich text, which Valkyrie's texts use (the app's RichText reads the same ones). */
const RICH_TAG = /<(\/?)(b|i|color|size)(?:=([^>]*))?>/gi;
/** The colour names of Unity's rich text; any other colour is #RGB, #RGBA, #RRGGBB or #RRGGBBAA. */
const RICH_COLOURS = new Set(['aqua', 'black', 'blue', 'brown', 'cyan', 'darkblue', 'fuchsia', 'gray', 'green', 'grey', 'lightblue', 'lime', 'magenta', 'maroon', 'navy', 'olive', 'orange', 'purple', 'red', 'silver', 'teal', 'white', 'yellow']);
const richColour = (colour: string) => /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(colour) || RICH_COLOURS.has(colour.toLowerCase());

/** A rich text tag out of place: what is wrong, the tag, and the tag it closes before (crossed) or the colour. */
export interface RichTagProblem {
  kind: 'stray' | 'crossed' | 'unclosed' | 'quoted' | 'colour';
  tag: string;
  detail: string;
}

/**
 * The rich text tags out of place in a text, as the skill's validator reads them (rich_text_problems): a closing tag
 * with nothing open to close (stray); one that closes before a tag opened inside it, which it closes too (crossed);
 * tags never closed (unclosed, their format goes on to the end); a colour Unity does not know, or a good one in quotes.
 */
export function richTagProblems(text: string): RichTagProblem[] {
  const found: RichTagProblem[] = [];
  const open: string[] = [];
  for (const m of text.matchAll(RICH_TAG)) {
    const tag = m[2]!.toLowerCase();
    if (!m[1]) {
      open.push(tag);
      if (tag !== 'color') continue;
      const colour = (m[3] ?? '').trim();
      if (colour.length > 2 && colour.startsWith('"') && colour.endsWith('"') && richColour(colour.slice(1, -1).replace(/^"+|"+$/g, ''))) found.push({ kind: 'quoted', tag, detail: colour });
      else if (!richColour(colour)) found.push({ kind: 'colour', tag, detail: colour });
    } else if (!open.includes(tag)) {
      found.push({ kind: 'stray', tag, detail: '' });
    } else {
      if (open.at(-1) !== tag) found.push({ kind: 'crossed', tag, detail: open.at(-1)! });
      while (open.pop() !== tag);
    }
  }
  for (const tag of open) found.push({ kind: 'unclosed', tag, detail: '' });
  return found;
}

/**
 * The clues the investigators begin with, said as the skill's validator finds them (CLUES_SAID): the symbol {clue}, or
 * a number (or "no", "sin") before the word in the languages of the store, "Each investigator begins with one Clue".
 */
export const CLUES_SAID = new RegExp(
  '\\{clue\\}|\\b(?:\\d+|un[ao]?|dos|tres|cuatro|cinco|one|two|three|four|five|zero|cero|um|uma|dois|duas|três|deux|trois|quatre|due|tre|quattro|sin|sem|sans|senza|without|no)' +
    '\\s+(?:fichas?\\s+de\\s+|marcador(?:es)?\\s+de\\s+|<[^>]*>\\s*)*(?:pistas?|clues?|indices?|indizi|wskazów\\w*|улик\\w*)',
  'i',
);
/** A {qst:} lookup and its key, before any parameter (the validator's QST_SIMPLE). */
export const QST_SIMPLE = /\{qst:([^{}:]+)[^{}]*\}/g;

/**
 * A phrase that sends the table to what the app shows to say where something goes, which the app already shows (the
 * skill's formato-textos.md §3; the validator's APP_SHOWN): "como se ve en la app", "as shown in the app".
 */
export const APP_SHOWN = new RegExp(
  '\\b(?:tal\\s+(?:y\\s+)?)?como\\s+(?:se\\s+)?(?:ve|ves|veis|vemos|muestra|indica|aparece|sale|ense[ñn]a)n?\\s+en\\s+(?:la\\s+)?(?:app|aplicaci[óo]n|pantalla)\\b' +
    '|\\bseg[úu]n\\s+(?:se\\s+)?(?:ve|muestra|indica)n?\\s+en\\s+(?:la\\s+)?(?:app|aplicaci[óo]n|pantalla)\\b' +
    '|\\bas\\s+(?:shown|seen|displayed|indicated|pictured)\\s+(?:in|on)\\s+the\\s+(?:app|application|screen)\\b',
  'i',
);

/**
 * Mansions' phase bar (NextStageButton): from the first tile on, its buttons and the phase's name take the bottom 2.5 of
 * the screen's 30 units of height, the name from 28.2. As fractions of the height, from the top:
 */
export const PHASE_BAR = 27.5 / 30;
export const PHASE_NAME = 28.2 / 30;

/** A number of a UI element as Valkyrie's float.TryParse reads it, or the fallback when there is none. */
export function uiNumber(data: ReadonlyMap<string, string>, key: string, fallback: number): number {
  const raw = data.get(key)?.trim() ?? '';
  const value = raw === '' ? Number.NaN : Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

/**
 * How high a UI element sits on the screen, from 0 (top) to 1 (bottom), as Quest.UI places it: with vunits=true it is
 * measured in screen heights; otherwise in widths (16:9), and then only a text's is known (an image's depends on its
 * size in pixels). Null when it is not known. The skill's validator measures it the same (ui_box).
 */
export function uiBox(data: ReadonlyMap<string, string>, ratio = 16 / 9): [number, number] | null {
  const text = (data.get('image') ?? '') === '';
  let height: number;
  let offset: number;
  if ((data.get('vunits') ?? '').trim().toLowerCase() === 'true') {
    height = uiNumber(data, 'size', 1);
    offset = uiNumber(data, 'yposition', 0);
  } else if (text) {
    height = (uiNumber(data, 'size', 1) * ratio) / (uiNumber(data, 'textaspect', 1) || 1);
    offset = uiNumber(data, 'yposition', 0) * ratio;
  } else {
    return null;
  }
  const valign = data.get('valign') ?? '';
  const top = valign === 'top' ? offset : valign === 'bottom' ? 1 - offset - height : offset + (1 - height) / 2;
  return [top, top + height];
}

/** The yposition that leaves a UI element's bottom edge at `bottom` (a fraction of the screen's height), raised. */
export function uiYPositionFor(data: ReadonlyMap<string, string>, bottom: number, box: [number, number], ratio = 16 / 9): number {
  const height = box[1] - box[0];
  const valign = data.get('valign') ?? '';
  let y = valign === 'bottom' ? 1 - bottom : valign === 'top' ? bottom - height : bottom - 0.5 - height / 2;
  if ((data.get('vunits') ?? '').trim().toLowerCase() !== 'true') y /= ratio;
  return valign === 'bottom' ? Math.ceil(y * 1000) / 1000 : Math.floor(y * 1000) / 1000;
}

/** What the checks of one quest look at. */
