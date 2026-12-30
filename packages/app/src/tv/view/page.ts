// The game's page on the television, made from what mirror.ts copied: each change is made on the elements already there,
// so that their animations go on. What comes is data: only known elements and attributes are made of it. Not in Valkyrie.
import { questUIBorder, questUIFontSize, questUIRect } from '../../board/questUI.ts';
import type { Tree } from '../messages.ts';
import type { QuestUIState } from '../mirror.ts';

const SVG = 'http://www.w3.org/2000/svg';
const REFUSED = new Set(['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'foreignobject']);

/** The addresses of the pictures that have come, and how to ask for the others. */
export interface Pictures {
  url(id: string): string | undefined;
  need(id: string): void;
}

const sent = new WeakMap<Element, Record<string, string>>();

/** Makes the box hold these trees, by their places. */
export function setChildren(box: Element, trees: readonly Tree[], pictures: Pictures): void {
  trees.forEach((tree, i) => setChild(box, i, tree, pictures));
  while (box.childNodes.length > trees.length) box.lastChild!.remove();
}

export function setChild(box: Element, i: number, tree: Tree, pictures: Pictures): void {
  const old = box.childNodes[i];
  if (typeof tree === 'string') {
    if (old instanceof Text) {
      if (old.data !== tree) old.data = tree;
      return;
    }
    const text = document.createTextNode(tree);
    if (old === undefined) box.append(text);
    else old.replaceWith(text);
    return;
  }
  const [tag, attributes, children] = tree;
  if (!/^[a-z][a-z0-9]*$/i.test(tag) || REFUSED.has(tag.toLowerCase())) return setChild(box, i, '', pictures);
  let element: Element;
  // The same element goes on; another window in its place starts anew, so that it comes in as it does on the device
  if (old instanceof Element && old.localName.toLowerCase() === tag && sent.get(old)?.['data-quest-ui'] === attributes['data-quest-ui']) element = old;
  else {
    element = tag === 'svg' || box instanceof SVGElement ? document.createElementNS(SVG, tag) : document.createElement(tag);
    if (old === undefined) box.append(element);
    else old.replaceWith(element);
  }
  setAttributes(element, attributes, pictures);
  setChildren(element, children, pictures);
}

function setAttributes(element: Element, attributes: Record<string, string>, pictures: Pictures): void {
  const before = sent.get(element) ?? {};
  for (const name of Object.keys(before)) if (!(name in attributes)) element.removeAttribute(name);
  const wants = new Set<string>();
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith('on') || name.includes('href')) continue;
    let missing = false;
    const shown = value.replace(/asset:(a\d+)/g, (_, id: string) => {
      const url = pictures.url(id);
      if (url !== undefined) return url;
      missing = true;
      wants.add(id);
      return '';
    });
    if (name === 'src' && missing) element.removeAttribute('src');
    else if (element.getAttribute(name) !== shown) element.setAttribute(name, shown);
  }
  sent.set(element, attributes);
  if (wants.size > 0) element.setAttribute('data-tv-wants', [...wants].join(' '));
  else element.removeAttribute('data-tv-wants');
  for (const id of wants) pictures.need(id);
}

/** Shows a picture that has just come in the elements that wait for it. */
export function pictureCame(id: string, pictures: Pictures): void {
  for (const element of document.querySelectorAll(`[data-tv-wants~="${id}"]`)) setAttributes(element, sent.get(element)!, pictures);
}

/** What depends on this screen's size: the scenario's own elements, and how far a text is read. */
export function layOut(): void {
  const screen = { width: window.innerWidth, height: window.innerHeight };
  for (const element of document.querySelectorAll<HTMLElement>('[data-tv-ui]')) {
    const ui = JSON.parse(element.dataset.tvUi!) as QuestUIState;
    const rect = questUIRect(ui, ui.aspect, screen);
    for (const side of ['left', 'top', 'width', 'height'] as const) element.style[side] = `${rect[side]}px`;
    element.style.setProperty('--border', `${ui.border ? questUIBorder(screen) : 0}px`);
    const text = element.querySelector<HTMLElement>('.quest-ui-text');
    if (text !== null) {
      const size = `${questUIFontSize(ui.textSize, screen)}px`;
      text.style.fontSize = size;
      text.style.setProperty('--tmp-font-size', size);
    }
    // A picture cut out of a bigger one is measured in the device's pixels: it is scaled as a whole
    const picture = element.querySelector<HTMLElement>(':scope > .quest-ui-picture');
    if (picture !== null && ui.width > 0 && ui.height > 0) {
      picture.style.position = 'absolute';
      picture.style.width = `${ui.width}px`;
      picture.style.height = `${ui.height}px`;
      picture.style.transformOrigin = '0 0';
      picture.style.transform = `scale(${rect.width / ui.width}, ${rect.height / ui.height})`;
    }
  }
  for (const element of document.querySelectorAll<HTMLElement>('[data-tv-scroll]')) element.scrollTop = Number(element.dataset.tvScroll) * (element.scrollHeight - element.clientHeight);
}
