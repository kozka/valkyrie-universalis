// The minis of a test from the editor (minis.ts) on the board, over its pieces and under the quest's UI elements: each
// where its board point is on the screen and as wide as MINI_SIZE there, every frame. Dragged to move, chosen with a
// press; Delete, or the menu of the right button, takes one away. A hero or monster dragged from the panel
// (TestPanel.tsx) goes where it is dropped. Not ported from Valkyrie.
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Game } from '@universalis/engine';
import { getBoardTilt, onBoardFrame } from '../board/Board.ts';
import { boardToScreen, screenToBoard, type BoardPoint, type ViewSize } from '../board/camera.ts';
import { Picture } from '../ui/Picture.tsx';
import { useUI } from '../ui/store.ts';
import { addMini, keepMinisInPlay, lookOf, MINI_SIZE, mayAddMini, minisOn, removeMini, selectMini, useMinis, type Mini, type MiniOf } from './minis.ts';
import { edi } from './text.ts';
import './TestMinis.css';

/** A press that moves further than this, in CSS pixels, drags the mini. */
const DRAG_DISTANCE = 4;
/** The smallest a mini is drawn, in CSS pixels, so that it can still be taken when the board is far. */
const MIN_PIXELS = 16;

/** The type of what the panel drags to the board. */
export const MINI_DRAG = 'application/x-universalis-mini';

/** The layer on screen. */
let shownLayer: HTMLElement | null = null;
/** What is being dragged from the panel. */
let fromPanel: MiniOf | null = null;

export function dragFromPanel(of: MiniOf | null): void {
  fromPanel = of;
}

function view(layer: HTMLElement): ViewSize {
  return { width: layer.clientWidth, height: layer.clientHeight, tilt: getBoardTilt() };
}

/** The board point under a point of the page. */
function boardPointAt(layer: HTMLElement, clientX: number, clientY: number): BoardPoint {
  const rect = layer.getBoundingClientRect();
  return screenToBoard(clientX - rect.left, clientY - rect.top, Game.get().cc.position, view(layer));
}

/** A mini's element where its board point is on the screen, as wide as the mini is there. */
function place(element: HTMLElement, mini: Mini, layer: HTMLElement): void {
  const position = Game.get().cc.position;
  const size = view(layer);
  const { x, y } = boardToScreen(mini, position, size);
  const left = boardToScreen({ x: mini.x - MINI_SIZE / 2, y: mini.y }, position, size).x;
  const right = boardToScreen({ x: mini.x + MINI_SIZE / 2, y: mini.y }, position, size).x;
  const width = Math.max(MIN_PIXELS, right - left);
  const at = `${x.toFixed(1)} ${y.toFixed(1)} ${width.toFixed(1)}`;
  if (element.dataset.at === at) return;
  element.dataset.at = at;
  element.style.transform = `translate(${x - width / 2}px, ${y - width / 2}px)`;
  element.style.setProperty('--size', `${width}px`);
}

function placeAll(layer: HTMLElement): void {
  const minis = new Map(minisOn().map((m) => [String(m.id), m]));
  for (const element of layer.querySelectorAll<HTMLElement>('[data-mini]')) {
    const mini = minis.get(element.dataset.mini!);
    if (mini !== undefined) place(element, mini, layer);
  }
}

/** The nearest place to this one, in steps of a square, where no mini stands. */
function freeSpot(centre: BoardPoint): BoardPoint {
  const minis = minisOn();
  for (let ring = 0; ring < 10; ring++) {
    for (let dy = ring; dy >= -ring; dy--) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const spot = { x: centre.x + dx, y: centre.y + dy };
        if (minis.every((m) => Math.hypot(m.x - spot.x, m.y - spot.y) >= MINI_SIZE)) return spot;
      }
    }
  }
  return centre;
}

/** Puts a mini of it where it goes on the board; one it may not have twice moves there, or is chosen where it is. */
function putMini(of: MiniOf, at: BoardPoint | null): void {
  if (mayAddMini(of)) {
    const spot = at ?? freeSpot(boardMiddle(shownLayer!));
    addMini(of, spot.x, spot.y);
    return;
  }
  const mini = minisOn().findLast((m) => m.of === of)!;
  if (at !== null) {
    mini.x = at.x;
    mini.y = at.y;
  }
  selectMini(mini.id);
}

/** The board point in the middle of what the screen shows of it: right of the heroes, left of the panel. */
function boardMiddle(layer: HTMLElement): BoardPoint {
  const rect = layer.getBoundingClientRect();
  let left = rect.left;
  let right = rect.right;
  const heroes = document.querySelector('.hero-canvas')?.getBoundingClientRect();
  if (heroes !== undefined && heroes.width > 0) left = Math.max(left, heroes.right);
  const panel = document.querySelector('.test-panel')?.getBoundingClientRect();
  if (panel !== undefined && panel.width > 0 && panel.left > (left + right) / 2) right = Math.min(right, panel.left);
  return boardPointAt(layer, (left + right) / 2, rect.top + rect.height / 2);
}

/** A mini of it on the board, in the middle of what the screen shows (the panel's list). */
export function putMiniInView(of: MiniOf): void {
  if (shownLayer !== null) putMini(of, null);
}

