// PeerJS's server as its code has it (peers/peerjs-server, 1.0.2), inside the test: it passes the messages between those
// that are here and tells who asks for one that is not. The connection itself is the browser's own WebRTC.
import type { BrowserContext, WebSocketRoute } from '@playwright/test';

export class PeerServer {
  private readonly clients = new Map<string, { token: string; socket: WebSocketRoute }>();
  /** Answers nobody, as when the public one is overloaded. */
  silent = false;
  /** Every id that asked for a place. */
  readonly seen: string[] = [];

  async serve(context: BrowserContext): Promise<void> {
    await context.routeWebSocket('wss://0.peerjs.com/**', (socket) => this.join(socket));
  }

  private join(socket: WebSocketRoute): void {
    const query = new URL(socket.url()).searchParams;
    const id = query.get('id')!;
    const token = query.get('token')!;
    this.seen.push(id);
    if (this.silent) return;
    const say = (message: object) => socket.send(JSON.stringify(message));
    const before = this.clients.get(id);
    if (before !== undefined && before.token !== token) {
      say({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } });
      return;
    }
    this.clients.set(id, { token, socket });
    // Back before the server noticed it had gone: it takes the place, but the server says nothing
    if (before === undefined) say({ type: 'OPEN' });
    socket.onMessage((text) => {
      const message = JSON.parse(String(text)) as { type: string; dst?: string };
      if (message.type === 'HEARTBEAT' || message.dst === undefined) return;
      const to = this.clients.get(message.dst);
      if (to !== undefined) to.socket.send(JSON.stringify({ ...message, src: id }));
      else setTimeout(() => say({ type: 'EXPIRE', src: message.dst, dst: id }), 1000);
    });
    socket.onClose(() => {
      if (this.clients.get(id)?.socket === socket) this.clients.delete(id);
    });
  }

  /** The server falls: everyone is out. */
  async fall(): Promise<void> {
    this.silent = true;
    const all = [...this.clients.values()];
    this.clients.clear();
    for (const { socket } of all) await socket.close();
  }
}
