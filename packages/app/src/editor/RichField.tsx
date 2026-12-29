// A scenario's text typed as a game shows it: Unity's rich text (<b>, <i>, <color=…>, <size=…>) drawn while it is
// typed, as Valkyrie's boxes draw it, with a few tools (bold, italic, colour, and the format of each kind of thing a
// text says, textStyles.ts) and, for the texts a game shows, the row of its symbols, each drawn in the box as the
// symbol. What is kept is the text with its tags, as Valkyrie writes it; any other tag stays as it is typed. Kept when
// the box loses the focus (or with Enter on one line), and only when it was changed, so that a text whose tags a game
// reads loosely is never rewritten by just looking at it. Not in Valkyrie.
import { useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EventManager, Game, QuestData, ValkyrieConstants } from '@universalis/engine';
import { languageCode } from '../ui/languages.ts';
import { RICH_TAG } from '../ui/links.ts';
import { withSymbols } from '../ui/Symbols.tsx';
import { Palette, cssOf } from './Colours.tsx';
import { StyleMenu } from './StyleMenu.tsx';
import { stylesFor, type TextStyle } from './textStyles.ts';
import { edi } from './text.ts';

/** The symbols' codes and what a game draws for each ({will} and its character): the packs' too, or only the row's. */
function symbolMap(packs = true): Map<string, string> {
  return EventManager.getCharacterMap(true, packs) ?? new Map();
}

/** A symbol as a piece of the box that is not typed into: the game's symbol, its code kept. */
function symbolNode(code: string, char: string): HTMLElement {
  const chip = document.createElement('span');
  chip.className = 'editor-rich-symbol';
  chip.contentEditable = 'false';
  chip.dataset.code = code;
  chip.title = code;
  // Our own elements, not the author's text: the symbol as the game's texts draw it
  chip.innerHTML = renderToStaticMarkup(<>{withSymbols(char, 's')}</>);
  return chip;
}

/**
 * A character that is not seen, on each side of a symbol with no text there: a browser needs text to put the caret in
 * (Firefox does not type after a symbol at the end of the box, nor Chrome before one at its start). Never in the text.
 */
const GUARD = '\uFEFF';

function guardSymbols(box: HTMLElement): void {
  const selection = window.getSelection();
  for (const chip of box.querySelectorAll<HTMLElement>('[data-code]')) {
    if (!(chip.previousSibling instanceof Text)) chip.before(GUARD);
    const next = chip.nextSibling;
    if (next instanceof Text) {
      // What was typed there was deleted, and left its text empty
      if (next.data === '') {
        const inside = selection !== null && selection.isCollapsed && selection.anchorNode === next;
        next.data = GUARD;
        if (inside) selection.collapse(next, 1);
      }
      continue;
    }
    const parent = chip.parentNode!;
    // The caret just after the symbol goes in the text made for it
    const here = selection !== null && selection.isCollapsed && selection.anchorNode === parent && parent.childNodes[selection.anchorOffset - 1] === chip;
    const guard = document.createTextNode(GUARD);
    chip.after(guard);
    if (here) selection.collapse(guard, 1);
  }
}

/** The symbol beside the caret, with nothing but guards between them. */
function symbolBeside(box: HTMLElement, before: boolean): HTMLElement | null {
  const selection = window.getSelection();
  if (selection === null || !selection.isCollapsed || !(selection.anchorNode instanceof Text) || !box.contains(selection.anchorNode)) return null;
  const text = selection.anchorNode;
  const between = before ? text.data.slice(0, selection.anchorOffset) : text.data.slice(selection.anchorOffset);
  const next = before ? text.previousSibling : text.nextSibling;
  return between.replaceAll(GUARD, '') === '' && next instanceof HTMLElement && next.dataset.code !== undefined ? next : null;
}

