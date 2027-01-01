// The scenario editor's board: the game's (board/Board.ts) with a grid over the tiles, a strong line every step a tile
// snaps to and fainter ones every step the other pieces snap to, in the theme's accent, repeated over the table like
// its felt, and an outline round the pieces that are chosen, related to it or under the pointer (outline.ts). Here and not in Board.ts, so that the published app has none of it. Not in Valkyrie, whose editor draws no
// grid.
import { Container, Texture, type Ticker } from 'pixi.js';
import { Game, type GameObject } from '@universalis/engine';
import { Board } from '../board/Board.ts';
import { pixelsPerUnit, positionShowing } from '../board/camera.ts';
import { createQuad, destroyQuad, placeQuad, type Quad } from '../board/perspective.ts';
import { TABLE_SIZE } from '../board/table.ts';
import type { MapMark } from './mapLight.ts';
import { Outline, type Placement } from './outline.ts';
import { textureShape } from './pictureShape.ts';
import { onPiece } from './shape.ts';

/** The steps of the grid, in board units: a tile's (GameType.TileRound) and a piece's (GameType.SelectionRound). */
export interface GridSteps {
  major: number;
  minor: number;
  /** How far the lines are from 0: half a square where a piece's place is the middle of its square (Descent). */
  offset: number;
}

/** An outline's line and glow, in CSS pixels whatever the zoom. */
const LINE = { chosen: 2.5, added: 2, removed: 2, hover: 1.5 };
const GLOW = { chosen: 14, added: 9, removed: 9, hover: 4 };
/** How long the outline of what was found from a list flashes, in seconds, and how many times. */
const FLASH = 1.5;
const FLASHES = 3;
/** How far from a token or a door, in CSS pixels, a press is still on it. */
const NEAR = 5;

/** One square of the major step, split by fainter lines into squares of the minor one; each line straddles its edge. */
function gridTexture(colour: string, steps: GridSteps): Texture {
  const size = 256;
  const divisions = Math.max(1, Math.round(steps.major / steps.minor));
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d')!;
  context.fillStyle = colour;
  const line = (at: number, alpha: number) => {
    context.globalAlpha = alpha;
    context.fillRect(at - 1, 0, 2, size);
    context.fillRect(0, at - 1, size, 2);
  };
  line(0, 0.25);
  line(size, 0.25);
  for (let i = 1; i < divisions; i++) line((size * i) / divisions, 0.1);
  const texture = Texture.from(canvas, true);
  texture.source.autoGenerateMipmaps = true;
  texture.source.style.addressMode = 'repeat';
  texture.source.style.maxAnisotropy = 8;
  return texture;
}

export class EditorBoard extends Board {
  /** Where the editor's own theme is read. */
  private readonly themed: HTMLElement;
  private readonly steps: GridSteps;
  private readonly colour: string;
  private grid: Quad | null = null;
  private gridShown = true;
  private colours = { chosen: '', added: '', removed: '', hover: '#ffffff' };
  private marks: ReadonlyMap<string, MapMark> = new Map();
  private hover: string | null = null;
  private readonly outlines = new Map<string, Outline>();
  private readonly outlineLayer = new Container();
  /** Seconds since the flash began. */
  private flashed = FLASH;
  /** The map's panels change its size without the window's: the canvas follows its box. */
  private readonly sized: ResizeObserver;

  constructor(host: HTMLElement, canvasHost: HTMLElement, steps: GridSteps) {
    super(host, canvasHost);
    this.themed = host;
    this.steps = steps;
    this.colour = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    this.sized = new ResizeObserver(() => this.app?.queueResize());
    this.sized.observe(canvasHost);
    this.readColours();
  }

  /** The outlines' colours, those of the editor's own theme. */
  readColours(): void {
    const theme = getComputedStyle(this.themed);
    const colour = (name: string) => theme.getPropertyValue(name).trim();
    this.colours = { ...this.colours, chosen: colour('--accent-bright'), added: colour('--graph-add'), removed: colour('--graph-remove') };
  }

  /** The pieces with an outline, and why. */
  setMarks(marks: ReadonlyMap<string, MapMark>): void {
    this.marks = marks;
  }

  /** The piece under the pointer, or none. */
  setHover(name: string | null): void {
    this.hover = name;
  }

  /** By what is seen of each piece: the empty part of a tile's picture is the tile under it, or the table. */
  override piecesAt(point: { x: number; y: number }): GameObject[] {
    const near = NEAR / pixelsPerUnit(Game.get().cc.position.z, this.view());
    return super.piecesAt(point).filter((gameObject) => {
      const drawn = this.drawn.get(gameObject);
      if (drawn === undefined || drawn.quad === null || drawn.placed.length < 5) return true;
      const shape = textureShape(drawn.quad.texture);
      return shape === null || onPiece(shape, drawn.placed, point, drawn.token ? near : 0);
    });
  }

