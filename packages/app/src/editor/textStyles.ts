// The format each kind of thing a scenario's text says always has, as the skill mansiones-valkyrie sets it out
// (references/formato-textos.md, from the work of La bruma maldita 2 in the store): a test's skill in blue, what is
// gained in green and what is lost in crimson, where to place a figure in gold, notes, warnings and rules, so that the
// table sees at a glance what to do. The text tools (RichField.tsx, StyleMenu.tsx) put one around what is selected or,
// with nothing selected, write it where the caret is. The colours are for the game's dark windows. Not in Valkyrie.
import { edi } from './edi.ts';

const SKILL = '#00BFFF';
const GAIN = '#7CFC00';
const LOSS = '#DC143C';
const PLACE = '#FFD700';
const NOTE = '#7D90A6';
const WARNING = '#FF8C00';
const RULES = '#FFEBCD';
const MYTHOS = '#800080';
const DIVIDER = '#BDB76B';
const HERO = '#00FFFF';
const ACTION = '#7B68EE';

/** A format: what goes around what is selected and what it writes with nothing selected. */
export interface TextStyle {
  /** EDITOR_STYLE_<id> names it. */
  id: string;
  /** Only for the texts of several lines: it breaks the line, or stands on one of its own. */
  block?: boolean;
  /** What goes before and after what is selected. */
  wrap: () => [string, string];
  /** With nothing selected, what it writes: before, what is selected afterwards to type over, after. */
  write: () => [string, string, string];
}

/** The parts of an editor text around its {0}. */
function around(key: string): [string, string] {
  const text = edi(key);
  const at = text.indexOf('{0}');
  return at < 0 ? [text, ''] : [text.substring(0, at), text.substring(at + 3)];
}

/** A format that colours what is selected, between a mark before and after it, and writes an example of its own. */
function coloured(id: string, colour: string, before: string, after: string, example: () => string): TextStyle {
  const wrap = (): [string, string] => [`<color=${colour}>${before}`, `${after}</color>`];
  return { id, wrap, write: () => [wrap()[0], example(), wrap()[1]] };
}

export const TEXT_STYLES: readonly TextStyle[] = [
  {
    id: 'TEST',
    wrap: () => [`<color=${SKILL}><b>`, '</b></color>'],
    write: () => {
      const [before, after] = around('EDITOR_STYLE_TEST_TEXT');
      return [`${before}<color=${SKILL}><b>`, '{observation}', `</b></color>${after}`];
    },
  },
  coloured('GAIN', GAIN, '«', '»', () => edi('EDITOR_STYLE_GAIN_TEXT')),
  coloured('LOSS', LOSS, '«⚠ ', '»', () => edi('EDITOR_STYLE_LOSS_TEXT')),
  coloured('MOVE', GAIN, '«', '»', () => edi('EDITOR_STYLE_MOVE_TEXT')),
  coloured('CLUES', GAIN, '«', '»', () => edi('EDITOR_STYLE_CLUES_TEXT')),
  coloured('PLACE', PLACE, '⪻', '⪼', () => edi('EDITOR_STYLE_PLACE_TEXT')),
  {
    id: 'NOTE',
    wrap: () => {
      const [before, after] = around('EDITOR_STYLE_NOTE_TEXT');
      return [`<color=${NOTE}>${before}`, `${after}</color>`];
    },
    write: () => {
      const [before, after] = around('EDITOR_STYLE_NOTE_TEXT');
      return [`<color=${NOTE}>${before}`, edi('EDITOR_STYLE_NOTE_SAMPLE'), `${after}</color>`];
    },
  },
  coloured('WARNING', WARNING, '⚠ ', ' ⚠', () => edi('EDITOR_STYLE_WARNING_TEXT')),
  {
    id: 'RULES',
    block: true,
    wrap: () => [`<color=${RULES}>${edi('EDITOR_STYLE_RULES_TEXT')}\n▪ `, '</color>'],
    write: () => [`<color=${RULES}>${edi('EDITOR_STYLE_RULES_TEXT')}\n▪ `, edi('EDITOR_STYLE_RULES_SAMPLE'), '</color>'],
  },
  // Marks: what is selected stays after them as it was
  { id: 'MYTHOS', wrap: () => [`<color=${MYTHOS}><b>✦</b></color> `, ''], write: () => [`<color=${MYTHOS}><b>✦</b></color> `, '', ''] },
  { id: 'DIVIDER', block: true, wrap: () => [`<color=${DIVIDER}>━━━━⊱⋆⊰━━━━</color>`, ''], write: () => [`<color=${DIVIDER}>━━━━⊱⋆⊰━━━━</color>`, '', ''] },
  { id: 'HERO', wrap: () => [`<color=${HERO}>`, '</color>'], write: () => [`<color=${HERO}>`, '{rnd:hero}', '</color>'] },
  { id: 'ACTION', wrap: () => [`<color=${ACTION}>`, '</color>'], write: () => [`<color=${ACTION}>{action}</color> `, '', ''] },
];
