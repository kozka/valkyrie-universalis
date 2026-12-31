// The game's sound on a television: each effect as it plays here, the music with its place and volume, what an online
// voice reads, and before they are needed, the sounds of the scenario. The browser's own voices cannot be sent, as they
// do not give their sound: the television reads with its own (host.ts), or they are heard here. Not in Valkyrie.
import { AudioData, Game, Path, Quest, QuestData } from '@universalis/engine';
import type { SoundListener } from '../audio/speakers.ts';
import { musicList, musicNow, soundFile } from '../audio/webAudio.ts';
import { soundAsset } from './assets.ts';
import type { ToScreen } from './messages.ts';

function blobOf({ bytes, type }: { bytes: Uint8Array; type: string }): Blob {
  return new Blob([bytes.slice()], { type });
}

function base64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

/** Tells the screens of each sound, by `say`. */
export function soundTeller(say: (message: ToScreen) => void): Omit<SoundListener, 'read' | 'stopRead' | 'silentIn'> {
  return {
    effect: (sound, volume) => say({ type: 'effect', id: soundAsset(sound.file, () => Promise.resolve(blobOf(sound)), 'effect'), volume }),
    stopEffects: () => say({ type: 'stop-effects' }),
    voice: (samples, rate) => {
      // In pieces that fit in a message
      for (let i = 0; i < samples.length; i += 15_000) say({ type: 'voice', rate, samples: base64(samples.subarray(i, i + 15_000)) });
    },
    stopVoice: () => say({ type: 'stop-voice' }),
  };
}

/** The music as it is: which piece of all that have played, its message, and its volume. */
export function musicState(): { turn: number; message: ToScreen; volume: number } {
  const now = musicNow();
  if (now === null) return { turn: 0, message: { type: 'music', id: null, at: 0 }, volume: 0 };
  const { clip, turn, at, volume } = now;
  return { turn, message: { type: 'music', id: soundAsset(clip.file, () => Promise.resolve(blobOf(clip)), 'music'), at: Math.round(at * 10) / 10 }, volume: Math.round(volume * 50) / 50 };
}

/** As many of the scenario's effects as this, at most: a collection of tests has thousands. */
const MOST_EFFECTS = 80;

/** The sounds that may come: the events' effects, and the pieces of the music that plays. */
export function soundsToCome(): string[] {
  const game = Game.get();
  const quest = game.currentQuest;
  const files = new Set<string>();
  if (quest !== null) {
    const folder = Path.getDirectoryName(quest.qd.questPath)!;
    for (const component of quest.qd.components.values()) {
      if (files.size >= MOST_EFFECTS) break;
      if (!(component instanceof QuestData.Event) || !component.audio) continue;
      // As EventManager.TriggerEvent finds it
      files.add(game.cd.tryGet(AudioData, component.audio)?.file ?? Quest.findLocalisedMultimediaFile(component.audio, folder));
    }
  }
  return [...[...files].map((file) => soundAsset(file, () => soundFile(file), 'effect')), ...musicList().map((clip) => soundAsset(clip.file, () => Promise.resolve(blobOf(clip)), 'music'))];
}
