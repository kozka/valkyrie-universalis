// The way to a television by the code it shows (pairing.ts), on the device that plays. It comes back by itself when the
// connection is cut; the television then asks for everything again. What PeerJS does not do is done here: limits to
// each wait, since its server may never answer, and not sending faster than the network takes. Not in Valkyrie.
import type { DataConnection, Peer } from 'peerjs';
import type { Link, LinkEvents } from './links.ts';
import { BUSY, PEER_OPTIONS, peerIdOf, showCode, type Joining } from './pairing.ts';
import { uni } from '../ui/text.ts';

/** Why it could not: no server, no television with that code, no way to it, it shows another game, or no WebRTC here. */
export type CodeProblem = 'SERVER' | 'WRONG' | 'NETWORK' | 'BUSY' | 'BROWSER';

export class CodeError extends Error {
  readonly problem: CodeProblem;
  constructor(problem: CodeProblem) {
    super(problem);
    this.problem = problem;
  }
}

const SERVER_WAIT_MS = 15_000;
const JOIN_WAIT_MS = 20_000;
/** The television speaks every 3 seconds: silent for this long, it is gone. */
const SILENCE_MS = 13_000;
const CHECK_MS = 2_000;
/** What waits in the channel at most, so that a text does not queue behind many pictures; and when to go on. */
const FULL = 192 * 1024;
const LOW = 64 * 1024;
/** PeerJS's server is left once the best way has surely been found. */
const LEAVE_SERVER_MS = 10_000;
const RETRIES_MS = [500, 1000, 2000, 4000, 8000, 15_000, 15_000, 15_000, 15_000, 15_000, 15_000, 15_000];

/** Resolves or fails once, at the latest after this long. */
function within(ms: number, late: CodeProblem, start: (done: () => void, fail: (problem: CodeProblem) => void) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const fail = (problem: CodeProblem) => {
      clearTimeout(timer);
      reject(new CodeError(problem));
    };
    const timer = setTimeout(() => fail(late), ms);
    start(() => {
      clearTimeout(timer);
      resolve();
    }, fail);
  });
}

interface Joined {
  peer: Peer;
  connection: DataConnection;
}

async function join(code: string, key: string, heard: (text: string) => void): Promise<Joined> {
  if (typeof RTCPeerConnection === 'undefined') throw new CodeError('BROWSER');
  const { Peer } = await import('peerjs').catch(() => {
    throw new CodeError('SERVER');
  });
  // With an id of ours it does not ask the server for one first
  const peer = new Peer(crypto.randomUUID(), PEER_OPTIONS);
  try {
    // Before it opens, PeerJS loses what it is asked to send
    await within(SERVER_WAIT_MS, 'SERVER', (done, fail) => {
      peer.on('open', done);
      peer.on('error', (e) => fail(e.type === 'browser-incompatible' ? 'BROWSER' : 'SERVER'));
    });
    // Texts as they are and in order: messages.ts already parts them
    const connection = peer.connect(peerIdOf(code), { serialization: 'raw', reliable: true, metadata: { key } satisfies Joining });
    // The television's first words say whether it takes us
    await within(JOIN_WAIT_MS, 'NETWORK', (done, fail) => {
      connection.on('data', (data) => {
        if (data === BUSY) fail('BUSY');
        else if (typeof data === 'string') {
          done();
          heard(data);
        }
      });
      connection.on('error', () => fail('NETWORK'));
      connection.on('close', () => fail('NETWORK'));
      // That there is no such code comes to the peer, not to the connection
      peer.on('error', (e) => fail(e.type === 'peer-unavailable' ? 'WRONG' : 'NETWORK'));
    });
    connection.dataChannel.bufferedAmountLowThreshold = LOW;
    setTimeout(() => peer.disconnect(), LEAVE_SERVER_MS);
    return { peer, connection };
  } catch (e) {
    peer.destroy();
    throw e;
  }
}

/** Joins the television with this code. Throws a CodeError when it cannot. */
export async function openCode(code: string, events: LinkEvents): Promise<Link> {
  const key = crypto.randomUUID();
  let closed = false;
  let joined: Joined | null = null;
  let heardAt = 0;
  let checkedAt = 0;
  /** Lets go what waits for the channel to empty. */
  let release = () => {};

  const heard = (text: string) => {
    heardAt = performance.now();
    events.message(text);
  };

  const use = (now: Joined) => {
    joined = now;
    heardAt = checkedAt = performance.now();
    now.connection.on('close', () => drop(now));
  };

  const drop = (gone: Joined) => {
    if (joined !== gone) return;
    joined = null;
    gone.peer.destroy();
    release();
    if (closed) return;
    events.lost?.();
    void comeBack();
  };

  const comeBack = async () => {
    for (const wait of RETRIES_MS) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      if (closed) return;
      try {
        const again = await join(code, key, heard);
        if (closed) again.peer.destroy();
        else use(again);
        return;
      } catch (e) {
        console.warn(`The television does not answer: ${String(e)}`);
      }
    }
    end();
    events.closed();
  };

  const check = setInterval(() => {
    const now = performance.now();
    // This device slept: what the television said meanwhile is still to come
    if (now - checkedAt > CHECK_MS * 3) heardAt = now;
    checkedAt = now;
    if (joined !== null && now - heardAt > SILENCE_MS) drop(joined);
  }, CHECK_MS);
  // Said before leaving, the television does not wait half a minute to notice. A page kept aside and shown again comes back
  const leave = () => joined !== null && drop(joined);

  const end = () => {
    closed = true;
    clearInterval(check);
    window.removeEventListener('pagehide', leave);
    joined?.peer.destroy();
    joined = null;
    release();
  };

  try {
    use(await join(code, key, heard));
  } catch (e) {
    end();
    throw e;
  }
  window.addEventListener('pagehide', leave);

  return {
    name: uni('TV_WITH_CODE', showCode(code)),
    send: (text) => {
      // While it is cut nothing is kept: the television asks for everything when it comes back
      if (joined === null || !joined.connection.open) return Promise.resolve();
      const { connection } = joined;
      void connection.send(text);
      const channel = connection.dataChannel as RTCDataChannel | null;
      if (channel === null || channel.bufferedAmount <= FULL) return Promise.resolve();
      return new Promise((resolve) => {
        release = resolve;
        channel.addEventListener('bufferedamountlow', () => resolve(), { once: true });
      });
    },
    close: end,
  };
}
