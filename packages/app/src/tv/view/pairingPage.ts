// The code on the television's page while no device sends to it, in the browser's language: no device has said yet which
// one the player reads. Not in Valkyrie.
import { LANGUAGE_CODES } from '../../ui/languages.ts';
import { showCode } from '../pairing.ts';
import type { Pairing } from './codeLink.ts';

// Each apart, to load only one
const FILES = import.meta.glob<string>('../../i18n/Localization.*.txt', { query: '?raw', import: 'default' });

function language(): string {
  for (const wanted of navigator.languages) {
    const found = Object.keys(LANGUAGE_CODES).find((name) => wanted.toLowerCase().split('-')[0] === LANGUAGE_CODES[name]);
    if (found !== undefined) return found;
  }
  return 'English';
}

let texts: Promise<string> | undefined;

async function text(key: string): Promise<string> {
  texts ??= FILES[`../../i18n/Localization.${language()}.txt`]!();
  const line = (await texts).split(/\r?\n/).find((l) => l.startsWith(`${key},`));
  return line?.substring(key.length + 1) ?? '';
}

const HINTS = { code: 'TV_PAIR_HINT', waiting: 'TV_PAIR_WAIT', unable: 'TV_CODE_BROWSER' } as const;
let shown = 0;

export function showPairing(now: Pairing): void {
  const turn = ++shown;
  const pairing = document.getElementById('pairing')!;
  pairing.hidden = now.state === 'connected';
  document.body.dataset.pairing = now.state === 'connected' ? 'no' : 'yes';
  document.getElementById('pairing-code')!.textContent = now.state === 'code' ? showCode(now.code) : '';
  if (now.state === 'connected') return;
  text(HINTS[now.state]).then(
    (hint) => {
      if (turn === shown) document.getElementById('pairing-hint')!.textContent = hint;
    },
    () => (texts = undefined),
  );
}
