// The rich text of TextMesh Pro 2.1.4 (com.unity.textmeshpro, the version in Valkyrie's Packages/manifest.json), which
// Valkyrie uses for the quest's UI texts marked richText (Quest.cs UI.UI: a TextMeshProUGUI with the game's font, the
// element's font size and Center, Top or Bottom alignment). Authors align those texts with <align=left>, space their
// lines with <line-height=140%>, underline with <u>… (8 December 2026: The Last Bell's prologue, <align=left> in a box
// that starts at 56 % of the width and is as wide as the screen, came out centred and cut at the right).
// Not ported from Valkyrie: rewritten from what TextMesh Pro 2.1.4 does (TMP_Text.cs: ValidateHtmlTag, the first pass
// that replaces <br>, <nbsp>, <zwsp> and <style>, ConvertToFloat, HexCharsToColor; TMPro_UGUI_Private.cs
// GenerateTextMesh for what belongs to a line), and drawn with CSS by tmpText.tsx:
// - A tag TextMesh Pro does not take stays text, as there: an unknown name (<name>), a name neither all lowercase nor
//   all capitals (<Align>), a value it does not know (<align=Left>, <color=cyan>, <color="#ff0000">).
// - Each kind of tag keeps its own stack or count, so tags may cross (<b>a<i>b</b>c</i>: c is in italics) and a closing
//   tag with nothing open is hidden.
// - A line takes the alignment, margins and width in force at its last character; it starts where its first character
//   goes (<indent> moves it there) and the lines it wraps into start at the indent in force; <line-height> is the
//   distance to the next line.
// - Only hidden, not drawn: <pos>, <mspace>, <scale>, <rotate>, <link>, <action>, <page>, <material>, <sprite> (no
//   emoji). The browser's sizes are used for <sub> and <sup>, and <mark> has no padding.

/**
 * The font's own line height, in ems: ascender − descender + line gap of its hhea table, as FreeType gives it to
 * TextMesh Pro (faceInfo.lineHeight). Lines are that far apart without <line-height>, and <line-height=…%> is a part of
 * it. theme.css gives it for each game's font (MADGaramondPro 1.075, Gara_Scenario_Desc 1.057).
 */
export const LINE_HEIGHT = 'var(--font-line-height, 1.15)';

/** The element's font size (TextMesh Pro's m_fontSize), which <size=…%>, <size=…em> and <size=+…> count from. */
export const BASE_SIZE = 'var(--tmp-font-size, 1em)';

export type Align = 'left' | 'center' | 'right' | 'justify' | 'flush';

export interface Colour {
  /** null: the element's own colour, the quest's, which fades. */
  rgb: string | null;
  alpha: number;
}

export interface RunStyle {
  colour: Colour;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  mark: Colour | null;
  sup: number;
  sub: number;
  letterCase: 'upper' | 'lower' | 'smallcaps' | null;
  size: string;
  cspace: string | null;
  voffset: string | null;
  nobr: boolean;
  font: string | null;
}

export type TmpRun = { text: string; style: RunStyle } | { space: string };

export interface TmpLine {
  runs: TmpRun[];
  align: Align;
  /** Where the line's first character goes, from the left of the text area. */
  firstIndent: string;
  /** Where the lines it wraps into start. */
  indent: string;
  marginLeft: string;
  marginRight: string;
  width: string | null;
  /** The distance to the next line (TextMesh Pro's m_lineHeight); null: the font's own. */
  lineHeight: string | null;
}

/** TMP_TextProcessingStack: Add puts on top; Remove takes the top off and gives the one below, never the base. */
class Stack<T> {
  private readonly items: T[];
  constructor(base: T) {
    this.items = [base];
  }
  add(item: T): void {
    this.items.push(item);
  }
  remove(): T {
    if (this.items.length > 1) this.items.pop();
    return this.items.at(-1)!;
  }
  peek(): T {
    return this.items.at(-1)!;
  }
}

/** TMP_FontStyleStack: how many times a style is open. Remove takes one off and says how many are left. */
class Count {
  n = 0;
  add(): void {
    this.n += 1;
  }
  remove(): number {
    this.n = this.n > 1 ? this.n - 1 : 0;
    return this.n;
  }
}

/** TMP_Text.HexToInt: anything that is not a hex digit counts as F. */
function hex(c: string | undefined): number {
  return c === undefined || !/^[0-9a-f]$/i.test(c) ? 15 : Number.parseInt(c, 16);
}

