// TextMesh Pro's rich text (tmpParse.ts) drawn with CSS: a block for each line, with its alignment, indent, margins and
// line height, and a span for each run of text. Not ported from Valkyrie.
import type { CSSProperties, ReactNode } from 'react';
import { withSymbols } from './Symbols.tsx';
import { BASE_SIZE, parseTmp, type Align, type Colour, type RunStyle, type TmpLine, type TmpRun } from './tmpParse.ts';

function colourCss(c: Colour): string | undefined {
  return c.rgb === null ? undefined : `rgb(${c.rgb} / ${Number(c.alpha.toFixed(3))})`;
}

function runCss(s: RunStyle): CSSProperties {
  const css: CSSProperties = {};
  const colour = colourCss(s.colour);
  if (colour !== undefined) css.color = colour;
  // <alpha> on the element's own colour
  else if (s.colour.alpha < 1) css.opacity = Number(s.colour.alpha.toFixed(3));
  if (s.bold) css.fontWeight = 'bold';
  if (s.italic) css.fontStyle = 'italic';
  const decoration = [s.underline ? 'underline' : '', s.strike ? 'line-through' : ''].filter((d) => d !== '').join(' ');
  if (decoration !== '') css.textDecoration = decoration;
  if (s.mark !== null) css.backgroundColor = colourCss(s.mark);
  if (s.letterCase === 'upper') css.textTransform = 'uppercase';
  else if (s.letterCase === 'lower') css.textTransform = 'lowercase';
  else if (s.letterCase === 'smallcaps') css.fontVariant = 'small-caps';
  if (s.size !== BASE_SIZE) css.fontSize = s.size;
  if (s.cspace !== null) css.letterSpacing = s.cspace;
  if (s.voffset !== null) {
    css.position = 'relative';
    css.top = `calc(-1 * ${s.voffset})`;
  }
  if (s.nobr) css.whiteSpace = 'pre';
  if (s.font !== null) css.fontFamily = s.font;
  return css;
}

const ALIGN_CSS: Record<Align, CSSProperties> = {
  left: { textAlign: 'left' },
  center: { textAlign: 'center' },
  right: { textAlign: 'right' },
  // Justified leaves the last line of a paragraph alone; flush spreads it too
  justify: { textAlign: 'justify' },
  flush: { textAlign: 'justify', textAlignLast: 'justify' },
};

function lineCss(line: TmpLine): CSSProperties {
  const css: CSSProperties = { display: 'block', ...ALIGN_CSS[line.align] };
  if (line.indent !== '0px' || line.firstIndent !== '0px') {
    css.paddingLeft = line.marginLeft === '0px' ? line.indent : `calc(${line.marginLeft} + ${line.indent})`;
    if (line.firstIndent !== line.indent) css.textIndent = `calc(${line.firstIndent} - ${line.indent})`;
  } else if (line.marginLeft !== '0px') css.paddingLeft = line.marginLeft;
  if (line.marginRight !== '0px') css.paddingRight = line.marginRight;
  if (line.width !== null) css.maxWidth = line.width;
  if (line.lineHeight !== null) css.lineHeight = line.lineHeight;
  return css;
}

function renderRun(run: TmpRun, key: string): ReactNode {
  if ('space' in run) return <span key={key} style={{ display: 'inline-block', width: run.space }} />;
  let content: ReactNode = withSymbols(run.text, key);
  for (let n = 0; n < run.style.sub; n++) content = <sub>{content}</sub>;
  for (let n = 0; n < run.style.sup; n++) content = <sup>{content}</sup>;
  return (
    <span key={key} style={runCss(run.style)}>
      {content}
    </span>
  );
}

/** A TextMesh Pro text as React elements: a block for each line, an empty line as a line break. */
export function TmpText({ text }: { text: string }) {
  return (
    <>
      {parseTmp(text).map((line, l) => (
        <span key={l} className="tmp-line" style={lineCss(line)}>
          {line.runs.length === 0 ? <br /> : line.runs.map((run, r) => renderRun(run, `${l}-${r}`))}
        </span>
      ))}
    </>
  );
}