/** Text with its symbols' codes as symbols and its line ends as breaks. */
function appendText(parent: Node, text: string, symbols: Map<string, string>, codes: RegExp | null): void {
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (i > 0) parent.appendChild(document.createElement('br'));
    if (codes === null) {
      if (line.length > 0) parent.appendChild(document.createTextNode(line));
      return;
    }
    let last = 0;
    for (const m of line.matchAll(codes)) {
      if (m.index > last) parent.appendChild(document.createTextNode(line.slice(last, m.index)));
      parent.appendChild(symbolNode(m[0], symbols.get(m[0])!));
      last = m.index + m[0].length;
    }
    if (last < line.length) parent.appendChild(document.createTextNode(line.slice(last)));
  });
}

/** An element for a tag, which keeps how the tag was written. */
function tagNode(tag: string, value: string | undefined): HTMLElement {
  if (tag === 'b') return document.createElement('b');
  if (tag === 'i') return document.createElement('i');
  const span = document.createElement('span');
  if (tag === 'color') {
    span.dataset.color = value ?? '';
    span.style.color = cssOf(value ?? '');
  } else {
    span.dataset.size = value ?? '';
    const size = Number.parseFloat(value ?? '');
    if (Number.isFinite(size) && size > 0) span.style.fontSize = `${(size / 20).toFixed(2)}em`;
  }
  return span;
}

/** Fills the box with the text, its tags as formatting (as RichText reads them). */
export function fill(box: HTMLElement, text: string, withCodes: boolean): void {
  box.replaceChildren();
  const symbols = withCodes ? symbolMap() : new Map<string, string>();
  const codes = symbols.size === 0 ? null : new RegExp([...symbols.keys()].map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  const stack: { tag: string; node: Node }[] = [{ tag: '', node: box }];
  let last = 0;
  for (const m of text.matchAll(RICH_TAG)) {
    const [whole, closing, name, value] = m;
    const tag = name!.toLowerCase();
    appendText(stack.at(-1)!.node, text.slice(last, m.index), symbols, codes);
    last = m.index + whole.length;
    if (closing) {
      const at = stack.findLastIndex((o) => o.tag === tag);
      if (at <= 0) appendText(stack.at(-1)!.node, whole, symbols, null);
      else stack.length = at;
      continue;
    }
    const node = tagNode(tag, value);
    stack.at(-1)!.node.appendChild(node);
    stack.push({ tag, node });
  }
  appendText(stack.at(-1)!.node, text.slice(last), symbols, codes);
  // A break at the very end shows only with another after it
  if (text.endsWith('\n')) box.appendChild(document.createElement('br'));
  guardSymbols(box);
}

/** The text with its tags, from what the box holds. */
export function serialize(box: Node): string {
  const out = (node: Node): string => {
    let s = '';
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        s += (child.nodeValue ?? '').replace(/ /g, ' ');
        continue;
      }
      if (!(child instanceof HTMLElement)) continue;
      const tag = child.tagName.toLowerCase();
      if (child.dataset.code !== undefined) {
        s += child.dataset.code;
        continue;
      }
      if (tag === 'br') {
        s += '\n';
        continue;
      }
      let inner = out(child);
      // A line the browser made a block of its own
      if ((tag === 'div' || tag === 'p') && s.length > 0 && !s.endsWith('\n')) inner = '\n' + inner;
      if (inner.length === 0) continue;
      const style = child.style;
      if (child.dataset.size !== undefined) inner = `<size=${child.dataset.size}>${inner}</size>`;
      if (child.dataset.color !== undefined) inner = `<color=${child.dataset.color}>${inner}</color>`;
      else if (tag === 'font' && child.getAttribute('color') !== null) inner = `<color=${child.getAttribute('color')!.toUpperCase()}>${inner}</color>`;
      else if (style.color !== '' && tag === 'span') inner = `<color=${hexOf(style.color)}>${inner}</color>`;
      if (tag === 'i' || tag === 'em' || style.fontStyle === 'italic') inner = `<i>${inner}</i>`;
      if (tag === 'b' || tag === 'strong' || style.fontWeight === 'bold' || Number(style.fontWeight) >= 600) inner = `<b>${inner}</b>`;
      s += inner;
    }
    return s;
  };
  let text = out(box).replaceAll(GUARD, '');
  // The break that only shows the last one
  if (box.lastChild instanceof HTMLBRElement && text.endsWith('\n\n')) text = text.slice(0, -1);
  else if (box.lastChild instanceof HTMLBRElement && box.childNodes.length === 1) text = '';
  return text;
}