/** TMP_Text.HexCharsToColor for #RGB, #RGBA, #RRGGBB and #RRGGBBAA; null for any other length. */
function hexColour(s: string): Colour | null {
  const c = [...s];
  const byte = (a: number, b: number) => hex(c[a]) * 16 + hex(c[b]);
  if (c.length === 4 || c.length === 5) return { rgb: `${byte(1, 1)} ${byte(2, 2)} ${byte(3, 3)}`, alpha: c.length === 5 ? byte(4, 4) / 255 : 1 };
  if (c.length === 7 || c.length === 9) return { rgb: `${byte(1, 2)} ${byte(3, 4)} ${byte(5, 6)}`, alpha: c.length === 9 ? byte(7, 8) / 255 : 1 };
  return null;
}

/** The colour names TextMesh Pro knows, written in lowercase, with its values (Unity's green is lime, its yellow is not quite). */
const NAMED: Record<string, string> = {
  red: '255 0 0',
  lightblue: '173 216 230',
  blue: '0 0 255',
  grey: '128 128 128',
  black: '0 0 0',
  green: '0 255 0',
  white: '255 255 255',
  orange: '255 128 0',
  purple: '160 32 240',
  yellow: '255 235 4',
};

/** The default style sheet of Valkyrie's TextMesh Pro (Plugins/TextMesh Pro/Resources/Style Sheets), by name in capitals. */
const STYLES: Record<string, [string, string]> = {
  H1: ['<size=2em><b><#40ff80>*', '*</size></b></color>'],
  QUOTE: ['<i><size=75%><margin=10%>', '</i></size></width></margin>'],
  LINK: ['<u><#40a0ff><link="ID_01">', '</u></color></link>'],
  TITLE: ['<size=125%><b><align=center>', '</size></b></align>'],
  H2: ['<size=1.5em><b><#4080FF>', '</size></b></color>'],
  H3: ['<size=1.17em><b><#FF8040>', '</size></b></color>'],
  C1: ['<color=#ffff40>', '</color>'],
  C2: ['<color=#ff40FF><size=125%>', '</color></size>'],
  C3: ['<color=#80A0FF><b>', '</color></b>'],
};

/** The fonts and materials in Valkyrie's TextMesh Pro resources (Fonts & Materials), which <font> and <material> load. */
const FONTS = new Set(['LiberationSans SDF', 'LiberationSans SDF - Fallback']);
const MATERIALS = new Set(['LiberationSans SDF - Drop Shadow', 'LiberationSans SDF - Outline']);

/** TMP_Text.GetMarkupTagHashCode: the name after '<', in capitals, up to '>', '=' or a space, at most 16 characters. */
function markupName(text: string, at: number): string {
  let name = '';
  for (let i = at; i < at + 16 && i < text.length; i++) {
    const c = text[i]!;
    if (c === '>' || c === '=' || c === ' ') return name;
    name += c.toUpperCase();
  }
  return name;
}

/**
 * TMP_Text's first pass over the text: <br> becomes a line feed, <nbsp> and <zwsp> their spaces, <style="Name"> and
 * </style> the style sheet's tags. It comes before the tags are read, so it happens inside <noparse> too.
 */
export function tmpReplaceInline(text: string): string {
  let out = '';
  const styles: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '<') {
      const name = markupName(text, i + 1);
      if (name === 'BR') {
        out += '\n';
        i += 3;
        continue;
      }
      if (name === 'NBSP' || name === 'ZWSP') {
        out += name === 'NBSP' ? ' ' : '​';
        i += 5;
        continue;
      }
      if (name === 'STYLE') {
        // GetStyleHashCode: from after '<style=', quotes skipped, up to '>', in capitals
        const close = text.indexOf('>', i + 7);
        const style = close < 0 ? undefined : STYLES[text.substring(i + 7, close).replaceAll('"', '').toUpperCase()];
        if (style !== undefined) {
          styles.push(style[1]);
          out += style[0];
          i = close;
          continue;
        }
      }
      if (name === '/STYLE') {
        out += styles.pop() ?? '';
        i += 7;
        continue;
      }
    }
    out += c;
  }
  return out;
}

type Unit = 'px' | 'em' | '%';

