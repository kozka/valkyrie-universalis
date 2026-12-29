// Listening to a scenario's sounds in the editor: a button that plays one and stops it, beside what an event plays and
// by each sound of the lists to pick one from. Valkyrie's editor plays a sound when it is picked, and has no way to stop it.
import { useEffect } from 'react';
import { create } from 'zustand';
import { AudioData, Game, Path, Quest } from '@universalis/engine';
import { previewSound, stopPreview } from '../audio/webAudio.ts';
import { Tool } from './chrome.tsx';
import { edi } from './text.ts';

/** The sound being heard, and the last one that could not be: one at a time, by its name in the event. */
const useListening = create<{ playing: string | null; failed: string | null }>(() => ({ playing: null, failed: null }));

function stop(): void {
  useListening.setState({ playing: null });
  stopPreview();
}

/** The file of a sound, as EventManager finds it when the event starts. */
function fileOf(name: string): string {
  const game = Game.get();
  return game.cd.tryGet(AudioData, name)?.file ?? Quest.findLocalisedMultimediaFile(name, Path.getDirectoryName(game.currentQuest!.qd.questPath)!);
}

function listen(name: string, music: boolean): void {
  const ended = () => useListening.setState((s) => (s.playing === name ? { playing: null } : {}));
  useListening.setState({ playing: name, failed: null });
  void previewSound(fileOf(name), music, ended)
    .catch((e: unknown) => String(e))
    .then((problem) => {
      if (problem !== null && useListening.getState().playing === name) useListening.setState({ playing: null, failed: name });
    });
}

/** Plays a sound, or stops it; one that goes from the screen, or is changed for another, is heard no more. */
export function ListenButton({ name, music = false }: { name: string; music?: boolean }) {
  const playing = useListening((s) => s.playing === name);
  const failed = useListening((s) => s.failed === name);
  useEffect(
    () => () => {
      if (useListening.getState().playing === name) stop();
    },
    [name],
  );
  return (
    <Tool
      icon={playing ? 'stop' : failed ? 'alert' : 'play'}
      label={edi(playing ? 'EDITOR_STOP_SOUND' : 'EDITOR_LISTEN', name)}
      title={failed ? edi('EDITOR_SOUND_FAILED', name) : undefined}
      className="editor-listen"
      onClick={() => (playing ? stop() : listen(name, music))}
    />
  );
}
