// The game's sound on the television, as the device that plays tells it (tv/sounds.ts): the effects at once, the music from
// where it is there, and a voice as it comes. Not in Valkyrie.

/** An effect whose file comes later than this is no longer of what happens. */
const LATE_MS = 1500;

/** The sounds that have come, by their addresses. */
export interface Sounds {
  url(id: string): string | undefined;
  /** Asks for one that is wanted now. */
  need(id: string): void;
}

export class Sound {
  private readonly sounds: Sounds;
  private readonly context = new AudioContext();
  private readonly music = this.context.createGain();
  private readonly playing = new Set<AudioBufferSourceNode>();
  private readonly voices = new Set<AudioBufferSourceNode>();
  private voiceAt = 0;
  private waiting: { id: string; volume: number; since: number }[] = [];
  /** The music that should play, and since when. */
  private wanted: { id: string; at: number; since: number } | null = null;
  private element: HTMLAudioElement | null = null;

  constructor(sounds: Sounds) {
    this.sounds = sounds;
    this.music.connect(this.context.destination);
    this.context.addEventListener('statechange', () => this.context.state === 'running' && this.startMusic());
  }

  /** Whether the browser lets the page sound; a window has to be pressed first. */
  get on(): boolean {
    return this.context.state === 'running';
  }

  resume(): void {
    void this.context.resume().catch(() => {});
  }

  effect(id: string, volume: number): void {
    if (this.sounds.url(id) === undefined) {
      this.waiting.push({ id, volume, since: performance.now() });
      this.sounds.need(id);
    } else void this.play(id, volume);
  }

  private async play(id: string, volume: number): Promise<void> {
    if (!this.on) return;
    try {
      const buffer = await this.context.decodeAudioData(await (await fetch(this.sounds.url(id)!)).arrayBuffer());
      const gain = this.context.createGain();
      gain.gain.value = volume;
      gain.connect(this.context.destination);
      this.start(buffer, gain, this.playing, 0);
    } catch (e) {
      console.warn(`Effect not played: ${String(e)}`);
    }
  }

  private start(buffer: AudioBuffer, to: AudioNode, among: Set<AudioBufferSourceNode>, when: number): void {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(to);
    source.onended = () => among.delete(source);
    among.add(source);
    source.start(when);
  }

  stopEffects(): void {
    this.waiting = [];
    for (const source of this.playing) source.stop();
    this.playing.clear();
  }

  setMusic(id: string | null, at: number): void {
    this.stopMusic();
    this.wanted = id === null ? null : { id, at, since: performance.now() };
    if (id === null) return;
    if (this.sounds.url(id) === undefined) this.sounds.need(id);
    else this.startMusic();
  }

  set musicVolume(value: number) {
    this.music.gain.setTargetAtTime(value, this.context.currentTime, 0.05);
  }

  private stopMusic(): void {
    this.element?.pause();
    this.element?.removeAttribute('src');
    this.element = null;
  }

  private startMusic(): void {
    const { wanted } = this;
    if (wanted === null || this.element !== null || !this.on) return;
    const url = this.sounds.url(wanted.id);
    if (url === undefined) return;
    const element = new Audio(url);
    this.element = element;
    this.context.createMediaElementSource(element).connect(this.music);
    element.addEventListener('loadedmetadata', () => {
      // It took a while to come: it joins the piece where it goes by now
      const at = wanted.at + (performance.now() - wanted.since) / 1000;
      if (at > 0.5 && at < element.duration) element.currentTime = at;
    });
    element.play().catch((e: unknown) => {
      console.warn(`Music not played: ${String(e)}`);
      if (this.element === element) this.element = null;
    });
  }

  voice(rate: number, samples: string): void {
    if (!this.on) return;
    const bytes = Uint8Array.from(atob(samples), (c) => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const buffer = this.context.createBuffer(1, bytes.length / 2, rate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < channel.length; i++) channel[i] = view.getInt16(i * 2, true) / 32768;
    this.voiceAt = Math.max(this.voiceAt, this.context.currentTime + 0.1);
    this.start(buffer, this.context.destination, this.voices, this.voiceAt);
    this.voiceAt += buffer.duration;
  }

  stopVoice(): void {
    this.voiceAt = 0;
    for (const source of this.voices) source.stop();
    this.voices.clear();
  }

  silence(): void {
    this.stopEffects();
    this.stopVoice();
    this.setMusic(null, 0);
  }

  /** A sound has come: what waited for it plays, unless its moment has gone. */
  came(id: string): void {
    const now = performance.now();
    const due = this.waiting.filter((w) => w.id === id);
    this.waiting = this.waiting.filter((w) => w.id !== id);
    for (const w of due) if (now - w.since < LATE_MS) void this.play(id, w.volume);
    if (this.wanted?.id === id) this.startMusic();
  }
}
