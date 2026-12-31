// What the device that plays and the screens it sends the game to say to each other. The game is decided only on that
// device; a screen draws what it is told. A message says who it is for, so that other screens (a projector over the
// table, a player's phone) can come later without changing it, and any link that carries text can carry it
// (tv/links.ts). Not in Valkyrie.

/** Raised when an older screen could not read what is sent. */
export const PROTOCOL = 1;

/** What a screen shows. Only the television so far. */
export type Role = 'tv';

/** A piece of the page: its text, or its element's name, attributes and contents. */
export type Tree = string | [tag: string, attributes: Record<string, string>, children: Tree[]];

/** A piece of the board, in board units; its picture is an asset. */
export interface PieceState {
  id: number;
  token: boolean;
  x: number;
  y: number;
  /** Degrees, counter-clockwise. */
  turn: number;
  width: number;
  height: number;
  colour: [r: number, g: number, b: number, a: number];
  pulse: boolean;
  picture: string;
}

/** The point the board shows in the middle of what its windows leave free, from this height, leaning this much. */
export interface CameraState {
  x: number;
  y: number;
  z: number;
  tilt: number;
}

/** The three parts of the page that are copied: under the windows, the scenario's own elements, and the windows. */
export const LAYERS = ['play', 'quest', 'windows'] as const;
export type Layer = (typeof LAYERS)[number];

export type ToScreen =
  /** The first message: what came before is forgotten. Assets stay when the epoch is the same. */
  | { type: 'welcome'; epoch: string }
  /** The page's own look: the attributes of its root, the game's fonts, and what to say while no game is on. */
  | { type: 'page'; attributes: Record<string, string>; waiting: string; press: string; playing: boolean; fonts: [family: string, url: string][] }
  | { type: 'pieces'; set: PieceState[]; gone: number[] }
  | { type: 'camera'; camera: CameraState }
  /** The layer's elements that changed, by their place, and how many it has now. */
  | { type: 'layer'; layer: Layer; length: number; set: [number, Tree][] }
  /** An effect to play now, at this volume; music, from this second on, or none; how loud it is; and silence. */
  | { type: 'effect'; id: string; volume: number }
  | { type: 'stop-effects' }
  | { type: 'music'; id: string | null; at: number }
  | { type: 'music-volume'; volume: number }
  /** Samples of a voice, 16-bit and mono, in base64, to play after those before; and its end before time. */
  | { type: 'voice'; rate: number; samples: string }
  | { type: 'stop-voice' }
  /** A text for the television's own voice, in sentences; and its end before time. */
  | { type: 'read'; id: number; code: string; parts: string[] }
  | { type: 'stop-read' }
  /** Sounds that may come later, to ask for when there is nothing else to ask for. */
  | { type: 'later'; ids: string[] }
  /** A picture or a sound asked for, as a data: address, or null when there is none. */
  | { type: 'asset'; id: string; data: string | null };

export type FromScreen =
  /** Asks for everything: at the start, and when a message was missed. */
  | { type: 'hello'; role: Role; width: number; height: number; webgl: boolean }
  | { type: 'need'; ids: string[] }
  | { type: 'stats'; fps: number; missing: number; sound: boolean; /** The languages it has voices for. */ voices?: string[] }
  /** How the text with this id goes. */
  | { type: 'reading'; id: number; state: 'started' | 'ended' | 'failed' };

export interface Envelope<M> {
  v: number;
  to: Role | 'host';
  /** The session a screen's hello opened; a message of another is not for this screen as it is now. */
  s: string;
  /** Its place among the session's messages, without a gap; assets, which may wait, have none. */
  n?: number;
  m: M;
}

/** The longest text sent at once: Cast takes 64 KB, and a part's quotes grow when it is written inside another text. */
const PART_LENGTH = 24_000;

interface Part {
  part: string;
  i: number;
  of: number;
  d: string;
}

let parts = 0;

/** A message as the texts to send, one or several, in plain ASCII so that a letter is a byte. */
export function split(message: unknown): string[] {
  const text = JSON.stringify(message).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  if (text.length <= PART_LENGTH) return [text];
  const part = `${Date.now().toString(36)}${parts++}`;
  const of = Math.ceil(text.length / PART_LENGTH);
  return Array.from({ length: of }, (_, i) => JSON.stringify({ part, i, of, d: text.substring(i * PART_LENGTH, (i + 1) * PART_LENGTH) } satisfies Part));
}

/** Puts together what split parted; other messages may come in between. */
export class Joiner {
  private readonly waiting = new Map<string, { have: number; texts: string[] }>();

  /** The message this text completes, or undefined while parts are missing or when it is not one. */
  add(text: string): unknown {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      return undefined;
    }
    if (typeof value !== 'object' || value === null) return undefined;
    if (!('part' in value)) return value;
    const { part, i, of, d } = value as Part;
    let entry = this.waiting.get(part);
    if (entry === undefined) {
      // One left halfway by a cut link does not stay for ever
      if (this.waiting.size > 20) this.waiting.delete(this.waiting.keys().next().value!);
      entry = { have: 0, texts: new Array<string>(of) };
      this.waiting.set(part, entry);
    }
    if (entry.texts[i] !== undefined) return undefined;
    entry.texts[i] = d;
    if (++entry.have < of) return undefined;
    this.waiting.delete(part);
    return JSON.parse(entry.texts.join('')) as unknown;
  }
}
