// The television's side of the code (tv/pairing.ts): it keeps its name in PeerJS's server, also during a game, so that
// the device can come back; and it shows the game of one device at a time. Not in Valkyrie.
import type { DataConnection, Peer } from 'peerjs';
import { BUSY, newCode, PEER_OPTIONS, peerIdOf, type Joining } from '../pairing.ts';
import type { ViewLink } from './link.ts';

/** What to show: the code once the server knows it, that it is on its way, that this browser cannot; or nothing, connected. */
export type Pairing = { state: 'code'; code: string } | { state: 'waiting' | 'unable' | 'connected' };

const OPEN_WAIT_MS = 15_000;
const FIRST_RETRY_MS = 1000;
const LAST_RETRY_MS = 30_000;

/** The code, and the token that shows the server it is still ours after loading the page again. */
interface Kept {
  code: string;
  token: string;
}
const KEY = 'universalis.tvPairing';

function kept(): Kept {
  try {
    const { code, token } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Kept>;
    if (typeof code === 'string' && typeof token === 'string') return { code, token };
  } catch {
    // None, or not allowed to keep it
  }
  return fresh();
}

function fresh(): Kept {
  const made = { code: newCode(), token: newCode() + newCode() + newCode() };
  try {
    localStorage.setItem(KEY, JSON.stringify(made));
  } catch {
    // Another one next time
  }
  return made;
}

export function codeLink(message: (text: string) => void, open: () => void, show: (pairing: Pairing) => void): ViewLink {
  let mine = kept();
  let peer: Peer | null = null;
  /** The device whose game is shown, and its key. */
  let device: DataConnection | null = null;
  let key = '';
  let known = false;
  let retry = FIRST_RETRY_MS;
  let again: ReturnType<typeof setTimeout> | undefined;
  let watch: ReturnType<typeof setTimeout> | undefined;

  const tell = () => show(device !== null ? { state: 'connected' } : known ? { state: 'code', code: mine.code } : { state: 'waiting' });

  const accept = (connection: DataConnection) => {
    const from = (connection.metadata as Partial<Joining> | undefined)?.key ?? '';
    connection.on('open', () => {
      if (device !== null && from !== key) {
        void connection.send(BUSY);
        setTimeout(() => connection.close(), 2000);
        return;
      }
      const before = device;
      device = connection;
      key = from;
      before?.close();
      tell();
      open();
    });
    connection.on('data', (data) => {
      if (connection === device && typeof data === 'string') message(data);
    });
    connection.on('close', () => {
      if (connection !== device) return;
      device = null;
      tell();
    });
  };

  /** PeerJS may wait for its server for ever. Disconnecting keeps the game that is shown. */
  const expectOpen = () => {
    clearTimeout(watch);
    watch = setTimeout(() => peer?.disconnect(), OPEN_WAIT_MS);
  };

  const later = () => {
    known = false;
    clearTimeout(watch);
    tell();
    if (again !== undefined) return;
    again = setTimeout(() => {
      again = undefined;
      if (peer === null || peer.destroyed) void start();
      else if (peer.disconnected) {
        peer.reconnect();
        expectOpen();
      }
    }, retry);
    retry = Math.min(retry * 2, LAST_RETRY_MS);
  };

  const start = async () => {
    let made: Peer;
    try {
      const { Peer } = await import('peerjs');
      made = new Peer(peerIdOf(mine.code), { ...PEER_OPTIONS, token: mine.token });
    } catch {
      later();
      return;
    }
    peer = made;
    expectOpen();
    made.on('open', () => {
      clearTimeout(watch);
      known = true;
      retry = FIRST_RETRY_MS;
      tell();
    });
    made.on('error', (e) => {
      // Another television has it
      if (e.type === 'unavailable-id' && device === null) mine = fresh();
    });
    made.on('disconnected', later);
    made.on('connection', accept);
  };

  // Once the page that shows it is ready
  setTimeout(() => {
    if (typeof RTCPeerConnection === 'undefined') {
      show({ state: 'unable' });
      return;
    }
    tell();
    void start();
    // The device knows at once, and this name is free for the page that comes after
    window.addEventListener('pagehide', () => peer?.destroy());
    window.addEventListener('pageshow', (e) => e.persisted && location.reload());
  });
  return { send: (text) => void (device?.open === true && device.send(text)) };
}
