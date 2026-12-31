// The ways to a screen, from the device that plays: Google Cast, or another window of the same browser; and, in
// codeLink.ts, a television's browser by the code it shows. Each only carries texts; what they say is messages.ts. Not in Valkyrie.
import { CAST_APP_ID, CAST_CHANNEL } from './castApp.ts';

export interface Link {
  /** The screen's name, when it has one. */
  readonly name: string;
  /** Resolves when the next one can go. */
  send(text: string): Promise<void>;
  close(): void;
}

export interface LinkEvents {
  message(text: string): void;
  /** Cut, but trying to come back: the screen then says hello again. */
  lost?(): void;
  closed(): void;
}

/** Another window with the television's page, to take to a second screen. Null when the browser blocks it. */
export function openWindow(events: LinkEvents): Link | null {
  const id = crypto.randomUUID();
  const channel = new BroadcastChannel(`universalis-tv-${id}`);
  const opened = window.open(`${import.meta.env.BASE_URL}tv.html#${id}`, '_blank', 'popup,width=1280,height=720');
  if (opened === null) {
    channel.close();
    return null;
  }
  channel.onmessage = (e: MessageEvent<string>) => events.message(e.data);
  // A closed window cannot always say so
  const watch = setInterval(() => {
    if (!opened.closed) return;
    clearInterval(watch);
    channel.close();
    events.closed();
  }, 1000);
  return {
    name: '',
    send: (text) => {
      channel.postMessage(text);
      return Promise.resolve();
    },
    close: () => {
      clearInterval(watch);
      channel.close();
      opened.close();
    },
  };
}

/** The part of Google's Cast Web Sender that is used here. */
interface CastSession {
  getCastDevice(): { friendlyName: string };
  sendMessage(channel: string, message: unknown): Promise<unknown>;
  addMessageListener(channel: string, listener: (channel: string, message: string) => void): void;
}
interface CastContext {
  setOptions(options: { receiverApplicationId: string; autoJoinPolicy: string }): void;
  requestSession(): Promise<unknown>;
  getCurrentSession(): CastSession | null;
  endCurrentSession(stop: boolean): void;
  addEventListener(type: string, listener: (e: { sessionState: string }) => void): void;
  removeEventListener(type: string, listener: (e: { sessionState: string }) => void): void;
}
interface CastWindow {
  cast?: { framework: { CastContext: { getInstance(): CastContext }; CastContextEventType: { SESSION_STATE_CHANGED: string } } };
  __onGCastApiAvailable?: (available: boolean) => void;
}

const SDK = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
/** A browser without Cast never answers. */
const SDK_WAIT_MS = 8000;

let sdk: Promise<boolean> | null = null;

/** Loads Google's sender, only once the player asks for a television: whether this browser can send to one. */
export function castReady(): Promise<boolean> {
  if (CAST_APP_ID === '') return Promise.resolve(false);
  sdk ??= new Promise<boolean>((resolve) => {
    const page = window as unknown as CastWindow;
    const answer = (available: boolean) => {
      if (available && page.cast !== undefined) {
        page.cast.framework.CastContext.getInstance().setOptions({ receiverApplicationId: CAST_APP_ID, autoJoinPolicy: 'origin_scoped' });
        resolve(true);
      } else {
        // Without a connection now, there may be one later
        sdk = null;
        resolve(false);
      }
    };
    page.__onGCastApiAvailable = answer;
    const script = document.createElement('script');
    script.src = SDK;
    script.onerror = () => answer(false);
    document.head.append(script);
    setTimeout(() => answer(false), SDK_WAIT_MS);
  });
  return sdk;
}

/** Opens Chrome's list of televisions, from a press: null when the player closes it. Needs castReady before. */
export async function openCast(events: LinkEvents): Promise<Link | null> {
  const { framework } = (window as unknown as CastWindow).cast!;
  const context = framework.CastContext.getInstance();
  try {
    await context.requestSession();
  } catch (e) {
    if (e === 'cancel') return null;
    throw new Error(typeof e === 'string' ? e : String(e));
  }
  const session = context.getCurrentSession();
  if (session === null) return null;
  session.addMessageListener(CAST_CHANNEL, (_, message) => events.message(message));
  const changed = framework.CastContextEventType.SESSION_STATE_CHANGED;
  const listener = (e: { sessionState: string }) => {
    if (e.sessionState !== 'SESSION_ENDED') return;
    context.removeEventListener(changed, listener);
    events.closed();
  };
  context.addEventListener(changed, listener);
  return {
    name: session.getCastDevice().friendlyName,
    send: async (text) => {
      await session.sendMessage(CAST_CHANNEL, text);
    },
    close: () => {
      context.removeEventListener(changed, listener);
      context.endCurrentSession(true);
    },
  };
}

