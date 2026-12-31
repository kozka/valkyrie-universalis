// Sends the game to the screens connected: what each has not been told yet, a few times a second. Only the device that
// plays runs this; the screens never change the game. Not in Valkyrie.
import type { GameObject } from '@universalis/engine';
import { Game } from '@universalis/engine';
import { getBoardPieceScale, getBoardTilt, shownBoard } from '../board/Board.ts';
import { listenToSounds, setSoundAway, type SoundListener } from '../audio/speakers.ts';
import { board } from '../board/registry.ts';
import { gameFontAddresses } from '../host/gameFonts.ts';
import { languageCode } from '../ui/languages.ts';
import { switchOn } from '../ui/preferences.ts';
import { spokenParts } from '../ui/spokenText.ts';
import { useUI } from '../ui/store.ts';
import { uni } from '../ui/text.ts';
import { assetData, kindOf, pieceAsset, type Kind } from './assets.ts';
import type { Link, LinkEvents } from './links.ts';
import { layersOf } from './mirror.ts';
import { Joiner, LAYERS, PROTOCOL, split, type Envelope, type FromScreen, type Layer, type PieceState, type ToScreen, type Tree } from './messages.ts';
import { musicState, soundsToCome, soundTeller } from './sounds.ts';

/** How often the board is looked at; the screen smooths what comes between. */
const EVERY_MS = 66;
/** How often, at most, the page is. */
const PAGE_EVERY_MS = 120;

/** This run of the app: the assets' names mean something only in it. */
const EPOCH = crypto.randomUUID();

const numbers = new WeakMap<GameObject, number>();
let lastNumber = 0;

/** A number for each object of the board, growing as they come: also the order they are drawn in. */
function numberOf(piece: GameObject): number {
  let number = numbers.get(piece);
  if (number === undefined) {
    number = ++lastNumber;
    numbers.set(piece, number);
  }
  return number;
}

const round = (v: number) => Math.round(v * 1000) / 1000;

function pieces(): PieceState[] {
  const states: PieceState[] = [];
  for (const [token, objects] of [
    [false, board.tiles],
    [true, board.tokens],
  ] as const) {
    for (const piece of objects) {
      const { image } = piece;
      if (image === null || image.sizeDelta.x <= 0 || image.sizeDelta.y <= 0) continue;
      const id = numberOf(piece);
      const { position, rotation } = piece.transform;
      const scale = token ? getBoardPieceScale() : 1;
      const { r, g, b, a } = image.color;
      states.push({
        id,
        token,
        x: round(position.x),
        y: round(position.y),
        turn: round(rotation),
        width: round(image.sizeDelta.x * scale),
        height: round(image.sizeDelta.y * scale),
        colour: [round(r), round(g), round(b), round(a)],
        pulse: piece.pulser,
        picture: pieceAsset(piece, id),
      });
    }
  }
  return states;
}

/** A screen connected, and what it has been told. */
class Session {
  private readonly joiner = new Joiner();
  private id = '';
  private count = 0;
  private height = 720;
  private readonly told = new Map<string, string>();
  private readonly toldPieces = new Map<number, string>();
  private readonly toldLayers = new Map<Layer, string[]>();
  /** What waits its turn: what changed first, the pictures when nothing else does. */
  private readonly soon: ToScreen[] = [];
  private readonly later: Record<Kind, string[]> = { picture: [], effect: [], music: [] };
  private musicTurn = -1;
  private sending = false;
  private closed = false;
  ready = false;
  stats = '';
  /** Whether its browser lets it sound. */
  sounds = false;
  /** The languages it can read aloud. */
  voices: string[] = [];

  readonly link: Link;

  constructor(link: Link) {
    this.link = link;
  }

  receive(text: string): void {
    const envelope = this.joiner.add(text) as Envelope<FromScreen> | undefined;
    if (envelope?.to !== 'host') return;
    const { m } = envelope;
    switch (m.type) {
      case 'hello':
        this.height = m.height;
        this.start();
        this.stats = `${m.width}×${m.height}${m.webgl ? ' · WebGL' : ''}`;
        break;
      case 'need':
        if (envelope.s === this.id) for (const id of m.ids) void this.asset(id);
        return;
      case 'stats':
        this.stats = this.stats.replace(/ · \d+ fps.*/, '') + ` · ${m.fps} fps${m.missing > 0 ? ` · ${m.missing} …` : ''}`;
        this.sounds = m.sound;
        this.voices = m.voices ?? [];
        placeSound();
        break;
      case 'reading':
        readingThere(this, m.id, m.state);
        return;
    }
    changed();
  }

