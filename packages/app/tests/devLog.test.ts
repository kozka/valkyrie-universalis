import { afterEach, describe, expect, it, vi } from 'vitest';
import { devLog, forwardConsoleToDevLog, recentProblems } from '../src/host/devLog.js';

describe('host/devLog', () => {
  const origWarn = console.warn;
  const origError = console.error;
  const origFetch = globalThis.fetch;
  const origAddEventListener = globalThis.addEventListener;

  afterEach(() => {
    console.warn = origWarn;
    console.error = origError;
    globalThis.fetch = origFetch;
    globalThis.addEventListener = origAddEventListener;
    vi.restoreAllMocks();
  });

  it('formats strings, errors, objects, undefined, and circular values in devLog', () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('offline'));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const circular: Record<string, unknown> = {};
    circular.self = circular;

    devLog('hello', new Error('boom'), { a: 1 }, undefined, circular);
    expect(fetchMock).toHaveBeenCalledWith(
      '/__dev-log',
      expect.objectContaining({
        method: 'POST',
        keepalive: true,
        body: 'hello Error: boom {"a":1} undefined [object Object]',
      }),
    );
  });

  it('caps recentProblems at 20 entries when many warnings are logged', () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true }) as unknown as typeof fetch;
    globalThis.addEventListener = (() => undefined) as unknown as typeof addEventListener;
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    forwardConsoleToDevLog();
    for (let i = 0; i < 22; i++) {
      console.warn(`w-${i}`);
    }

    expect(recentProblems()).toHaveLength(20);
  });

  it('records console errors, uncaught errors, and unhandled rejections in recentProblems', () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true }) as unknown as typeof fetch;
    const listeners = new Map<string, (e: unknown) => void>();
    globalThis.addEventListener = ((type: string, fn: (e: unknown) => void) => {
      listeners.set(type, fn);
    }) as unknown as typeof addEventListener;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    forwardConsoleToDevLog();
    console.error('err-1');
    listeners.get('error')?.({ message: 'uncaught-msg', filename: 'app.ts', lineno: 12 });
    listeners.get('unhandledrejection')?.({ reason: 'bad-promise' });

    expect(recentProblems().slice(-3)).toEqual([
      expect.stringContaining('error err-1'),
      expect.stringContaining('uncaught uncaught-msg app.ts:12'),
      expect.stringContaining('unhandled bad-promise'),
    ]);
  });
});
