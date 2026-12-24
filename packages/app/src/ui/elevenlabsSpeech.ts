// Not in Valkyrie: reading aloud with ElevenLabs' voices (ui/speech.ts), a fourth online voice kozka asked for (15
// December 2026), so players have one more to choose from. The player brings their own key (elevenlabs.io, Developers →
// API keys); the text goes to ElevenLabs, which streams back raw PCM (16-bit, 24 kHz, mono), played as it comes. The key
// stays in this browser (not in config.ini, which goes into backups); the model and the voice go in config.ini.
import { Game } from '@universalis/engine';
import { PcmPlayer, setVoiceTiming, storeKey, storedKey } from './pcmPlayer.ts';
import { update } from './store.ts';

const KEY = 'universalis.elevenlabsKey';
const SECTION = 'Universalis';
const API = 'https://api.elevenlabs.io';
const SAMPLE_RATE = 24000;
/** The most each request takes: eleven_v3 takes up to 5,000 characters, the others more. */
const MAX_PART = 4500;

/** The models that read Spanish and the other languages, the default first: Flash is the fastest and the cheapest. */
export const ELEVENLABS_MODELS = ['eleven_flash_v2_5', 'eleven_multilingual_v2', 'eleven_v3', 'eleven_turbo_v2_5'] as const;
/** The models that take the language to read in; the others work it out from the text and refuse being told. */
const TAKES_LANGUAGE = new Set<string>(['eleven_flash_v2_5', 'eleven_turbo_v2_5']);

export type ElevenLabsVoice = { id: string; name: string; gender: string; accent: string; mine: boolean };

const memory = new Map<string, string>();

export function elevenlabsKey(): string {
  return storedKey(KEY, memory);
}

export function setElevenlabsKey(key: string): void {
  storeKey(KEY, key, memory);
  voiceCache.clear();
  update();
}

function setting(key: string): string {
  return Game.game?.config.data.get(SECTION, key) ?? '';
}

function save(key: string, value: string): void {
  const game = Game.get();
  game.config.data.add(SECTION, key, value);
  game.config.save();
  update();
}

export function elevenlabsModel(): string {
  return setting('elevenlabsModel') || ELEVENLABS_MODELS[0];
}
export function setElevenlabsModel(value: string): void {
  save('elevenlabsModel', value);
}
/** The voice chosen by id (from the list, or typed in Options), or '' for the first of the list. */
export function elevenlabsVoice(): string {
  return setting('elevenlabsVoice');
}
export function setElevenlabsVoice(value: string): void {
  save('elevenlabsVoice', value.trim());
}

export function elevenlabsReady(): boolean {
  return elevenlabsKey() !== '' && typeof window !== 'undefined' && 'AudioContext' in window;
}

/** Why ElevenLabs said no, from its answer: {"detail": {"status", "message"}} or {"detail": "…"}. */
async function failure(response: Response): Promise<string> {
  try {
    const text = await response.text();
    try {
      const body = JSON.parse(text) as { detail?: string | { message?: string; status?: string } | { msg?: string }[]; message?: string };
      const detail = body.detail;
      if (typeof detail === 'string') return detail;
      if (Array.isArray(detail)) return detail.map((d) => d.msg ?? '').filter((m) => m !== '').join('; ') || `HTTP ${response.status}`;
      return detail?.message ?? detail?.status ?? body.message ?? `HTTP ${response.status}`;
    } catch {
      return text.trim().slice(0, 200) || `HTTP ${response.status}`;
    }
  } catch {
    return `HTTP ${response.status}`;
  }
}

const voiceCache = new Map<string, Promise<ElevenLabsVoice[]>>();

/**
 * The voices this key can use (ElevenLabs' own and those added to the account), those that speak the language (the two
 * letters) first. ElevenLabs' voices read every language its multilingual models know, so none is left out.
 */
export function elevenlabsVoices(code: string): Promise<ElevenLabsVoice[]> {
  let voices = voiceCache.get(code);
  if (voices === undefined) {
    voices = loadVoices(code);
    voiceCache.set(code, voices);
    voices.catch(() => voiceCache.delete(code));
  }
  return voices;
}