  /** The outlines flash, to be found at once; not for who asks for less movement. */
  flash(): void {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.flashed = 0;
  }

  /** The pieces with an outline now, and what it says (for tests). */
  outlined(): Record<string, string> {
    return Object.fromEntries([...this.outlines.keys()].map((name) => [name, this.marks.get(name) ?? 'hover']));
  }

  private readonly outline = (ticker: Ticker): void => {
    this.flashed = Math.min(FLASH, this.flashed + ticker.deltaMS / 1000);
    const flash = Math.sin((this.flashed / FLASH) * FLASHES * Math.PI) ** 2;
    const items = Game.get().currentQuest?.boardItems;
    const unit = 1 / pixelsPerUnit(Game.get().cc.position.z, this.view());
    const wanted = new Map<string, MapMark | 'hover'>(this.marks);
    if (this.hover !== null && !wanted.has(this.hover)) wanted.set(this.hover, 'hover');
    const alive = new Set<string>();
    for (const [name, mark] of wanted) {
      const gameObject = items?.get(name)?.unityObject;
      const drawn = gameObject === undefined || gameObject === null ? undefined : this.drawn.get(gameObject);
      if (drawn === undefined || drawn.quad === null || drawn.placed.length < 5) continue;
      const { texture } = drawn.quad;
      let outline = this.outlines.get(name);
      if (outline === undefined) {
        outline = new Outline(texture);
        this.outlines.set(name, outline);
        this.outlineLayer.addChild(outline.quad);
      }
      const grown = mark === 'hover' ? 1 : 1 + 1.5 * flash;
      outline.draw(texture, drawn.placed as unknown as Placement, {
        colour: this.colours[mark],
        alpha: mark === 'hover' ? 0.8 : 1,
        line: LINE[mark] * grown * unit,
        glow: GLOW[mark] * grown * unit,
      });
      alive.add(name);
    }
    for (const [name, outline] of this.outlines) {
      if (alive.has(name)) continue;
      outline.destroy();
      this.outlines.delete(name);
    }
  };

  showGrid(shown: boolean): void {
    this.gridShown = shown;
    if (this.grid !== null) this.grid.visible = shown;
  }

  /** Closer (positive) or further, a notch of the wheel at a time. */
  zoom(notches: number): void {
    this.zoomNotches(notches);
  }

  /** Shows these board points, as close as they fit with a margin (a tile's step), in the middle of the map. */
  showAll(points: { x: number; y: number }[]): void {
    if (points.length === 0) return;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const margin = this.steps.major;
    const width = Math.max(...xs) - Math.min(...xs) + 2 * margin;
    const height = Math.max(...ys) - Math.min(...ys) + 2 * margin;
    const view = this.view();
    // The highest camera that still shows it all; pixelsPerUnit grows as the camera comes down
    let z = -1;
    while (z > -25 && (pixelsPerUnit(z, view) * width > view.width || pixelsPerUnit(z, view) * height > view.height)) z -= 0.25;
    const cc = Game.get().cc;
    cc.targetSet = false;
    cc.position = positionShowing({ x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 }, z);
  }

  override async start(): Promise<void> {
    await super.start();
    // Destroyed before it started: no app
    if (this.app === null) return;
    const grid = createQuad(gridTexture(this.colour, this.steps));
    // An even number of squares, so that a line falls on the offset (0 in Mansions)
    const squares = 2 * Math.ceil(TABLE_SIZE / (2 * this.steps.major));
    placeQuad(grid, this.steps.offset, this.steps.offset, 0, squares * this.steps.major, squares * this.steps.major);
    grid.geometry.uvs.set([0, 0, squares, 0, squares, squares, 0, squares]);
    grid.geometry.getBuffer('aUV').update();
    this.app.stage.addChildAt(grid, this.app.stage.getChildIndex(this.tileLayer) + 1);
    grid.visible = this.gridShown;
    this.grid = grid;
    this.app.stage.addChild(this.outlineLayer);
    // After the board's own frame, which places the pieces, and before Pixi draws
    this.app.ticker.add(this.outline);
  }

  override destroy(): void {
    this.sized.disconnect();
    this.app?.ticker.remove(this.outline);
    for (const outline of this.outlines.values()) outline.destroy();
    this.outlines.clear();
    if (this.grid !== null) {
      const texture = this.grid.texture;
      destroyQuad(this.grid);
      texture.destroy(true);
      this.grid = null;
    }
    super.destroy();
  }
}
