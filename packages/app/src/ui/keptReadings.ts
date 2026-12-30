// Not in Valkyrie: the online voices' readings kept while the app is open (ui/pcmPlayer.ts), so that hearing a text again
// asks nothing of the service, which may charge for it.

export interface Reading {
  rate: number;
  /** 16-bit mono PCM, as it came. */
  pieces: Uint8Array[];
}

/** About eight minutes of voice: an old iPad runs out of memory soon. */
const KEPT_BYTES = 24 * 1024 * 1024;

/** The least used first. */
const kept = new Map<string, Reading>();

const sizeOf = (reading: Reading) => reading.pieces.reduce((sum, piece) => sum + piece.length, 0);

export function keptReading(key: string): Reading | null {
  const reading = kept.get(key);
  if (reading === undefined) return null;
  kept.delete(key);
  kept.set(key, reading);
  return reading;
}

/** Keeps a reading, which takes the place of the least used ones when there is no room for all. */
export function keep(key: string, reading: Reading): void {
  const size = sizeOf(reading);
  if (size === 0 || size > KEPT_BYTES) return;
  kept.delete(key);
  let total = size;
  for (const other of kept.values()) total += sizeOf(other);
  for (const [oldest, other] of kept) {
    if (total <= KEPT_BYTES) break;
    kept.delete(oldest);
    total -= sizeOf(other);
  }
  kept.set(key, reading);
}