interface Attribute {
  name: string;
  /** What follows '=', without quotes; null without '='. */
  value: string | null;
  kind: 'number' | 'colour' | 'string' | null;
  unit: Unit;
}

/**
 * TMP_Text.ValidateHtmlTag's reading of what is between '<' and '>': the tag's name and value, then the attributes after
 * spaces. A number ends at 'p', 'e', '%' or a space, which give its unit (pixels, font units, a part); a colour (#…) at a
 * space; a quoted text at its closing quote; a text without quotes goes on to the end. null: not a tag (a second space
 * where a name is being read).
 */
function readTag(tag: string): Attribute[] | null {
  const attributes: Attribute[] = [];
  const fresh = (): Attribute => ({ name: '', value: null, kind: null, unit: 'px' });
  let current = fresh();
  // TMP's attributeFlag: 0 a name, 1 a value, 2 after a value or the tag's name
  let flag = 0;
  let nameDone = false;
  const next = () => {
    attributes.push(current);
    current = fresh();
  };
  for (const c of tag) {
    if (flag === 1) {
      if (current.kind === null) {
        if (c === '+' || c === '-' || c === '.' || (c >= '0' && c <= '9')) [current.kind, current.value] = ['number', c];
        else if (c === '#') [current.kind, current.value] = ['colour', c];
        else if (c === '"') [current.kind, current.value] = ['string', ''];
        else [current.kind, current.value] = ['string', c];
      } else if (current.kind === 'number') {
        if (c === 'p' || c === 'e' || c === '%' || c === ' ') {
          current.unit = c === 'e' ? 'em' : c === '%' ? '%' : 'px';
          next();
          flag = 2;
        } else current.value += c;
      } else if (current.kind === 'colour') {
        if (c === ' ') {
          next();
          flag = 2;
        } else current.value += c;
      } else if (c === '"') {
        next();
        flag = 2;
      } else current.value += c;
    }
    if (c === '=') {
      flag = 1;
      continue;
    }
    if (flag === 0 && c === ' ') {
      if (nameDone) return null;
      nameDone = true;
      next();
      flag = 2;
    }
    if (flag === 0) current.name += c;
    if (flag === 2 && c === ' ') flag = 0;
  }
  if (current.name !== '' || current.kind !== null || attributes.length === 0) attributes.push(current);
  return attributes;
}

/** TMP_Text.ConvertToFloat: a sign, then digits and the point (anything else is skipped) up to a comma. */
function toFloat(value: string): number | null {
  let s = value;
  let sign = 1;
  if (s[0] === '+') s = s.substring(1);
  else if (s[0] === '-') {
    sign = -1;
    s = s.substring(1);
  }
  let n = 0;
  let decimal = 0;
  for (const c of s) {
    if (c === ',') break;
    if (c === '.') {
      decimal = 0.1;
      continue;
    }
    if (c < '0' || c > '9') continue;
    if (decimal === 0) n = n * 10 + Number(c) * sign;
    else {
      n += Number(c) * decimal * sign;
      decimal *= 0.1;
    }
  }
  return n > 32767 ? null : n;
}

/** A length in units (the screen's pixels in Valkyrie, CSS pixels here, as the font size), in font units (times the current size) or as a part of the text area's width. */
function length(n: number, unit: Unit, size: string): string {
  if (unit === 'em') return `calc(${n} * ${size})`;
  if (unit === '%') return `${n}%`;
  return `${n}px`;
}

const isName = (name: string, lower: string) => name === lower || name === lower.toUpperCase();

const ALIGN_VALUES: Record<string, Align> = { left: 'left', right: 'right', center: 'center', justified: 'justify', flush: 'flush' };

