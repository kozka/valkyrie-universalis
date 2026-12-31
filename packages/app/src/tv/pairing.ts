// What the device that plays and a television need to find each other by a code, through PeerJS: its public server only
// introduces them, and then the messages go straight from one to the other (WebRTC). Not in Valkyrie.
import type { PeerOptions } from 'peerjs';

/** Without the letters and digits that look alike from the sofa. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 6;

export function newCode(): string {
  // 248 is the last multiple of 31 in a byte: above it, some letters would come more often
  const letters: string[] = [];
  while (letters.length < CODE_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte! < 248) letters.push(LETTERS[byte! % LETTERS.length]!);
  }
  return letters.join('');
}

/** A code as it was typed, or null when it cannot be one. */
export function readCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '');
  return code.length === CODE_LENGTH && [...code].every((c) => LETTERS.includes(c)) ? code : null;
}

/** In two halves, easier to read and to type. */
export function showCode(code: string): string {
  return `${code.slice(0, CODE_LENGTH / 2)} ${code.slice(CODE_LENGTH / 2)}`;
}

/** The television's name in PeerJS's server, which every app that uses it shares. */
export function peerIdOf(code: string): string {
  return `valkyrie-universalis-tv-${code}`;
}

/**
 * PeerJS's own servers for finding the way include relays (TURN) that closed in December 2023 and only waste time: these
 * just tell each one its address. At home, on the same network, not even they are needed.
 */
export const PEER_OPTIONS: PeerOptions = {
  config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] },
};

/** What a device says when it joins: a key of its own, by which the television knows it when it comes back. */
export interface Joining {
  key: string;
}

/** What a television that already shows another device's game answers. */
export const BUSY = 'busy';

const PUBLISHED = 'kozka.github.io/valkyrie-universalis/';

/** What to type in the television's browser, from where the app is. */
export function tvAddress({ host, hostname }: { host: string; hostname: string }, base: string): string {
  // A television cannot open this computer's localhost; GitHub Pages needs no .html
  const site = hostname === 'localhost' || hostname === '127.0.0.1' ? PUBLISHED : `${host}${base}`;
  return `${site}${/^[\w-]+\.github\.io\//.test(site) ? 'tv' : 'tv.html'}`;
}
