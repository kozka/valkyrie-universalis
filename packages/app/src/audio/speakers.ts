// Where the game's sound comes out: this device, or a television that plays it (tv/sounds.ts). While it does, the sound
// goes on here in silence, so that the music still ends when it ends and the next one follows. The buttons' own clicks
// stay here. Not in Valkyrie.

/** Told of each sound of the game, whether it is heard here or not. */
export interface SoundListener {
  effect(sound: { file: string; bytes: Uint8Array; type: string }, volume: number): void;
  stopEffects(): void;
  /** A piece of what an online voice reads: 16-bit mono samples at this rate. */
  voice(samples: Uint8Array, rate: number): void;
  stopVoice(): void;
  /**
   * Has a screen read this with a voice of its own, or null when none can in that language: whether it was read to its
   * end, and never answered once stopped.
   */
  read(said: string, code: string): Promise<boolean> | null;
  stopRead(): void;
  /** Whether the game sounds on a screen that cannot read this language. */
  silentIn(code: string): boolean;
}

let listener: SoundListener | null = null;
let away = false;
const outputs = new Map<AudioContext, GainNode>();

/** Where the game's sounds connect to, instead of the context's own destination. */
export function speakers(context: AudioContext): AudioNode {
  let gain = outputs.get(context);
  if (gain === undefined) {
    gain = context.createGain();
    gain.gain.value = away ? 0 : 1;
    gain.connect(context.destination);
    outputs.set(context, gain);
  }
  return gain;
}

export function listenToSounds(to: SoundListener | null): void {
  listener = to;
}

export function soundListener(): SoundListener | null {
  return listener;
}

/** Whether the game is heard somewhere else, and so not here. */
export function setSoundAway(on: boolean): void {
  if (on === away) return;
  away = on;
  for (const gain of outputs.values()) gain.gain.value = on ? 0 : 1;
}