  /** Everything again: the screen has just come, or missed something. */
  private start(): void {
    this.id = `${EPOCH}/${++sessionsOpened}`;
    this.count = 0;
    this.soon.length = 0;
    for (const parts of Object.values(this.later)) parts.length = 0;
    this.musicTurn = -1;
    this.told.clear();
    this.toldPieces.clear();
    this.toldLayers.clear();
    this.ready = true;
    this.say({ type: 'welcome', epoch: EPOCH });
    pageChanged = true;
    lastPage = 0;
  }

  /** Cut for a while: it is told nothing until it says hello again. */
  lost(): void {
    this.ready = false;
    this.stats = '';
    this.soon.length = 0;
    leftReading(this);
    placeSound();
    changed();
  }

  private async asset(id: string): Promise<void> {
    const session = this.id;
    const data = await assetData(id, this.height);
    if (session !== this.id) return;
    this.later[kindOf(id)].push(...split({ v: PROTOCOL, to: 'tv', s: session, m: { type: 'asset', id, data } } satisfies Envelope<ToScreen>));
    void this.flush();
  }

  /** Tells it, unless it knows. */
  tell(key: string, message: ToScreen): void {
    const text = JSON.stringify(message);
    if (this.told.get(key) === text) return;
    this.told.set(key, text);
    // The camera's older place no longer matters
    const waiting = message.type === 'camera' ? this.soon.findIndex((m) => m.type === 'camera') : -1;
    if (waiting >= 0) this.soon[waiting] = message;
    else this.say(message);
  }

  tellPieces(now: PieceState[]): void {
    const set: PieceState[] = [];
    const alive = new Set<number>();
    for (const piece of now) {
      alive.add(piece.id);
      const text = JSON.stringify(piece);
      if (this.toldPieces.get(piece.id) === text) continue;
      this.toldPieces.set(piece.id, text);
      set.push(piece);
    }
    const gone = [...this.toldPieces.keys()].filter((id) => !alive.has(id));
    for (const id of gone) this.toldPieces.delete(id);
    if (set.length > 0 || gone.length > 0) this.say({ type: 'pieces', set, gone });
  }

  tellLayer(layer: Layer, trees: Tree[]): void {
    const before = this.toldLayers.get(layer) ?? [];
    const now = trees.map((t) => JSON.stringify(t));
    const set = trees.flatMap((tree, i): [number, Tree][] => (now[i] === before[i] ? [] : [[i, tree]]));
    if (set.length === 0 && now.length === before.length) return;
    this.toldLayers.set(layer, now);
    this.say({ type: 'layer', layer, length: now.length, set });
  }

  /** The music when another piece starts, with its place, and its volume as it changes. */
  tellMusic(playing: boolean): void {
    const { turn, message, volume } = playing ? musicState() : SILENCE;
    if (turn !== this.musicTurn) {
      this.musicTurn = turn;
      this.say(message);
    }
    this.tell('music-volume', { type: 'music-volume', volume });
  }

  say(message: ToScreen): void {
    this.soon.push(message);
    void this.flush();
  }

  private async flush(): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    try {
      while (!this.closed) {
        const message = this.soon.shift();
        if (message !== undefined) {
          for (const text of split({ v: PROTOCOL, to: 'tv', s: this.id, n: this.count++, m: message } satisfies Envelope<ToScreen>)) await this.link.send(text);
          continue;
        }
        const part = this.later.picture.shift() ?? this.later.effect.shift() ?? this.later.music.shift();
        if (part === undefined) break;
        await this.link.send(part);
      }
    } catch (e) {
      // The screen asks for everything again when it notices the gap, or its link closes
      console.warn(`Not sent to the television: ${String(e)}`);
    } finally {
      this.sending = false;
    }
  }

  close(): void {
    this.closed = true;
    this.link.close();
  }
}

const SILENCE: ReturnType<typeof musicState> = { turn: 0, message: { type: 'music', id: null, at: 0 }, volume: 0 };

let sessionsOpened = 0;
let sessions: Session[] = [];
let timer: ReturnType<typeof setInterval> | undefined;
let pageChanged = true;
let lastPage = 0;
const markPage = () => {
  pageChanged = true;
};
const watcher = typeof MutationObserver === 'undefined' ? null : new MutationObserver(markPage);

function tick(): void {
  const ready = sessions.filter((s) => s.ready);
  if (ready.length === 0) return;
  const { screen, heroSelectionScreen, classSelection } = useUI.getState();
  const game = Game.game;
  const playing = screen.name === 'quest' && game?.currentQuest != null && !heroSelectionScreen && classSelection === null;
  const now = playing ? pieces() : [];
  const focus = playing ? shownBoard()?.focus() : undefined;
  for (const s of ready) {
    s.tellPieces(now);
    if (switchOn('tvSound')) s.tellMusic(playing);
    else s.tellMusic(false);
    if (focus !== undefined) s.tell('camera', { type: 'camera', camera: { x: round(focus.x), y: round(focus.y), z: round(focus.z), tilt: getBoardTilt() } });
  }
  if (!pageChanged || performance.now() - lastPage < PAGE_EVERY_MS) return;
  pageChanged = false;
  lastPage = performance.now();
  const attributes = { ...document.documentElement.dataset, lang: document.documentElement.lang } as Record<string, string>;
  const fonts = gameFontAddresses(attributes.game ?? '');
  const layers = layersOf(playing);
  const later = playing && switchOn('tvSound') ? soundsToCome() : [];
  for (const s of ready) {
    s.tell('page', { type: 'page', attributes, waiting: uni('TV_WAITING'), press: uni('TV_PRESS_SOUND'), playing, fonts });
    for (const layer of LAYERS) s.tellLayer(layer, layers[layer]);
    if (later.length > 0) s.tell('later', { type: 'later', ids: later });
  }
}

