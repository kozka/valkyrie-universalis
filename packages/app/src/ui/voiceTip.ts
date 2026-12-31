// Why a text read aloud is not heard, or not on the television, told when it happens (ui/VoiceTip.tsx): without it, the
// speaker just seems broken. Not in Valkyrie.
import { useSyncExternalStore } from 'react';

/** It is heard here and not on the television, whose browser cannot read; or this browser could not read it. */
export type VoiceTip = 'TV' | 'SILENT';

const KEY = 'universalis.voiceTipSeen';
let tip: VoiceTip | null = null;
let told = false;
const listeners = new Set<() => void>();

function set(value: VoiceTip | null): void {
  tip = value;
  for (const listener of listeners) listener();
}

/** That the television is silent is told once each time the app opens, until the player says it is understood. */
export function tellVoiceTip(what: VoiceTip): void {
  if (what === 'TV') {
    if (told) return;
    try {
      if (localStorage.getItem(KEY) !== null) return;
    } catch {
      // Told again the next time
    }
    told = true;
  }
  set(what);
}

export function closeVoiceTip(understood: boolean): void {
  if (understood && tip === 'TV') {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      // Told again the next time
    }
  }
  set(null);
}

export function useVoiceTip(): VoiceTip | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => tip,
  );
}
