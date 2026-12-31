// Reads a text aloud with the voices of the television's browser, when it has them. LG's lists none; Samsung's has the
// functions, but pages that use them have closed (developer.tizen.org/node/33711), so it is not tried. Not in Valkyrie.

export class Reader {
  private readonly tell: (id: number, state: 'started' | 'ended' | 'failed') => void;
  private readonly speech = 'speechSynthesis' in window && !/Tizen/i.test(navigator.userAgent) ? window.speechSynthesis : null;
  /** What it reads: Chrome forgets an utterance nobody holds. */
  private held: SpeechSynthesisUtterance[] = [];

  constructor(tell: (id: number, state: 'started' | 'ended' | 'failed') => void) {
    this.tell = tell;
    // Some browsers only load them once asked
    this.languages();
  }

  /** The languages it has voices for. */
  languages(): string[] {
    return [...new Set((this.speech?.getVoices() ?? []).map(languageOf))];
  }

  read(id: number, code: string, parts: string[]): void {
    this.stop();
    const { speech } = this;
    const voices = speech?.getVoices().filter((v) => languageOf(v) === code) ?? [];
    const voice = voices.find((v) => /natural|neural|enhanced|premium/i.test(v.name)) ?? voices.find((v) => v.default) ?? voices[0];
    if (speech === null || voice === undefined || parts.length === 0) {
      this.tell(id, 'failed');
      return;
    }
    const mine = parts.map((part) => new SpeechSynthesisUtterance(part));
    this.held = mine;
    const tell = (state: 'started' | 'ended' | 'failed') => {
      if (this.held !== mine) return;
      if (state !== 'started') this.held = [];
      this.tell(id, state);
    };
    for (const utterance of mine) {
      utterance.lang = voice.lang;
      utterance.voice = voice;
      utterance.onerror = () => {
        tell('failed');
        speech.cancel();
      };
    }
    mine[0]!.onstart = () => tell('started');
    mine[mine.length - 1]!.onend = () => tell('ended');
    // Chrome drops what comes right after cancel()
    setTimeout(() => {
      if (this.held === mine) for (const utterance of mine) speech.speak(utterance);
    }, 150);
  }

  stop(): void {
    if (this.held.length === 0) return;
    this.held = [];
    this.speech?.cancel();
  }
}

function languageOf(voice: SpeechSynthesisVoice): string {
  return voice.lang.toLowerCase().split(/[-_]/)[0]!;
}