/** The game sounds on the screens that can, unless the player wants it here; and here when none does. */
export function placeSound(): void {
  setSoundAway(switchOn('tvSound') && sessions.some((s) => s.ready && s.sounds));
}

/** A television that has not begun to read by then will not. */
const READ_WAIT_MS = 5000;

/** The text a television reads. */
let reading: { id: number; there: Session; end: (read: boolean) => void; late: ReturnType<typeof setTimeout> } | null = null;
let readings = 0;

const canRead = (s: Session, code: string) => s.ready && s.sounds && s.voices.includes(code);

function endReading(read: boolean): void {
  const ended = reading;
  reading = null;
  clearTimeout(ended?.late);
  ended?.end(read);
}

function readingThere(there: Session, id: number, state: 'started' | 'ended' | 'failed'): void {
  if (reading?.id !== id || reading.there !== there) return;
  if (state === 'started') clearTimeout(reading.late);
  else endReading(state === 'ended');
}

/** It went while it read. */
function leftReading(there: Session): void {
  if (reading?.there === there) endReading(false);
}

function stopRead(): void {
  if (reading === null) return;
  clearTimeout(reading.late);
  reading.there.say({ type: 'stop-read' });
  reading = null;
}

/** A sound goes to the screens as it plays; a text, to one that can read it. */
const teller: SoundListener = {
  ...soundTeller((message) => {
    if (!switchOn('tvSound')) return;
    for (const s of sessions) if (s.ready) s.say(message);
  }),
  read: (said, code) => {
    const there = switchOn('tvSound') ? sessions.find((s) => canRead(s, code)) : undefined;
    if (there === undefined) return null;
    stopRead();
    return new Promise((end) => {
      const id = ++readings;
      const late = setTimeout(() => {
        there.say({ type: 'stop-read' });
        endReading(false);
      }, READ_WAIT_MS);
      reading = { id, there, end, late };
      there.say({ type: 'read', id, code, parts: spokenParts(said) });
    });
  },
  stopRead,
  silentIn: (code) => switchOn('tvSound') && sessions.some((s) => s.ready && s.sounds) && !sessions.some((s) => canRead(s, code)),
};

/** Connects a screen by one of the links (links.ts), from a press: whether it opened. */
export async function connect(open: (events: LinkEvents) => Link | null | Promise<Link | null>): Promise<boolean> {
  let session: Session | null = null;
  const early: string[] = [];
  const link = await open({
    message: (text) => (session === null ? early.push(text) : session.receive(text)),
    lost: () => session?.lost(),
    closed: () => session !== null && remove(session),
  });
  if (link === null) return false;
  session = new Session(link);
  sessions = [...sessions, session];
  if (timer === undefined) {
    timer = setInterval(tick, EVERY_MS);
    listenToSounds(teller);
    watcher?.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
    document.addEventListener('scroll', markPage, { capture: true, passive: true });
  }
  for (const text of early) session.receive(text);
  changed();
  return true;
}

function remove(session: Session): void {
  if (!sessions.includes(session)) return;
  session.close();
  leftReading(session);
  sessions = sessions.filter((s) => s !== session);
  placeSound();
  if (sessions.length === 0) {
    clearInterval(timer);
    timer = undefined;
    listenToSounds(null);
    watcher?.disconnect();
    document.removeEventListener('scroll', markPage, { capture: true });
  }
  changed();
}

export interface Screen {
  name: string;
  /** Whether its page has answered. */
  ready: boolean;
  /** Its size, how it draws and how fast, for a report. */
  stats: string;
  /** Whether the game sounds there, and a text would be read by this device all the same. */
  mute: boolean;
  disconnect(): void;
}

let list: readonly Screen[] = [];
const listeners = new Set<() => void>();

function changed(): void {
  list = sessions.map((s) => ({ name: s.link.name, ready: s.ready, stats: s.stats, mute: s.ready && s.sounds && !canRead(s, languageCode(Game.get().currentLang)), disconnect: () => remove(s) }));
  for (const listener of listeners) listener();
}

/** The screens connected now. */
export function screens(): readonly Screen[] {
  return list;
}

export function onScreens(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
