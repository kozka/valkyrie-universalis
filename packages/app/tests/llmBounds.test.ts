import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '@universalis/engine';

vi.mock('../src/board/perspective.ts', () => ({}));

vi.mock('../src/ui/pcmPlayer.ts', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    PcmPlayer: class {
      stop = new AbortController();
      stopped = false;
      any = true;
      first = 1;
      push(): void {}
      halt(): void { this.stopped = true; }
      async ended(): Promise<void> {}
    },
  };
});

describe('LLM integration bounds (UMM)', () => {
  const prevFetch = globalThis.fetch;
  const prevGame = Game.game;

  afterEach(() => {
    globalThis.fetch = prevFetch;
    Game.game = prevGame;
  });

  it('translator.translate bounds max_tokens and freeModels sets a timeout signal', async () => {
    const translatorPath = '../src/host/translator.ts';
    const { freeModels, setTranslateKey, translate } = (await import(translatorPath)) as {
      freeModels: () => Promise<string[]>;
      setTranslateKey: (k: string) => void;
      translate: (texts: readonly string[]) => Promise<string[]>;
    };

    const calls: { url: string; init?: RequestInit }[] = [];
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      calls.push({ url: u, init });
      if (u.includes('/models')) {
        return new Response(JSON.stringify({ data: [{ id: 'deepseek/free', pricing: { prompt: '0', completion: '0' } }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(['Hola']) } }] }), { status: 200 });
    }) as typeof fetch;

    Game.game = {
      currentLang: 'Spanish',
      currentQuest: { qd: { quest: { defaultLanguage: 'English' } } },
      config: { data: { get: () => '', add: () => {} } },
    } as never;
    setTranslateKey('sk-test');
    const out = await translate(['Hello']);
    expect(out).toEqual(['Hola']);

    const reqBody = JSON.parse(String(calls[0]!.init!.body)) as { max_tokens?: number; temperature?: number };
    expect(reqBody.max_tokens).toBeGreaterThan(0);
    expect(reqBody.temperature).toBe(0.2);

    const models = await freeModels();
    expect(models).toEqual(['deepseek/free']);
    expect(calls[1]!.init?.signal).toBeInstanceOf(AbortSignal);
    setTranslateKey('');
  });

  it('geminiSpeak attaches a bounded AbortSignal to fetch', async () => {
    const geminiPath = '../src/ui/geminiSpeech.ts';
    const { geminiSpeak, setGeminiKey } = (await import(geminiPath)) as {
      geminiSpeak: (text: string) => Promise<void>;
      setGeminiKey: (k: string) => void;
    };

    let seenSignal: AbortSignal | null | undefined;
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      seenSignal = init?.signal;
      const sse = 'data: {"candidates":[{"content":{"parts":[{"inlineData":{"data":"AAAA"}}]}}]}\n\n';
      return new Response(sse, { status: 200 });
    }) as typeof fetch;

    setGeminiKey('gm-test');
    await geminiSpeak('Hello investigator');
    expect(seenSignal).toBeInstanceOf(AbortSignal);
    setGeminiKey('');
  });
});
