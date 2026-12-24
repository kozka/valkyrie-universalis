// Tests of host/network.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadBytes, postForm, sendText } from '../src/host/network.ts';

vi.mock('../src/host/devLog.ts', () => ({
  devLog: vi.fn(),
}));

describe('host/network', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sendText returns response text on 200', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('ok text', { status: 200 })));
    expect(await sendText('https://example.com/list.ini')).toEqual({ text: 'ok text' });
  });

  it('postForm returns response text on 200', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 200 })));
    expect(await postForm('https://example.com/form', [['a', '1']])).toEqual({ text: '' });
  });

  it.each([
    [404, 'Not Found', 'HTTP 404 Not Found'],
    [500, '', 'HTTP 500'],
  ])('sendText returns structured HTTP error for status %i', async (status, statusText, expectedError) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('err', { status, statusText })));
    expect(await sendText(`https://example.com/${status}`)).toEqual({ status, error: expectedError });
  });

  it('downloadBytes returns null on HTTP 404', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 404, statusText: 'Not Found' })));
    expect(await downloadBytes('https://example.com/404', () => {})).toBeNull();
  });

  it('sendText returns null on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect(await sendText('https://example.com/err')).toBeNull();
  });

  it('postForm returns null on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect(await postForm('https://example.com/err', [])).toBeNull();
  });

  it('downloadBytes returns null on network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect(await downloadBytes('https://example.com/err', () => {})).toBeNull();
  });

  it('downloadBytes streams payload and reports fractional progress when content-length is known', async () => {
    const payload = new Uint8Array([1, 2, 3, 4]);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            new ReadableStream({
              start(c) {
                c.enqueue(payload.subarray(0, 2));
                c.enqueue(payload.subarray(2));
                c.close();
              },
            }),
            { status: 200, headers: { 'content-length': '4' } },
          ),
      ),
    );
    const seen: (number | null)[] = [];
    const bytes = await downloadBytes('https://example.com/ok', (f) => seen.push(f));
    expect({ bytes, seen }).toEqual({ bytes: payload, seen: [0.5, 1] });
  });

  it('downloadBytes returns null when stream ends shorter than content-length', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            new ReadableStream({
              start(c) {
                c.enqueue(new Uint8Array([1]));
                c.close();
              },
            }),
            { status: 200, headers: { 'content-length': '10' } },
          ),
      ),
    );
    expect(await downloadBytes('https://example.com/short', () => {})).toBeNull();
  });

  it('downloadBytes reports null progress when content-length header is absent', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            new ReadableStream({
              start(c) {
                c.enqueue(new Uint8Array([7]));
                c.close();
              },
            }),
            { status: 200 },
          ),
      ),
    );
    const seen: (number | null)[] = [];
    const bytes = await downloadBytes('https://example.com/nolength', (f) => seen.push(f));
    expect({ bytes, seen }).toEqual({ bytes: new Uint8Array([7]), seen: [null] });
  });

  it('downloadBytes returns null when AbortSignal is already aborted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        return new Response(new Uint8Array([7]), { status: 200 });
      }),
    );
    const ac = new AbortController();
    ac.abort();
    expect(await downloadBytes('https://example.com/aborted', () => {}, ac.signal)).toBeNull();
  });

  it('sendText aborts and returns null when request times out', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (_url: string, init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => reject(new DOMException('Timeout', 'AbortError')));
            }),
        ),
      );
      const pending = sendText('https://example.com/slow');
      await vi.advanceTimersByTimeAsync(35_000);
      expect(await pending).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
