// The television's page (tv.html): it shows the game that another device plays, and decides nothing. It has no engine and
// no data of its own, so that a small receiver can run it: the board drawn by painter.ts, seen by its own camera, and
// the windows copied by page.ts. Not in Valkyrie.
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/400-italic.css';
import '@fontsource/eb-garamond/500.css';
import '../../theme/theme.css';
import '../../screens/QuestScreen.css';
import '../../board/board.css';
import '../../play/play.css';
import '../../themes/universalis/play.css';
import '../../themes/universalis/descentScreens.css';
import '../../themes/universalis/doomPlay.css';
import '../../themes/universalis/descentPlay.css';
import './tv.css';
import { freeCentreOf, positionShowingAt } from '../../board/focus.ts';
import { boardToScreenMatrix, type BoardPoint } from '../../board/lens.ts';
import { Joiner, PROTOCOL, split, type CameraState, type Envelope, type FromScreen, type PieceState, type ToScreen, type Tree } from '../messages.ts';
import { openLink } from './link.ts';
import { showPairing } from './pairingPage.ts';
import { layOut, pictureCame, setChild, type Pictures } from './page.ts';
import { Reader } from './reader.ts';
import { Sound } from './sound.ts';
import { pagePainter, webglPainter, type Drawn, type Painter } from './painter.ts';

const $ = (id: string) => document.getElementById(id)!;
const screen = $('screen');
const stage = $('stage');
const boxes = { play: $('play'), quest: $('quest'), windows: $('windows') };

function painterFor(): Painter {
  const canvas = document.createElement('canvas');
  // #...&plain tries the page's own 3D where there is WebGL
  const webgl = location.hash.endsWith('&plain') ? null : webglPainter(canvas);
  if (webgl === null) return pagePainter(stage);
  // A receiver short of memory may take WebGL away: a fresh page asks for everything again
  canvas.addEventListener('webglcontextlost', () => location.reload());
  stage.append(canvas);
  return webgl;
}
const painter = painterFor();

const joiner = new Joiner();
let session = '';
let epoch = '';
let next = 0;
const link = openLink(receive, hello, (now) => {
  showPairing(now);
  // The device went: its game is not left on the screen, and what still comes of it is not for the next
  if (now.state === 'connected' || session === '') return;
  session = '';
  document.body.dataset.playing = 'no';
  target = null;
  view = null;
  sound.silence();
  reader.stop();
});

function say(m: FromScreen): void {
  for (const text of split({ v: PROTOCOL, to: 'host', s: session, m } satisfies Envelope<FromScreen>)) link.send(text);
}

let answered = 0;
function hello(): void {
  answered = performance.now();
  say({ type: 'hello', role: 'tv', width: window.innerWidth, height: window.innerHeight, webgl: painter.webgl });
}

/** The pictures: their addresses for the page, and those asked for and not come yet. */
const urls = new Map<string, string>();
const asked = new Set<string>();
let asking: string[] = [];
const pictures: Pictures = {
  url: (id) => urls.get(id),
  need: (id) => {
    if (asked.has(id) || urls.has(id)) return;
    asked.add(id);
    if (asking.push(id) > 1) return;
    setTimeout(() => {
      say({ type: 'need', ids: asking });
      asking = [];
    });
  },
};

const sound = new Sound(pictures);
const reader = new Reader((id, state) => say({ type: 'reading', id, state }));
/** The sounds that may come, asked for one at a time while nothing else is awaited. */
let later: string[] = [];

function askLater(): void {
  while (asked.size === 0 && later.length > 0) pictures.need(later.shift()!);
}

/** A piece as it is now on this screen, on its way to what was told. */
interface Shown {
  state: PieceState;
  alpha: number;
  /** When it came, to make it noticed; not for those already there when the game was joined. */
  born: number;
}
const pieces = new Map<number, Shown>();
let order: Shown[] = [];
let joined = 0;