type RawVoice = {
  voice_id?: string;
  name?: string;
  category?: string;
  labels?: Record<string, string | undefined>;
  verified_languages?: { language?: string; locale?: string; accent?: string }[];
};

async function loadVoices(code: string): Promise<ElevenLabsVoice[]> {
  const found: (ElevenLabsVoice & { speaks: boolean })[] = [];
  let token = '';
  for (let page = 0; page < 10; page++) {
    const query = new URLSearchParams({ page_size: '100' });
    if (token !== '') query.set('next_page_token', token);
    const response = await fetch(`${API}/v2/voices?${query}`, { headers: { 'xi-api-key': elevenlabsKey() } });
    if (!response.ok) throw new Error(await failure(response));
    const body = (await response.json()) as { voices?: RawVoice[]; has_more?: boolean; next_page_token?: string | null };
    for (const v of body.voices ?? []) {
      if (!v.voice_id) continue;
      const labels = v.labels ?? {};
      const verified = (v.verified_languages ?? []).filter((l) => (l.language ?? l.locale ?? '').toLowerCase().startsWith(code));
      const language = (labels.language ?? '').toLowerCase();
      found.push({
        id: v.voice_id,
        name: v.name ?? v.voice_id,
        gender: labels.gender ?? '',
        accent: verified[0]?.accent ?? labels.accent ?? '',
        mine: v.category !== undefined && v.category !== 'premade',
        speaks: verified.length > 0 || language === code || language.startsWith(`${code}-`),
      });
    }
    if (!body.has_more || !body.next_page_token) break;
    token = body.next_page_token;
  }
  // The language's own voices first, then the player's own, then the rest by name
  return found
    .sort((a, b) => Number(b.speaks) - Number(a.speaks) || Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name))
    .map(({ speaks: _, ...voice }) => voice);
}

/** The text in pieces ElevenLabs takes, cut after a sentence where it can. */
function pieces(text: string): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > MAX_PART) {
    const slice = rest.slice(0, MAX_PART);
    const cut = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '), slice.lastIndexOf('\n'));
    const space = slice.lastIndexOf(' ');
    const at = cut > MAX_PART / 2 ? cut + 1 : space > 0 ? space : MAX_PART;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at);
  }
  if (rest.trim() !== '') out.push(rest.trim());
  return out;
}

/**
 * Reads a text aloud in a language (the two letters), stopping whatever was being read. Resolves when the audio has
 * finished, rejects if ElevenLabs fails, and never settles once stopped.
 */
export async function elevenlabsSpeak(text: string, code: string): Promise<void> {
  const player = new PcmPlayer(SAMPLE_RATE);
  const model = elevenlabsModel();
  const started = performance.now();
  try {
    let voiceId = elevenlabsVoice();
    if (voiceId === '') voiceId = (await elevenlabsVoices(code))[0]?.id ?? '';
    if (voiceId === '') throw new Error('no voice');
    for (const piece of pieces(text)) {
      if (player.stopped) return new Promise<void>(() => {});
      const response = await fetch(`${API}/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=pcm_${SAMPLE_RATE}`, {
        method: 'POST',
        signal: player.stop.signal,
        headers: { 'Content-Type': 'application/json', 'xi-api-key': elevenlabsKey() },
        body: JSON.stringify({ text: piece, model_id: model, ...(TAKES_LANGUAGE.has(model) ? { language_code: code } : {}) }),
      });
      if (!response.ok || response.body === null) throw new Error(await failure(response));
      const reader = response.body.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        player.push(value);
      }
    }
    if (!player.any) throw new Error('no audio');
    setVoiceTiming({ engine: 'elevenlabs', model, first: (player.first - started) / 1000, total: (performance.now() - started) / 1000 });
  } catch (e) {
    if (player.stopped) return new Promise<void>(() => {});
    player.halt();
    const message = e instanceof Error ? e.message : String(e);
    setVoiceTiming({ engine: 'elevenlabs', model, error: message });
    throw new Error(message);
  }
  return player.ended();
}
