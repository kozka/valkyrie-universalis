// How the television's page hears the device that plays: Google Cast when it runs on a receiver, the window that opened
// it (tv/links.ts), or, opened by itself in a television's browser, the device where its code is typed (codeLink.ts). Not in Valkyrie.
import { CAST_CHANNEL } from '../castApp.ts';
import { codeLink, type Pairing } from './codeLink.ts';

export interface ViewLink {
  send(text: string): void;
}

/** The part of Google's Cast Web Receiver that is used here. */
interface CastReceiver {
  framework: {
    CastReceiverContext: {
      getInstance(): {
        addCustomMessageListener(channel: string, listener: (event: { data: unknown }) => void): void;
        sendCustomMessage(channel: string, sender: string | undefined, message: unknown): void;
        addEventListener(type: string, listener: () => void): void;
        start(options: { disableIdleTimeout: boolean; customNamespaces: Record<string, string>; statusText: string }): void;
      };
    };
    system: { EventType: { READY: string; SENDER_CONNECTED: string }; MessageType: { STRING: string } };
  };
}

const SDK = 'https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js';

/** `open` runs when there is someone to talk to, and again when another comes. */
export function openLink(message: (text: string) => void, open: () => void, pairing: (now: Pairing) => void): ViewLink {
  // Every Cast receiver says so
  if (/\bCrKey\b/.test(navigator.userAgent)) return castLink(message, open);
  const id = location.hash.substring(1);
  if (id === '' || id === '&plain') return codeLink(message, open, pairing);
  const channel = new BroadcastChannel(`universalis-tv-${id}`);
  channel.onmessage = (e: MessageEvent<string>) => message(e.data);
  setTimeout(open);
  return { send: (text) => channel.postMessage(text) };
}

function castLink(message: (text: string) => void, open: () => void): ViewLink {
  let send: (text: string) => void = () => {};
  const script = document.createElement('script');
  script.src = SDK;
  script.onload = () => {
    const { framework } = (window as unknown as { cast: CastReceiver }).cast;
    const context = framework.CastReceiverContext.getInstance();
    context.addCustomMessageListener(CAST_CHANNEL, ({ data }) => message(typeof data === 'string' ? data : JSON.stringify(data)));
    send = (text) => context.sendCustomMessage(CAST_CHANNEL, undefined, text);
    context.addEventListener(framework.system.EventType.READY, open);
    context.addEventListener(framework.system.EventType.SENDER_CONNECTED, open);
    // Without a video the receiver would close after five minutes
    context.start({ disableIdleTimeout: true, customNamespaces: { [CAST_CHANNEL]: framework.system.MessageType.STRING }, statusText: 'Valkyrie Universalis' });
  };
  document.head.append(script);
  return { send: (text) => send(text) };
}