let target: CameraState | null = null;
let view: { x: number; y: number; z: number } | null = null;
let centre: BoardPoint | null = null;
let layoutDue = true;

function receive(text: string): void {
  const envelope = joiner.add(text) as Envelope<ToScreen> | undefined;
  if (envelope === undefined || envelope.to !== 'tv') return;
  if (envelope.v !== PROTOCOL) {
    // The device has another version of the app than the one published here
    $('waiting-text').textContent = 'Valkyrie Universalis ↻';
    return;
  }
  const { m, n } = envelope;
  if (m.type === 'welcome') {
    session = envelope.s;
    next = 1;
    forget(m.epoch);
    return;
  }
  if (envelope.s !== session) return;
  if (n !== undefined) {
    if (n < next) return;
    if (n > next) {
      // Something was missed: from the beginning
      if (performance.now() - answered > 2000) hello();
      return;
    }
    next++;
  }
  take(m);
}

function forget(newEpoch: string): void {
  pieces.clear();
  order = [];
  target = null;
  joined = performance.now();
  for (const box of Object.values(boxes)) box.replaceChildren();
  // The device answers only what this session asks
  asked.clear();
  asking = [];
  later = [];
  sound.silence();
  reader.stop();
  if (epoch === newEpoch) return;
  epoch = newEpoch;
  for (const [id, url] of urls) {
    URL.revokeObjectURL(url);
    painter.forget(id);
  }
  urls.clear();
  painted.clear();
}

function take(m: ToScreen): void {
  switch (m.type) {
    case 'welcome':
      return;
    case 'page': {
      const root = document.documentElement;
      for (const name of Object.keys(root.dataset)) delete root.dataset[name];
      for (const [name, value] of Object.entries(m.attributes)) {
        if (name === 'lang') root.lang = value;
        else root.dataset[name] = value;
      }
      $('waiting-text').textContent = m.waiting;
      $('press').textContent = m.press;
      document.body.dataset.playing = m.playing ? 'yes' : 'no';
      if (!m.playing) view = null;
      for (const [family, url] of m.fonts) loadFont(family, url);
      break;
    }
    case 'pieces':
      for (const state of m.set) {
        pictures.need(state.picture);
        const shown = pieces.get(state.id);
        if (shown !== undefined) shown.state = state;
        else pieces.set(state.id, { state, alpha: performance.now() - joined < 1500 ? state.colour[3] : 0, born: performance.now() });
      }
      for (const id of m.gone) pieces.delete(id);
      order = [...pieces.values()].sort((a, b) => Number(a.state.token) - Number(b.state.token) || a.state.id - b.state.id);
      paint();
      return;
    case 'camera':
      target = m.camera;
      return;
    case 'layer': {
      const box = boxes[m.layer];
      for (const [i, tree] of m.set) setChild(box, i, tree satisfies Tree, pictures);
      while (box.childNodes.length > m.length) box.lastChild!.remove();
      break;
    }
    case 'effect':
      sound.effect(m.id, m.volume);
      return;
    case 'stop-effects':
      sound.stopEffects();
      return;
    case 'music':
      sound.setMusic(m.id, m.at);
      return;
    case 'music-volume':
      sound.musicVolume = m.volume;
      return;
    case 'voice':
      sound.voice(m.rate, m.samples);
      return;
    case 'stop-voice':
      sound.stopVoice();
      return;
    case 'read':
      reader.read(m.id, m.code, m.parts);
      return;
    case 'stop-read':
      reader.stop();
      return;
    case 'later':
      later = m.ids.filter((id) => !urls.has(id));
      askLater();
      return;
    case 'asset':
      if (m.data !== null) void picture(m.id, m.data);
      else {
        // Not asked for again, but the next ones are
        asked.delete(m.id);
        askLater();
      }
      return;
  }
  layoutDue = true;
}

async function picture(id: string, data: string): Promise<void> {
  const blob = await (await fetch(data)).blob();
  urls.set(id, URL.createObjectURL(blob));
  asked.delete(id);
  askLater();
  if (!blob.type.startsWith('image/')) {
    sound.came(id);
    return;
  }
  pictureCame(id, pictures);
  layoutDue = true;
  paint();
}