function MiniFigure({ mini, selected, onMenu }: { mini: Mini; selected: boolean; onMenu: (id: number, clientX: number, clientY: number) => void }) {
  const look = lookOf(mini.of);
  const grab = useRef<{ pointer: number; dx: number; dy: number; x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const drop = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (grab.current?.pointer !== e.pointerId) return;
    grab.current = null;
    setDragging(false);
  };
  return (
    <button
      type="button"
      className={`test-mini ${look.kind}${selected ? ' selected' : ''}${dragging ? ' dragging' : ''}`}
      data-mini={mini.id}
      // The board takes no press of it (Board.ts)
      data-own-pointer=""
      aria-label={edi('EDITOR_MINI', look.name)}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const at = boardPointAt(e.currentTarget.parentElement!, e.clientX, e.clientY);
        grab.current = { pointer: e.pointerId, dx: mini.x - at.x, dy: mini.y - at.y, x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
        selectMini(mini.id);
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (g === null || g.pointer !== e.pointerId) return;
        if (!dragging && Math.hypot(e.clientX - g.x, e.clientY - g.y) <= DRAG_DISTANCE) return;
        if (!dragging) setDragging(true);
        const layer = e.currentTarget.parentElement!;
        const at = boardPointAt(layer, e.clientX, e.clientY);
        mini.x = at.x + g.dx;
        mini.y = at.y + g.dy;
        place(e.currentTarget, mini, layer);
      }}
      onPointerUp={drop}
      onPointerCancel={drop}
      onLostPointerCapture={drop}
      onContextMenu={(e) => {
        e.preventDefault();
        selectMini(mini.id);
        onMenu(mini.id, e.clientX, e.clientY);
      }}
    >
      <span className="test-mini-base">
        <Picture file={look.picture} name={look.name} className="test-mini-picture" decorative />
      </span>
      {look.number > 0 && <span className="test-mini-number">{look.number}</span>}
      <span className="test-mini-name">{look.name}</span>
    </button>
  );
}

/** The menu of a mini's right button, at the pointer, kept inside the layer. */
function MiniMenu({ menu, close }: { menu: { id: number; x: number; y: number }; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current!;
    const layer = element.parentElement!;
    element.style.left = `${Math.max(0, Math.min(menu.x, layer.clientWidth - element.offsetWidth))}px`;
    element.style.top = `${Math.max(0, Math.min(menu.y, layer.clientHeight - element.offsetHeight))}px`;
    element.querySelector('button')?.focus();
  }, [menu]);
  return (
    <div ref={ref} className="test-mini-menu panel" role="menu" data-own-pointer="" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          removeMini(menu.id);
          close();
        }}
      >
        {edi('EDITOR_MINI_REMOVE')}
      </button>
    </div>
  );
}

export function TestMinis() {
  useUI((s) => s.revision);
  const minis = useMinis((s) => s.minis);
  const selected = useMinis((s) => s.selected);
  const quest = useMinis((s) => s.quest);
  const layer = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ id: number; x: number; y: number } | null>(null);
  const shown = quest === Game.get().currentQuest ? minis : [];

  // A defeated monster's mini leaves the board with it
  useEffect(() => keepMinisInPlay());
  // Each new mini is where it goes before it shows; the board's frames keep them there as the camera moves
  useLayoutEffect(() => placeAll(layer.current!));
  useEffect(() => {
    const element = layer.current!;
    shownLayer = element;
    const stop = onBoardFrame(() => placeAll(element));
    // A press anywhere else lets the mini chosen go; Delete or Backspace takes it away, Escape lets it go
    const away = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest('[data-mini], .test-mini-menu, .test-mini-choice') !== null) return;
      selectMini(null);
      setMenu(null);
    };
    const key = (e: KeyboardEvent) => {
      const chosen = useMinis.getState().selected;
      if (chosen === null || (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"]') !== null)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeMini(chosen);
        setMenu(null);
      } else if (e.key === 'Escape') {
        selectMini(null);
        setMenu(null);
      }
    };
    // A hero or monster dragged from the panel's list goes where it is dropped
    const stage = element.parentElement!;
    const over = (e: DragEvent) => {
      if (fromPanel === null || !e.dataTransfer?.types.includes(MINI_DRAG)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    };
    const dropped = (e: DragEvent) => {
      if (fromPanel === null || !e.dataTransfer?.types.includes(MINI_DRAG)) return;
      e.preventDefault();
      putMini(fromPanel, boardPointAt(element, e.clientX, e.clientY));
      fromPanel = null;
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key);
    stage.addEventListener('dragover', over);
    stage.addEventListener('drop', dropped);
    return () => {
      if (shownLayer === element) shownLayer = null;
      stop();
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key);
      stage.removeEventListener('dragover', over);
      stage.removeEventListener('drop', dropped);
    };
  }, []);

  const menuOn = menu !== null && shown.some((m) => m.id === menu.id) ? menu : null;
  return (
    <div ref={layer} className="test-minis" role="group" aria-label={edi('EDITOR_MINIS')}>
      {shown.map((mini) => (
        <MiniFigure
          key={mini.id}
          mini={mini}
          selected={mini.id === selected}
          onMenu={(id, clientX, clientY) => {
            const rect = layer.current!.getBoundingClientRect();
            setMenu({ id, x: clientX - rect.left, y: clientY - rect.top });
          }}
        />
      ))}
      {menuOn !== null && <MiniMenu menu={menuOn} close={() => setMenu(null)} />}
    </div>
  );
}