/** A CSS colour (rgb(…)) as #RRGGBB. */
function hexOf(css: string): string {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(css);
  if (m === null) return css;
  return '#' + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Where what a format selects starts and ends in the text it writes: characters no text has. */
const MARK_START = '\u0001';
const MARK_END = '\u0002';

/** Takes a mark out of the text under a node, and says where it was. */
function takeMark(root: Node, mark: string): { node: Text; offset: number } | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node as Text;
    const at = text.data.indexOf(mark);
    if (at < 0) continue;
    text.deleteData(at, mark.length);
    return { node: text, offset: at };
  }
  return null;
}

/** The colours a text already uses, as they are written. */
function coloursIn(text: string): string[] {
  return [...new Set([...text.matchAll(/<color=([^>]*)>/gi)].map((m) => m[1]!.trim()))];
}

/** Wraps what is selected in the box in a colour. */
function colourSelection(box: HTMLElement, colour: string): boolean {
  const selection = window.getSelection();
  if (selection === null || selection.rangeCount === 0) return false;
  const range = selection.getRangeAt(0);
  if (range.collapsed || !box.contains(range.commonAncestorContainer)) return false;
  const span = tagNode('color', colour);
  span.appendChild(range.extractContents());
  // A colour inside goes: the new one is the one wanted
  for (const inner of span.querySelectorAll<HTMLElement>('[data-color], font[color]')) inner.replaceWith(...inner.childNodes);
  range.insertNode(span);
  selection.removeAllRanges();
  const after = document.createRange();
  after.selectNodeContents(span);
  selection.addRange(after);
  return true;
}

interface RichFieldProps {
  label: string;
  value: string;
  onDone: (text: string) => void;
  /** Several lines, which grow with the text up to a limit and then scroll. */
  multiline?: boolean;
  /** The row of the game's symbols (the texts a game shows; not the scenario's description or its authors). */
  symbols?: boolean;
  /** The key of the scenario's text it writes, for its language. */
  textKey?: string;
  placeholder?: string;
  /** Valkyrie's SetMaxCharacters, counted on the text with its tags, as Valkyrie counts it. */
  maxLength?: number;
}

