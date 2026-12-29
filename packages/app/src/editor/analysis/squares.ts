// Not ported from Valkyrie (29 December 2026): the squares of a Descent or DooM adventure's map, for the editor's
// analysis (simulateDescent.ts). Each tile's squares come from descent-squares.json (tools/build-descent-squares.mjs),
// placed as Quest.Tile places the picture: the tile's place is the centre of its grid's first square, and it turns about
// it. Inside a tile a figure steps to any of the eight squares around; from one tile to another, only through an exit
// of either (as published scenarios join them), a door or a joint two squares wide, and never through a closed door.
// Pure: no DOM.
import { QuestData } from '@universalis/engine';
import data from './descent-squares.json';

interface TileSquares {
  x: number;
  y: number;
  rows: string[];
  /** "i,j,way": a square of an exit, from the first of the rows, and the way it faces with the tile not turned. */
  exits: string[];
}
const TILES = data as Record<string, TileSquares>;

export interface Square {
  id: number;
  tile: string;
  x: number;
  y: number;
}

export interface Step {
  to: number;
  /** The doors that close it while they are on the board. */
  doors: string[];
}

export interface SquareMap {
  squares: Square[];
  near: Step[][];
  /** The squares of each tile; none for an end cap, which closes an exit. */
  byTile: Map<string, number[]>;
  /** The squares a door stands between. */
  byDoor: Map<string, number[]>;
  /** The tiles of an entrance, where the heroes start. */
  entrances: Set<string>;
  /** Tiles the app knows no squares of (a picture of the scenario's own): six by six squares are taken. */
  unknown: string[];
}

const WAYS: Record<string, [number, number]> = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] };
const UNKNOWN: TileSquares = { x: 0, y: 0, rows: Array<string>(6).fill('######'), exits: [] };

/** Turns a square's offset counterclockwise, a quarter at a time. */
function turned(x: number, y: number, degrees: number): [number, number] {
  let p: [number, number] = [x, y];
  for (let i = 0; i < (((Math.round(degrees / 90) % 4) + 4) % 4); i++) p = [-p[1], p[0]];
  return p;
}

const at = (x: number, y: number) => `${x},${y}`;

export function buildSquares(qd: QuestData): SquareMap {
  const squares: Square[] = [];
  const near: Step[][] = [];
  const byTile = new Map<string, number[]>();
  const byDoor = new Map<string, number[]>();
  const entrances = new Set<string>();
  const unknown: string[] = [];
  const places = new Map<string, number[]>();
  /** The exits of the placed tiles, as "square id,way on the board". */
  const exits = new Set<string>();
  const anyExit = new Set<string>();

  for (const tile of qd.components.values()) {
    if (!(tile instanceof QuestData.Tile)) continue;
    const ids: number[] = [];
    byTile.set(tile.sectionName, ids);
    const side = tile.tileSideName.startsWith('TileSide') ? tile.tileSideName : 'TileSide' + tile.tileSideName;
    if (/^TileSideCap/.test(side)) continue;
    let known = tile.customImage.length > 0 ? undefined : TILES[side];
    if (known === undefined) {
      unknown.push(tile.sectionName);
      known = UNKNOWN;
    }
    if (/Entrance/.test(side)) entrances.add(tile.sectionName);
    const local = new Map<string, number>();
    known.rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== '#') continue;
        const [dx, dy] = turned(known.x + i, -(known.y + j), tile.rotation);
        const square = { id: squares.length, tile: tile.sectionName, x: Math.round(tile.location.x) + dx, y: Math.round(tile.location.y) + dy };
        squares.push(square);
        near.push([]);
        ids.push(square.id);
        local.set(at(i, j), square.id);
        const key = at(square.x, square.y);
        places.set(key, [...(places.get(key) ?? []), square.id]);
      }
    });
    for (const exit of known.exits) {
      const [i, j, way] = exit.split(',') as [string, string, string];
      const id = local.get(at(Number(i), Number(j)));
      if (id === undefined) continue;
      const [dx, dy] = turned(...WAYS[way]!, tile.rotation);
      exits.add(`${id},${dx},${dy}`);
      anyExit.add(tile.sectionName);
    }
  }

  // Valkyrie draws a door two squares long, centred half a square left and up of its place
  const doorsAt = new Map<string, string[]>();
  for (const door of qd.components.values()) {
    if (!(door instanceof QuestData.Door)) continue;
    const x = Math.round(door.location.x);
    const y = Math.round(door.location.y);
    const upright = Math.round(door.rotation / 90) % 2 === 0;
    const pairs = upright
      ? [
          [at(x - 1, y), at(x, y)],
          [at(x - 1, y + 1), at(x, y + 1)],
        ]
      : [
          [at(x - 1, y), at(x - 1, y + 1)],
          [at(x, y), at(x, y + 1)],
        ];
    byDoor.set(
      door.sectionName,
      pairs.flat().flatMap((k) => places.get(k) ?? []),
    );
    for (const [a, b] of pairs) for (const key of [`${a}|${b}`, `${b}|${a}`]) doorsAt.set(key, [...(doorsAt.get(key) ?? []), door.sectionName]);
  }

  // How many squares of two tiles touch: a joint two squares wide is a way through even if nobody has used it before
  const contact = new Map<string, number>();
  const pair = (a: Square, b: Square) => (a.tile < b.tile ? `${a.tile}|${b.tile}` : `${b.tile}|${a.tile}`);
  const beside = (s: Square) =>
    Object.values(WAYS).flatMap(([dx, dy]) =>
      (places.get(at(s.x + dx, s.y + dy)) ?? [])
        .map((id) => squares[id]!)
        .filter((o) => o.tile !== s.tile)
        .map((o) => ({ o, dx, dy })),
    );
  for (const s of squares) for (const { o } of beside(s)) contact.set(pair(s, o), (contact.get(pair(s, o)) ?? 0) + 0.5);

  for (const s of squares) {
    const doors = (x: number, y: number) => doorsAt.get(`${at(s.x, s.y)}|${at(x, y)}`) ?? [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const id of places.get(at(s.x + dx, s.y + dy)) ?? []) {
          // One tile laid on another (rubble, water): the same square of both
          if (id !== s.id && (squares[id]!.tile === s.tile || (dx === 0 && dy === 0))) near[s.id]!.push({ to: id, doors: doors(s.x + dx, s.y + dy) });
        }
      }
    }
    for (const { o, dx, dy } of beside(s)) {
      const closed = doors(o.x, o.y);
      const exit = exits.has(`${s.id},${dx},${dy}`) || exits.has(`${o.id},${-dx},${-dy}`);
      const bare = !anyExit.has(s.tile) && !anyExit.has(o.tile);
      if (closed.length > 0 || exit || bare || contact.get(pair(s, o))! <= 2) near[s.id]!.push({ to: o.id, doors: closed });
    }
  }
  return { squares, near, byTile, byDoor, entrances, unknown };
}

/** The open square where a piece lies, or the nearest to it. */
export function squareAt(map: SquareMap, x: number, y: number, open: ReadonlySet<number>): number | null {
  let best: number | null = null;
  let bestDistance = Infinity;
  for (const id of open) {
    const s = map.squares[id]!;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestDistance) {
      bestDistance = d;
      best = id;
    }
  }
  return best;
}
