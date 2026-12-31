// The window that sends the game to a television or to another window, from the game's menu. Not in Valkyrie.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { CommonStringKeys } from '@universalis/engine';
import { OnOff } from '../screens/OptionsScreen.tsx';
import { setSwitch, switchOn, voiceEngine } from '../ui/preferences.ts';
import { useUI } from '../ui/store.ts';
import { uni } from '../ui/text.ts';
import { CAST_APP_ID } from './castApp.ts';
import { CodeError, openCode } from './codeLink.ts';
import { connect, onScreens, placeSound, screens } from './host.ts';
import { castReady, openCast, openWindow } from './links.ts';
import { readCode, showCode, tvAddress } from './pairing.ts';
import './tvWindow.css';

/** The last television's code, which it keeps: the next time there is nothing to type. */
const CODE_KEY = 'universalis.tvCode';

function lastCode(): string {
  try {
    const code = readCode(localStorage.getItem(CODE_KEY) ?? '');
    return code === null ? '' : showCode(code);
  } catch {
    return '';
  }
}

function keepCode(code: string): void {
  try {
    localStorage.setItem(CODE_KEY, code);
  } catch {
    // Typed again the next time
  }
}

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
  const [typed, setTyped] = useState(lastCode);
  const [joining, setJoining] = useState(false);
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
  const code = readCode(typed);
  const already = code !== null && connected.some((screen) => screen.name === uni('TV_WITH_CODE', showCode(code)));
  const join = () => {
    if (code === null) {
      setProblem(uni('TV_CODE_WRONG'));
      return;
    }
    setProblem('');
    setJoining(true);
    connect((events) => openCode(code, events))
      .then(() => keepCode(code))
      .catch((e: unknown) => setProblem(e instanceof CodeError ? uni(`TV_CODE_${e.problem}`) : uni('TV_FAILED', String(e))))
      .finally(() => setJoining(false));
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
        {switchOn('tvSound') && voiceEngine() === 'browser' && connected.some((screen) => screen.mute) && <p>{uni('VOICE_TIP_TV')}</p>}
        {CAST_APP_ID !== '' && (
          <button type="button" className="button primary" disabled={cast !== true} onClick={find}>
            {uni('TV_FIND')}
          </button>
        )}
        {CAST_APP_ID !== '' && cast === false && <p className="quiet">{uni('TV_NO_CAST')}</p>}
        <form
          className="tv-code-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!joining && !already) join();
          }}
        >
          <label htmlFor="tv-code">{uni('TV_CODE_HINT', tvAddress(location, import.meta.env.BASE_URL))}</label>
          <input
            id="tv-code"
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={uni('TV_CODE')}
            maxLength={12}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <button type="submit" className="button primary" disabled={joining || already}>
            {uni(joining ? 'TV_CODE_JOINING' : 'TV_CODE_JOIN')}
          </button>
        </form>
        <p className="quiet">{uni('TV_CODE_PRIVACY')}</p>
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
