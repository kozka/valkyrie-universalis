// TextMesh Pro's rich text (ui/tmpParse.ts), which Valkyrie draws in the quest's UI texts marked richText (Quest.cs
// UI.UI). What TextMesh Pro 2.1.4 does is in TMP_Text.cs ValidateHtmlTag. Not ported from Valkyrie.
import { describe, expect, it } from 'vitest';
import { parseTmp, tmpPlainText, tmpReplaceInline, type TmpLine } from '../src/ui/tmpParse.ts';

/** Each line's text, as shown. */
const shown = (lines: TmpLine[]) => lines.map((l) => l.runs.map((r) => ('text' in r ? r.text : '␣')).join(''));
const runs = (text: string) => parseTmp(text).flatMap((l) => l.runs.filter((r) => 'text' in r));

describe('TextMesh Pro rich text', () => {
  it('lays out The Last Bell prologue: aligned left, lines 140 % apart, the spaces kept', () => {
    const lines = parseTmp('<align=left><line-height=140%>24 de diciembre\n\n La nieve <color=red>cae</color>\n estrecho</line-height></align>');
    expect(shown(lines)).toEqual(['24 de diciembre', '', ' La nieve cae', ' estrecho']);
    expect(lines.map((l) => l.align)).toEqual(['left', 'left', 'left', 'left']);
    expect(lines[0]!.lineHeight).toBe('calc(1.4 * var(--font-line-height, 1.15) * var(--tmp-font-size, 1em))');
    // The last line keeps the distance from the one before
    expect(lines[3]!.lineHeight).toBe(lines[2]!.lineHeight);
    const red = runs('<align=left>La <color=red>cae</color>')[1]!;
    expect('text' in red && red.style.colour).toEqual({ rgb: '255 0 0', alpha: 1 });
  });

  it('centres a text without alignment, as Valkyrie sets it', () => {
    expect(parseTmp('a\nb').map((l) => l.align)).toEqual(['center', 'center']);
  });

  it('gives a line the alignment in force at its last character, and goes back with </align>', () => {
    expect(parseTmp('a<align=right>b\nc</align>\nd').map((l) => l.align)).toEqual(['right', 'right', 'center']);
    expect(parseTmp('<align="justified">a\n<align=flush>b').map((l) => l.align)).toEqual(['justify', 'flush']);
  });

  it('shows as text the tags and values it does not know, as TextMesh Pro does', () => {
    expect(shown(parseTmp('<name>a'))).toEqual(['<name>a']);
    expect(shown(parseTmp('<Align=left>a'))).toEqual(['<Align=left>a']);
    expect(shown(parseTmp('<align=Left>a'))).toEqual(['<align=Left>a']);
    // Misterio en Seahide: TextMesh Pro knows ten colour names, not cyan or magenta
    expect(shown(parseTmp('<color=cyan>a</color>'))).toEqual(['<color=cyan>a']);
    expect(shown(parseTmp('<color="#ff0000">a'))).toEqual(['<color="#ff0000">a']);
    expect(shown(parseTmp('<color>a'))).toEqual(['<color>a']);
    expect(shown(parseTmp('a < b > c'))).toEqual(['a < b > c']);
    expect(shown(parseTmp('<<b>a'))).toEqual(['<a']);
  });

  it('takes capitals for the tag but not for its value, and hides closing tags with nothing open', () => {
    expect(shown(parseTmp('<B>a</B></i></color></align>b'))).toEqual(['ab']);
    expect(runs('<B>a')[0]).toMatchObject({ style: { bold: true } });
  });

  it('keeps a count or stack for each kind of tag, so tags may cross', () => {
    const [a, b, c] = runs('<b>a<i>b</b>c</i>');
    expect(a).toMatchObject({ text: 'a', style: { bold: true, italic: false } });
    expect(b).toMatchObject({ text: 'b', style: { bold: true, italic: true } });
    expect(c).toMatchObject({ text: 'c', style: { bold: false, italic: true } });
    const nested = runs('<color=red>a<color=blue>b</color>c</color>d');
    expect(nested.map((r) => 'text' in r && r.style.colour.rgb)).toEqual(['255 0 0', '0 0 255', '255 0 0', null]);
  });

  it("uses Unity's values for its colour names and reads hex colours by their length", () => {
    const colours = runs('<color=green>a<color=yellow>b<color=orange>c<color=purple>d<#40ff80>e<color=#FFF8>f<#12345>g');
    expect(colours.map((r) => 'text' in r && r.style.colour)).toEqual([
      { rgb: '0 255 0', alpha: 1 },
      { rgb: '255 235 4', alpha: 1 },
      { rgb: '255 128 0', alpha: 1 },
      { rgb: '160 32 240', alpha: 1 },
      { rgb: '64 255 128', alpha: 1 },
      // f, and <#12345>g as text: a tag of 6 characters is not a colour
      { rgb: '255 255 255', alpha: 136 / 255 },
    ]);
    expect(shown(parseTmp('<#12345>g'))).toEqual(['<#12345>g']);
  });

  it('counts sizes from the element size: parts, font units, more or less units, and units', () => {
    const sizes = runs('<size=70%>a</size><size=1.5em>b</size><size=+10>c</size><size=50>d</size><size="130%">e');
    expect(sizes.map((r) => 'text' in r && r.style.size)).toEqual([
      'calc(var(--tmp-font-size, 1em) * 0.7)',
      'calc(var(--tmp-font-size, 1em) * 1.5)',
      'calc(var(--tmp-font-size, 1em) + 10px)',
      '50px',
      // Between quotes the % is no unit: 130 units
      '130px',
    ]);
  });

  it('indents from the tag on, and starts the next lines there too', () => {
    const [first, second, third] = parseTmp('<indent=10%>a\nb</indent>\nc');
    expect(first).toMatchObject({ firstIndent: '10%', indent: '10%' });
    // </indent> after its last character: the line wrapped where it was
    expect(second).toMatchObject({ firstIndent: '10%', indent: '10%' });
    expect(third).toMatchObject({ firstIndent: '0px', indent: '0px' });
  });

  it('replaces <br>, <nbsp> and the default style sheet before reading the tags, also inside <noparse>', () => {
    expect(tmpReplaceInline('a<br>b<BR>c<nbsp>d')).toBe('a\nb\nc d');
    expect(tmpReplaceInline('<style="H2">T</style>')).toBe('<size=1.5em><b><#4080FF>T</size></b></color>');
    expect(tmpReplaceInline('<style=Unknown>T</style>')).toBe('<style=Unknown>T');
    expect(shown(parseTmp('<noparse><b>a<br></b></noparse>c'))).toEqual(['<b>a', '</b>c']);
  });

  it('underlines, writes above the line and changes the case', () => {
    expect(runs('<u>a</u><sup>2</sup><uppercase>b</uppercase><smallcaps>c')).toMatchObject([
      { text: 'a', style: { underline: true } },
      { text: '2', style: { sup: 1 } },
      { text: 'b', style: { letterCase: 'upper' } },
      { text: 'c', style: { letterCase: 'smallcaps' } },
    ]);
  });

  it('reads the text aloud without its tags', () => {
    expect(tmpPlainText('<align=left><line-height=140%>La <i>nieve</i></line-height></align>')).toBe('La nieve');
  });
});