export function RichField({ label, value, onDone, multiline = false, symbols = false, textKey, placeholder, maxLength }: RichFieldProps) {
  const box = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);
  /** Where the caret was when the box lost the focus, where a symbol pressed afterwards goes. */
  const caret = useRef<Range | null>(null);
  const [palette, setPalette] = useState<HTMLElement | null>(null);
  const [styles, setStyles] = useState<HTMLElement | null>(null);
  const [showSymbols, setShowSymbols] = useState(multiline);
  const [empty, setEmpty] = useState(value.length === 0);
  const lang = textKey === undefined ? undefined : languageCode(Game.get().currentLang);
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null || (document.activeElement === element && dirty.current)) return;
    fill(element, value, symbols);
    // Kept with Enter, the box still has the focus: the caret would go to the start
    if (document.activeElement === element) window.getSelection()?.setPosition(element, element.childNodes.length);
    // A kept caret would now be at the start: a symbol goes at the end instead
    caret.current = null;
    dirty.current = false;
    setEmpty(value.length === 0);
  }, [value, symbols]);
  const changed = () => {
    dirty.current = true;
    if (box.current !== null) guardSymbols(box.current);
    setEmpty((box.current?.textContent ?? '').replaceAll(GUARD, '').length === 0 && box.current?.querySelector('[data-code]') === null);
  };
  const done = () => {
    const element = box.current;
    const selection = window.getSelection();
    caret.current = element !== null && selection !== null && selection.rangeCount > 0 && element.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : null;
    if (element === null || !dirty.current) return;
    let text = serialize(element);
    // A break the browser put on its own in a box of one line
    if (!multiline && !value.includes('\n')) text = text.replaceAll('\n', '');
    dirty.current = false;
    if (text !== value) onDone(text);
  };
  const command = (name: 'bold' | 'italic') => {
    box.current?.focus();
    document.execCommand('styleWithCSS', false, 'false');
    document.execCommand(name);
    changed();
  };
  /** The box's selection, with the focus in it: where it is, or where the caret was when it lost the focus, or the end. */
  const selectionInBox = (): Selection | null => {
    const element = box.current;
    if (element === null) return null;
    const focused = document.activeElement === element;
    element.focus();
    const selection = window.getSelection();
    if (selection === null) return null;
    if (!focused || selection.rangeCount === 0 || !element.contains(selection.anchorNode)) {
      const kept = caret.current !== null && element.contains(caret.current.startContainer) ? caret.current : null;
      const range = kept ?? document.createRange();
      if (kept === null) {
        range.selectNodeContents(element);
        range.collapse(false);
      }
      selection.removeAllRanges();
      selection.addRange(range);
    }
    return selection.rangeCount > 0 ? selection : null;
  };
  const insertSymbol = (code: string, char: string) => {
    const selection = selectionInBox();
    if (selection === null) return;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const chip = symbolNode(code, char);
    range.insertNode(chip);
    range.setStartAfter(chip);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    changed();
  };
  /**
   * A format around what is selected, which stays selected; with nothing selected, its example where the caret is,
   * selected to be typed over (or the caret after a mark that has none). One that writes a whole sentence (Place the
   * tile) takes the place of what is selected.
   */
  const applyStyle = (style: TextStyle) => {
    setStyles(null);
    const selection = selectionInBox();
    if (selection === null) return;
    const range = selection.getRangeAt(0);
    const chosen = document.createElement('div');
    if (!range.collapsed) chosen.appendChild(range.cloneContents());
    const selected = serialize(chosen);
    let text: string;
    if (selected === '' || style.replaces === true) {
      const [before, example, after] = style.write();
      text = before + MARK_START + example + MARK_END + after;
      if (selected === '') range.collapse(true);
      else range.deleteContents();
    } else {
      const [open, close] = style.wrap();
      text = open + MARK_START + selected + MARK_END + close;
      range.deleteContents();
    }
    const made = document.createElement('div');
    fill(made, text, symbols);
    const start = takeMark(made, MARK_START);
    const end = takeMark(made, MARK_END);
    const last = made.lastChild;
    const nodes = document.createDocumentFragment();
    nodes.append(...made.childNodes);
    range.insertNode(nodes);
    const after = document.createRange();
    if (start !== null && end !== null) {
      after.setStart(start.node, start.offset);
      after.setEnd(end.node, end.offset);
    } else if (last !== null) {
      after.setStartAfter(last);
    }
    selection.removeAllRanges();
    selection.addRange(after);
    changed();
  };
  const key = (e: ReactKeyboardEvent) => {
    if ((e.key === 'Backspace' || e.key === 'Delete') && box.current !== null) {
      // One press deletes the symbol, not the guard beside it
      const chip = symbolBeside(box.current, e.key === 'Backspace');
      if (chip !== null) {
        e.preventDefault();
        chip.remove();
        changed();
        return;
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (multiline) {
        document.execCommand('insertLineBreak');
        changed();
      } else done();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'b' || e.key === 'i')) {
      e.preventDefault();
      command(e.key === 'b' ? 'bold' : 'italic');
    }
  };
  /** The tiles the event whose dialog this is adds, which the Styles menu's Place the tile names. */
  const tiles = (): string[] => {
    if (textKey === undefined || !textKey.endsWith('.text')) return [];
    const components = Game.get().currentQuest?.qd.components;
    const event = components?.get(textKey.substring(0, textKey.length - '.text'.length));
    if (!(event instanceof QuestData.Event)) return [];
    return event.addComponents.filter((n) => components!.get(n) instanceof QuestData.Tile);
  };
  const chars = symbols ? symbolMap(false) : null;
  // The formats are Mansions' (its symbols, its explorations): Descent's texts have none yet
  const mansions = Game.get().gameType.typeName() === ValkyrieConstants.typeMom;
  return (
    <div className={'editor-rich' + (multiline ? ' editor-rich-multi' : ' editor-rich-line')}>
      <div className="editor-rich-tools" role="toolbar" aria-label={edi('EDITOR_FORMAT_TOOLS')} onMouseDown={(e) => e.preventDefault()}>
        <button type="button" className="editor-rich-tool" title={`${edi('EDITOR_BOLD')} (Ctrl+B)`} aria-label={edi('EDITOR_BOLD')} onClick={() => command('bold')}>
          <b>B</b>
        </button>
        <button type="button" className="editor-rich-tool" title={`${edi('EDITOR_ITALIC')} (Ctrl+I)`} aria-label={edi('EDITOR_ITALIC')} onClick={() => command('italic')}>
          <i>I</i>
        </button>
        <button type="button" className="editor-rich-tool editor-rich-colour" title={edi('EDITOR_COLOUR')} aria-label={edi('EDITOR_COLOUR')} aria-expanded={palette !== null} onClick={(e) => setPalette(palette === null ? e.currentTarget : null)}>
          A
        </button>
        {mansions && (
          <button type="button" className="editor-rich-tool" title={edi('EDITOR_STYLES_TITLE')} aria-haspopup="menu" aria-expanded={styles !== null} onClick={(e) => setStyles(styles === null ? e.currentTarget : null)}>
            {edi('EDITOR_STYLES')}
          </button>
        )}
        {chars !== null && !multiline && (
          <button type="button" className="editor-rich-tool" title={edi('EDITOR_SYMBOLS')} aria-label={edi('EDITOR_SYMBOLS')} aria-pressed={showSymbols} onClick={() => setShowSymbols(!showSymbols)}>
            ✦
          </button>
        )}
        {chars !== null && showSymbols && (
          <span className="editor-symbols" role="group" aria-label={edi('EDITOR_SYMBOLS')}>
            {[...chars].map(([code, char]) => (
              <button key={code} type="button" className="editor-back" title={code} aria-label={code} onClick={() => insertSymbol(code, char)}>
                {withSymbols(char, code)}
              </button>
            ))}
          </span>
        )}
      </div>
      <div
        ref={box}
        className="editor-rich-box"
        role="textbox"
        aria-label={label}
        aria-multiline={multiline}
        contentEditable
        suppressContentEditableWarning
        spellCheck={textKey !== undefined}
        lang={lang}
        data-placeholder={empty ? placeholder : undefined}
        onInput={changed}
        onBeforeInput={(e) => {
          if (maxLength !== undefined && box.current !== null && serialize(box.current).length >= maxLength) e.preventDefault();
        }}
        onBlur={done}
        onKeyDown={key}
        onPaste={(e) => {
          // Only text: what is pasted is typed, tags and all
          e.preventDefault();
          const text = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
          document.execCommand('insertText', false, multiline ? text : text.replace(/\n/g, ' '));
          changed();
        }}
      />
      {palette !== null && (
        <Palette
          label={edi('EDITOR_COLOUR')}
          anchor={palette}
          value=""
          extra={coloursIn(value)}
          onPick={(c) => {
            setPalette(null);
            if (box.current !== null && colourSelection(box.current, c)) changed();
          }}
          onClose={() => setPalette(null)}
        />
      )}
      {styles !== null && <StyleMenu anchor={styles} multiline={multiline} styles={stylesFor(tiles())} onPick={applyStyle} onClose={() => setStyles(null)} />}
    </div>
  );
}
