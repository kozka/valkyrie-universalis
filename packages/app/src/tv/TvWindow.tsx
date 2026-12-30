// The window that sends the game to a television or to another window, from the game's menu. Not in Valkyrie.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { CommonStringKeys } from '@universalis/engine';
import { OnOff } from '../screens/OptionsScreen.tsx';
import { setSwitch, switchOn } from '../ui/preferences.ts';
import { useUI } from '../ui/store.ts';
import { uni } from '../ui/text.ts';
import { CAST_APP_ID } from './castApp.ts';
import { connect, onScreens, placeSound, screens } from './host.ts';
import { castReady, openCast, openWindow } from './links.ts';
import './tvWindow.css';

let open = false;
const listeners = new Set<() => void>();

export function openTv(on = true): void {
  open = on;
  for (const listener of listeners) listener();
}

export function TvWindow() {
  const shown = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
  );
  return shown ? <TvPanel /> : null;
}

function TvPanel() {
  useUI((s) => s.revision);
  const connected = useSyncExternalStore(onScreens, screens);
  /** Whether this browser can send to a television; null while Google's part loads. */
  const [cast, setCast] = useState<boolean | null>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let live = true;
    void castReady().then((ready) => live && setCast(ready));
    return () => {
      live = false;
    };
  }, []);
  const find = () => {
    setProblem('');
    connect(openCast).catch((e: unknown) => setProblem(uni('TV_FAILED', e instanceof Error ? e.message : String(e))));
  };
  const another = () => {
    setProblem('');
    void connect(openWindow).then((opened) => {
      if (!opened) setProblem(uni('TV_BLOCKED'));
    });
  };
  return (
    <div className="window-layer tv-layer" onKeyDown={(e) => e.key === 'Escape' && openTv(false)}>
      <section className="window panel tv-window" role="dialog" aria-modal="true" aria-labelledby="tv-title">
        <h2 id="tv-title">{uni('TV_SEND')}</h2>
        <p>{uni('TV_HINT')}</p>
        {connected.map((screen, i) => {
          const name = screen.name === '' ? uni('TV_OTHER_WINDOW') : screen.name;
          return (
            <div key={i} className="tv-connected" role="status">
              <span>
                {uni(screen.ready ? 'TV_SENDING' : 'TV_CONNECTING', name)}
                {screen.stats !== '' && <small>{screen.stats}</small>}
              </span>
              <button type="button" className="button" onClick={() => screen.disconnect()}>
                {uni('TV_STOP')}
              </button>
            </div>
          );
        })}
        <OnOff
          id="tv-sound"
          title={uni('TV_SOUND')}
          on={switchOn('tvSound')}
          choose={(on) => {
            setSwitch('tvSound', on);
            placeSound();
          }}
        />
        {CAST_APP_ID !== '' && (
          <button type="button" className="button primary" disabled={cast !== true} onClick={find}>
            {uni('TV_FIND')}
          </button>
        )}
        {CAST_APP_ID !== '' && cast === false && <p className="quiet">{uni('TV_NO_CAST')}</p>}
        <button type="button" className="button" onClick={another}>
          {uni('TV_WINDOW')}
        </button>
        <p className="quiet">{uni('TV_WINDOW_HINT')}</p>
        {problem !== '' && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
        <button type="button" className="button" autoFocus onClick={() => openTv(false)}>
          {CommonStringKeys.CLOSE.translate()}
        </button>
      </section>
    </div>
  );
}
