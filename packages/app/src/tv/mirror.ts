// The game's page as a screen gets it: its elements, without what is only for the player who holds the device (the
// menus, the buttons, the notes). A copy of the page, rather than a drawing of each window, so that every window, puzzle
// and shop of the three games is there and looks the same. The screen has the same styles and lays it out for its own
// size. Not in Valkyrie.
import { questUIElement } from '../board/Board.ts';
import { pageAsset } from './assets.ts';
import { LAYERS, type Layer, type Tree } from './messages.ts';

/** What does not go to a screen the whole table sees. */
const PRIVATE = [
  '.board-stage',
  '.menu-button',
  '.phase-bar > .button',
  '.descent-buttons',
  '.scroll',
  '.peek-map',
  '.read-aloud',
  '.quest-ui-speaker',
  '.phase-confirm-layer',
  '.quick-options-layer',
  '.rules-help-layer',
  '.notes-layer',
  '.feedback-layer',
  '.tv-layer',
  '.voice-tip',
  '.bar-buttons',
  '.log-window',
  '.test-panel',
  '.hero-selection',
  '.hero-room',
  'canvas, script, style, iframe, input, textarea',
].join();

/** The windows' addresses of pictures made by the page. */
const BLOB = /url\(["']?(blob:[^"')]+)["']?\)/g;

function attributesOf(element: Element): Record<string, string> {
  const attributes: Record<string, string> = {};
  const drawing = element instanceof SVGElement;
  for (const { name, value } of element.attributes) {
    if (drawing ? name.startsWith('on') || name.includes('href') : name !== 'class' && name !== 'style' && name !== 'disabled' && !name.startsWith('data-')) continue;
    attributes[name] = name === 'style' ? value.replace(BLOB, (_, url: string) => `url(asset:${pageAsset(url)})`) : value;
  }
  // Placed between this screen's buttons (play/Hud.tsx), which the other does not have
  if (element.matches('.monster-list')) delete attributes.style;
  if (element instanceof HTMLImageElement) attributes.src = `asset:${pageAsset(element.src)}`;
  // How far a text that did not fit was read, for a screen where it does not fit either
  if (element.scrollTop > 0) attributes['data-tv-scroll'] = (element.scrollTop / (element.scrollHeight - element.clientHeight)).toFixed(2);
  const ui = element instanceof HTMLElement && element.dataset.questUi !== undefined ? questUIElement(element.dataset.questUi) : undefined;
  if (ui !== undefined) {
    const { size, verticalUnits, hAlign, vAlign, location, textSize, border } = ui.qUI;
    const { offsetWidth, offsetHeight } = element as HTMLElement;
    attributes['data-tv-ui'] = JSON.stringify({ size, verticalUnits, hAlign, vAlign, location: { x: location.x, y: location.y }, aspect: ui.aspect, textSize, border, width: offsetWidth, height: offsetHeight } satisfies QuestUIState);
  }
  return attributes;
}

/** Where one of the scenario's own elements goes on any screen (board/questUI.ts), and how big it is on this one. */
export interface QuestUIState {
  size: number;
  verticalUnits: boolean;
  hAlign: number;
  vAlign: number;
  location: { x: number; y: number };
  aspect: number;
  textSize: number;
  border: boolean;
  width: number;
  height: number;
}

export function treeOf(element: Element): Tree | null {
  if (element.matches(PRIVATE)) return null;
  const children: Tree[] = [];
  for (const child of element.childNodes) {
    if (child instanceof Text) {
      if (child.data !== '') children.push(child.data);
    } else if (child instanceof Element) {
      const tree = treeOf(child);
      if (tree !== null) children.push(tree);
    }
  }
  // The windows' layer without its only window would still take its room
  if (children.length === 0 && element.matches('.window-layer, .dialog-stack')) return null;
  return [element.tagName.toLowerCase(), attributesOf(element), children];
}

/** The page's three layers now; empty without a game on the table. */
export function layersOf(playing: boolean): Record<Layer, Tree[]> {
  const layers = Object.fromEntries(LAYERS.map((l) => [l, [] as Tree[]])) as Record<Layer, Tree[]>;
  const screen = playing ? document.querySelector('.quest-screen') : null;
  if (screen === null) return layers;
  const trees = (elements: Iterable<Element>) => [...elements].map(treeOf).filter((t) => t !== null);
  layers.play = trees(screen.querySelectorAll(':scope > .quest-play > *'));
  layers.quest = trees(screen.querySelectorAll('.quest-ui-layer > *'));
  layers.windows = trees(screen.querySelectorAll(':scope > :not(.quest-play)'));
  return layers;
}