/** A text as TextMesh Pro lays it out: its lines, each with its runs of text and what belongs to the line. */
export function parseTmp(source: string): TmpLine[] {
  const text = tmpReplaceInline(source);
  const baseColour: Colour = { rgb: null, alpha: 1 };
  let colour = baseColour;
  const colours = new Stack<Colour>(baseColour);
  const bold = new Count();
  const italic = new Count();
  const underline = new Count();
  const strike = new Count();
  const highlight = new Count();
  const marks = new Stack<Colour | null>(null);
  const upperCase = new Count();
  const lowerCase = new Count();
  const smallCaps = new Count();
  let sup = 0;
  let sub = 0;
  let weight = 400;
  const weights = new Stack<number>(400);
  let size = BASE_SIZE;
  const sizes = new Stack<string>(BASE_SIZE);
  // The element's alignment: Center, Top and Bottom are all centred across (Quest.cs ConvertRichTextAlignment)
  let align: Align = 'center';
  const aligns = new Stack<Align>('center');
  let indent = '0px';
  const indents = new Stack<string>('0px');
  let lineIndent = '0px';
  let marginLeft = '0px';
  let marginRight = '0px';
  let width: string | null = null;
  let lineHeight: string | null = null;
  let cspace: string | null = null;
  let voffset: string | null = null;
  let nobr = false;
  let font: string | null = null;
  const fonts = new Stack<string | null>(null);
  let noparse = false;

  const lines: TmpLine[] = [];
  /** Where the next character goes while the line has none (m_xAdvance). */
  let start = '0px';
  const newLine = (): TmpLine => ({ runs: [], align, firstIndent: start, indent: start, marginLeft, marginRight, width, lineHeight: null });
  let line = newLine();
  let empty = true;

  // What belongs to the line is what is in force at its last character (m_lineJustification, the margins, m_width)
  const settle = () => {
    line.align = align;
    line.marginLeft = marginLeft;
    line.marginRight = marginRight;
    line.width = width;
    line.indent = lineIndent === '0px' ? indent : `calc(${lineIndent} + ${indent})`;
  };

  const style = (): RunStyle => ({
    colour,
    bold: bold.n > 0 || weight === 700,
    italic: italic.n > 0,
    underline: underline.n > 0,
    strike: strike.n > 0,
    mark: highlight.n > 0 ? marks.peek() : null,
    sup,
    sub,
    letterCase: upperCase.n > 0 ? 'upper' : lowerCase.n > 0 ? 'lower' : smallCaps.n > 0 ? 'smallcaps' : null,
    size,
    cspace,
    voffset,
    nobr,
    font,
  });

  const addChar = (c: string) => {
    if (empty) {
      line.firstIndent = start;
      empty = false;
    }
    const s = style();
    const last = line.runs.at(-1);
    if (last !== undefined && 'text' in last && sameStyle(last.style, s)) last.text += c;
    else line.runs.push({ text: c, style: s });
    settle();
  };

  const breakLine = () => {
    if (empty) settle();
    line.lineHeight = lineHeight;
    lines.push(line);
    // A new line starts at line-indent + indent
    start = lineIndent === '0px' ? indent : `calc(${lineIndent} + ${indent})`;
    line = newLine();
    empty = true;
  };

  /** A margin is never below 0; a part counts from the text area's width. */
  const margin = (n: number, unit: Unit): string => (unit === '%' ? `${Math.max(n, 0)}%` : length(Math.max(n, 0), unit, size));

  /** Whether TextMesh Pro takes the tag, doing what it does; false: its '<' is a character. */
  const tag = (body: string): boolean => {
    const attributes = readTag(body);
    if (attributes === null) return false;
    const first = attributes[0]!;
    const name = first.name;
    // Inside <noparse> only </noparse> is a tag
    if (noparse && !isName(name, '/noparse')) return false;
    // <#FFF>, <#FFF7>, <#FF00FF>, <#FF00FF00>
    if (body[0] === '#') {
      const c = hexColour(body);
      if (c === null) return false;
      colour = c;
      colours.add(c);
      return true;
    }
    if (name !== name.toLowerCase() && name !== name.toUpperCase()) return false;
    const { value, kind, unit } = first;
    // A value with no digits counts as 0; no value is no number (ConvertToFloat's Int16.MinValue)
    const number = (): number | null => (kind === null || value === null ? null : toFloat(value));
    switch (name.toLowerCase()) {
      case '/noparse':
        noparse = false;
        return true;
      case 'noparse':
        noparse = true;
        return true;
      case 'b':
        bold.add();
        weight = 700;
        return true;
      case '/b':
        if (bold.remove() === 0) weight = weights.peek();
        return true;
      case 'i': {
        const angle = attributes.slice(1).find((a) => isName(a.name, 'angle'));
        if (angle !== undefined) {
          const a = toFloat(angle.value ?? '') ?? 0;
          if (a < -180 || a > 180) return false;
        }
        italic.add();
        return true;
      }
      case '/i':
        italic.remove();
        return true;
      case 's':
        strike.add();
        return true;
      case '/s':
        strike.remove();
        return true;
      case 'u':
        underline.add();
        return true;
      case '/u':
        underline.remove();
        return true;
      case 'mark': {
        // Yellow at a quarter, unless the tag or its color attribute gives one
        let mark: Colour = { rgb: '255 255 0', alpha: 64 / 255 };
        if (kind === 'colour' && value !== null) mark = hexColour(value) ?? mark;
        const attribute = attributes.slice(1).find((a) => a.name === 'color');
        if (attribute?.value) mark = hexColour(attribute.value) ?? mark;
        highlight.add();
        marks.add(mark);
        return true;
      }
      case '/mark':
        if (highlight.n > 0) {
          marks.remove();
          highlight.remove();
        }
        return true;
      case 'sub':
        sub += 1;
        return true;
      case '/sub':
        if (sub > 0) sub -= 1;
        return true;
      case 'sup':
        sup += 1;
        return true;
      case '/sup':
        if (sup > 0) sup -= 1;
        return true;
      case 'font-weight': {
        const n = number();
        if (n === null) return false;
        if ([100, 200, 300, 400, 500, 600, 700, 800, 900].includes(Math.trunc(n))) weight = Math.trunc(n);
        weights.add(weight);
        return true;
      }
      case '/font-weight':
        weights.remove();
        weight = bold.n > 0 ? 700 : weights.peek();
        return true;
      case 'pos':
        // An absolute place on the line: hidden, not drawn
        return number() !== null;
      case '/pos':
        return true;
      case 'space': {
        const n = number();
        if (n === null || unit === '%') return false;
        if (empty) start = `calc(${start} + ${length(n, unit, size)})`;
        else line.runs.push({ space: length(n, unit, size) });
        return true;
      }
      case 'voffset': {
        const n = number();
        if (n === null || unit === '%') return false;
        voffset = length(n, unit, size);
        return true;
      }
      case '/voffset':
        voffset = null;
        return true;
      case 'page':
        return true;
      case 'nobr':
        nobr = true;
        return true;
      case '/nobr':
        nobr = false;
        return true;
      case 'size': {
        const n = number();
        if (n === null) return false;
        // <size=+n> and <size=-n> from the element's size; <size=n> in units; em and % of the element's size
        if (unit === 'px') size = body[5] === '+' || body[5] === '-' ? `calc(${BASE_SIZE} + ${n}px)` : `${n}px`;
        else if (unit === 'em') size = `calc(${BASE_SIZE} * ${n})`;
        else size = `calc(${BASE_SIZE} * ${n / 100})`;
        sizes.add(size);
        return true;
      }
      case '/size':
        size = sizes.remove();
        return true;
      case 'font': {
        if (value === 'default' || value === 'Default') font = null;
        else if (value !== null && FONTS.has(value)) font = '"Liberation Sans", Arial, sans-serif';
        else return false;
        fonts.add(font);
        return true;
      }
      case '/font':
        font = fonts.remove();
        return true;
      case 'material':
        return value === 'default' || value === 'Default' || (value !== null && MATERIALS.has(value));
      case '/material':
        return true;
      case 'alpha':
        // <alpha=#FF>: the alpha of the colour in force
        if (value === null || [...value].length !== 3) return false;
        colour = { rgb: colour.rgb, alpha: (hex(body[7]) * 16 + hex(body[8])) / 255 };
        return true;
      case 'a':
        return false;
      case '/a':
      case 'link':
      case '/link':
      case 'action':
      case '/action':
      case 'sprite':
        return true;
      case 'align': {
        const a = kind === 'string' && value !== null ? ALIGN_VALUES[value] : undefined;
        if (a === undefined) return false;
        align = a;
        aligns.add(a);
        return true;
      }
      case '/align':
        align = aligns.remove();
        return true;
      case 'width': {
        const n = number();
        if (n === null || unit === 'em') return false;
        width = length(n, unit, size);
        return true;
      }
      case '/width':
        width = null;
        return true;
      case 'color': {
        // <color=#FFF>, <color=#FFF7>, <color=#FF00FF>, <color=#FF00FF00>, by the tag's length
        if (body[6] === '#') {
          const c = [10, 11, 13, 15].includes([...body].length) ? hexColour(body.substring(6)) : null;
          if (c === null) return false;
          colour = c;
          colours.add(c);
          return true;
        }
        const rgb = kind === 'string' && value !== null ? NAMED[value] : undefined;
        if (rgb === undefined) return false;
        colour = { rgb, alpha: 1 };
        colours.add(colour);
        return true;
      }
      case '/color':
        colour = colours.remove();
        return true;
      case 'gradient':
        // Its presets would be in the resources' Color Gradient Presets, which Valkyrie does not have
        return false;
      case '/gradient':
        return true;
      case 'cspace': {
        const n = number();
        if (n === null || unit === '%') return false;
        cspace = length(n, unit, size);
        return true;
      }
      case '/cspace':
        cspace = null;
        return true;
      case 'mspace': {
        const n = number();
        return n !== null && unit !== '%';
      }
      case '/mspace':
        return true;
      case 'class':
        return false;
      case 'indent': {
        const n = number();
        if (n === null) return false;
        indent = length(n, unit, size);
        indents.add(indent);
        // The next character goes to the indent
        if (empty) start = indent;
        return true;
      }
      case '/indent':
        indent = indents.remove();
        return true;
      case 'line-indent': {
        const n = number();
        if (n === null) return false;
        lineIndent = length(n, unit, size);
        // It moves the next character on, also in the middle of a line
        if (empty) start = `calc(${start} + ${lineIndent})`;
        else line.runs.push({ space: lineIndent });
        return true;
      }
      case '/line-indent':
        lineIndent = '0px';
        return true;
      case 'lowercase':
        lowerCase.add();
        return true;
      case '/lowercase':
        lowerCase.remove();
        return true;
      case 'allcaps':
      case 'uppercase':
        upperCase.add();
        return true;
      case '/allcaps':
      case '/uppercase':
        upperCase.remove();
        return true;
      case 'smallcaps':
        smallCaps.add();
        return true;
      case '/smallcaps':
        smallCaps.remove();
        return true;
      case 'margin': {
        if (kind === 'number') {
          const n = number();
          if (n === null) return false;
          marginLeft = marginRight = margin(n, unit);
          return true;
        }
        if (kind !== null) return false;
        // <margin left=… right=…>
        for (const a of attributes.slice(1)) {
          if (a.value === null) continue;
          const n = toFloat(a.value);
          if (n === null) return false;
          if (a.name === 'left') marginLeft = margin(n, a.unit);
          else if (a.name === 'right') marginRight = margin(n, a.unit);
        }
        return true;
      }
      case '/margin':
        marginLeft = marginRight = '0px';
        return true;
      case 'margin-left':
      case 'margin-right': {
        const n = number();
        if (n === null) return false;
        if (name.toLowerCase() === 'margin-left') marginLeft = margin(n, unit);
        else marginRight = margin(n, unit);
        return true;
      }
      case 'line-height': {
        const n = number();
        if (n === null) return false;
        // A part of the font's own line height at the current size
        lineHeight = unit === '%' ? `calc(${n / 100} * ${LINE_HEIGHT} * ${size})` : length(n, unit, size);
        return true;
      }
      case '/line-height':
        lineHeight = null;
        return true;
      case 'scale':
      case 'rotate':
        return number() !== null;
      case '/scale':
      case '/rotate':
        return true;
      case 'table':
        return false;
      case '/table':
      case 'tr':
      case '/tr':
      case 'th':
      case '/th':
      case 'td':
        return true;
      default:
        return false;
    }
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '<') {
      // The tag runs to the next '>', with no '<' before it and fewer than 128 characters
      let end = -1;
      for (let j = i + 1; j < text.length && j - i - 1 < 128; j++) {
        if (text[j] === '<') break;
        if (text[j] === '>') {
          end = j;
          break;
        }
      }
      if (end > 0 && tag(text.substring(i + 1, end))) {
        i = end;
        continue;
      }
    }
    if (c === '\n' || c === '\u000b' || c === ' ' || c === ' ') {
      breakLine();
      continue;
    }
    if (c === '\r') continue;
    addChar(c);
  }
  if (empty) settle();
  // The last line keeps the distance from the line before it
  line.lineHeight = lines.at(-1)?.lineHeight ?? lineHeight;
  lines.push(line);
  return lines;
}

function sameStyle(a: RunStyle, b: RunStyle): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The text a TextMesh Pro text shows, without its tags: what is read aloud. */
export function tmpPlainText(text: string): string {
  return parseTmp(text)
    .map((line) => line.runs.map((run) => ('text' in run ? run.text : ' ')).join(''))
    .join('\n');
}