/** The pictures the painter has, or is being given. */
const painted = new Set<string>();

/** Gives the painter the pictures of the board that have come. */
function paint(): void {
  for (const { state } of order) {
    const url = urls.get(state.picture);
    if (url === undefined || painted.has(state.picture)) continue;
    painted.add(state.picture);
    void fetch(url)
      .then((r) => r.blob())
      .then((blob) => painter.picture(state.picture, blob))
      .catch((e: unknown) => console.warn(`Picture not drawn: ${String(e)}`));
  }
}

const fonts = new Set<string>();

/** Valkyrie's fonts, whose characters are the games' symbols: from its repository, as the app takes them. */
function loadFont(family: string, url: string): void {
  if (fonts.has(family) || !url.startsWith('https://')) return;
  fonts.add(family);
  new FontFace(family, `url("${encodeURI(decodeURI(url))}")`).load().then(
    (face) => {
      document.fonts.add(face);
      layoutDue = true;
    },
    () => fonts.delete(family),
  );
}

/** Follows quickly, without a jump: the part of the way left after this many seconds. */
const left = (seconds: number, speed: number) => Math.exp(-seconds * speed);

const POP_MS = 700;
const matrix = new Float32Array(16);
let last = performance.now();
let frames = 0;

function frame(now: number): void {
  requestAnimationFrame(frame);
  const seconds = Math.min(0.1, (now - last) / 1000);
  last = now;
  frames++;
  if (layoutDue) {
    layoutDue = false;
    layOut();
    const bar = document.querySelector('.phase-bar');
    screen.style.setProperty('--phase-bar-height', `${Math.ceil(bar?.getBoundingClientRect().height ?? 0)}px`);
    centre = freeCentreOf(screen, stage, true);
  }
  if (target === null) return;
  const size = { width: window.innerWidth, height: window.innerHeight, tilt: target.tilt };
  const goal = positionShowingAt(target, centre ?? { x: size.width / 2, y: size.height / 2 }, target.z, size);
  const k = view === null ? 0 : left(seconds, 9);
  view = view === null ? goal : { x: goal.x + (view.x - goal.x) * k, y: goal.y + (view.y - goal.y) * k, z: goal.z + (view.z - goal.z) * k };
  const fade = left(seconds, 8);
  const drawn = order.map((p): Drawn => {
    const { id, token, picture, x, y, turn, width, height, colour, pulse } = p.state;
    p.alpha = colour[3] + (p.alpha - colour[3]) * fade;
    const age = now - p.born;
    const pop = token && p.born - joined > 1500 && age < POP_MS ? 1 + 0.8 * (1 - age / POP_MS) ** 2 : 1;
    const scale = pop * (pulse ? 1 + 0.2 * Math.sin(now / 250) : 1);
    return { id, picture, x, y, turn, width: width * scale, height: height * scale, colour: [colour[0], colour[1], colour[2], p.alpha] };
  });
  painter.draw(drawn, boardToScreenMatrix(view, size, matrix), size.width, size.height);
}
requestAnimationFrame(frame);

window.addEventListener('resize', () => (layoutDue = true));

const tellSound = () => {
  document.body.dataset.sound = sound.on ? 'on' : 'off';
};
setInterval(() => {
  tellSound();
  if (session === '') {
    hello();
    return;
  }
  say({ type: 'stats', fps: Math.round(frames / 3), missing: asked.size, sound: sound.on, voices: reader.languages() });
  frames = 0;
}, 3000);

// As a window: it stays awake, and a press fills the screen
const wake = () => void (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<unknown> } }).wakeLock?.request('screen').catch(() => {});
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wake());
wake();
document.addEventListener('click', () => {
  sound.resume();
  if (document.fullscreenElement === null) void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  else void document.exitFullscreen();
});
