// Igor, the castle's butler (Halloween 2026): a portrait at the bottom right of Mansions' main menu that, pressed,
// talks with the player. He tells the news (news.json), and recommends three adventures after at most three
// questions (recommend.ts), from the scenario guide (guide/guide.ts) and leaving out what the player has played. His
// words are fixed lines picked at random (lines.ts): no AI yet. A trial, to be kept or not (kozka, 23 October 2026).
// In Descent the window is Gorm's (hosts.ts), who also dozes off and has a mug to press (January 2027).
// Not in Valkyrie.
import { useEffect, useRef, useState } from 'react';
import { Game } from '@universalis/engine';
import { guideScenarios, guideText, hasGuide, type GuideScenario } from '../guide/guide.ts';
import { marksOf } from '../ui/marks.ts';
import { RemotePicture } from '../ui/Picture.tsx';
import { uni } from '../ui/text.ts';
import { spoken } from './gorm/lines.ts';
import { hostOfGame, type Host, type NewsItem } from './hosts.ts';
import type { IgorLines } from './lines.ts';
import { nextQuestion, reasons, recommend, type Answers, type Player, type QuestionId } from './recommend.ts';
import './igor.css';

/** Today, as the news' dates are written. */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The news shown today, the newest first. */
function activeNews(host: Host): NewsItem[] {
  const now = today();
  return host.news.filter((n) => n.from <= now && now <= n.until).sort((a, b) => b.from.localeCompare(a.from));
}

/** The news the player has seen, kept in config.ini so that the host does not greet with them twice. */
function seenNews(host: Host): Set<string> {
  return new Set((Game.game?.config.data.get('Universalis', host.seenKey) ?? '').split(';').filter((id) => id !== ''));
}

function markSeen(host: Host, id: string): void {
  const seen = seenNews(host);
  if (seen.has(id)) return;
  seen.add(id);
  const game = Game.get();
  game.config.data.add('Universalis', host.seenKey, [...seen].join(';'));
  game.config.save();
}

/** Whether it is Halloween's season, when Igor says so. */
function halloween(): boolean {
  const d = new Date();
  return (d.getMonth() === 9 && d.getDate() >= 20) || (d.getMonth() === 10 && d.getDate() <= 2);
}

/** One of the lines, at random, never the one said just before when there is another. */
let lastSaid = '';
function pick(lines: readonly string[]): string {
  const choices = lines.length > 1 ? lines.filter((l) => l !== lastSaid) : lines;
  lastSaid = choices[Math.floor(Math.random() * choices.length)] ?? '';
  return lastSaid;
}

function player(host: Host): Player {
  const game = Game.get();
  return {
    played: (key) => marksOf(key).has('played'),
    packs: new Set([host.basePack, ...game.config.getPacks(game.gameType.typeName())]),
    lang: game.currentLang,
  };
}

/** A line of the conversation, with the picture that goes with it, if it has one. */
interface Said {
  text: string;
  face?: string;
  /** Said on the side: at his mug, asleep or waking. The next one takes its place. */
  aside?: boolean;
}

/** How long Gorm leaves a line before the next, to read it. */
const readingTime = (text: string) => Math.min(3200, 900 + text.length * 32);
/** How long without an answer until he falls asleep. */
const DOZE_MS = 40_000;
/** How often he says one of his rare lines. */
const RARE = 0.12;

/** What Igor waits for now: the player's choice among these. */
type Step =
  | { kind: 'offer'; withNews: boolean; want: string; leave: string }
  | { kind: 'news'; item: NewsItem; leave: string }
  | { kind: 'ask'; question: QuestionId }
  | { kind: 'results'; picks: GuideScenario[] }
  | { kind: 'shown'; scenario: GuideScenario }
  | { kind: 'bye' };

/** An adventure Igor offers, with why it suits and the way to it. */
function Adventure({ scenario, answers, lines, lang, go }: { scenario: GuideScenario; answers: Answers; lines: IgorLines; lang: string; go: () => void }) {
  const { store } = scenario;
  const name = guideText(store.names, lang);
  const [least, most] = store.authorLength;
  // In hours, from the middle of the author's range, which Descent's authors give wide
  const written = lines.why.hours !== undefined && least !== null && most !== null ? (least + most) / 2 : (most ?? least);
  const minutes = store.plays >= 10 && store.realLength ? store.realLength : written;
  const inHours = lines.why.hours !== undefined && minutes !== null && minutes >= 150;
  const why = [
    lines.why.players.replace('{0}', store.players[0] === store.players[1] ? String(store.players[0]) : `${store.players[0]}–${store.players[1]}`),
    ...(minutes ? [inHours ? lines.why.hours!.replace('{0}', String(Math.round(minutes / 60))) : lines.why.minutes.replace('{0}', String(Math.round(minutes / 5) * 5))] : []),
    ...reasons(scenario, answers).flatMap((tag) => (lines.why.tags[tag] ? [lines.why.tags[tag]!] : [])),
  ];
  return (
    <article className="igor-adventure">
      <span className="igor-adventure-cover">
        {store.image !== '' && store.url !== '' && <RemotePicture url={store.url + store.image} name={name} decorative />}
      </span>
      <span className="igor-adventure-text">
        <span className="igor-adventure-name">
          {name}
          {scenario.tags.has('adult') && (
            <span className="adult-badge" role="img" aria-label={uni('ADULT_CONTENT')} title={uni('ADULT_CONTENT')}>
              +18
            </span>
          )}
        </span>
        <span className="igor-adventure-synopsis">{guideText(scenario.judged.pitch ?? store.synopsis, lang)}</span>
        <span className="igor-adventure-why">{why.join(' · ')}</span>
        <button type="button" className="button primary igor-go" onClick={go}>
          {lines.goThere}
        </button>
      </span>
    </article>
  );
}

function IgorDialog({ host, close, go }: { host: Host; close: () => void; go: (key: string) => void }) {
  const lang = Game.get().currentLang;
  const lines = host.lines(lang);
  const { rules, moments } = host;
  const all = useRef(guideScenarios()).current;
  const news = activeNews(host);
  // The player's words for the offer, picked once for the step, so that the buttons do not change as they are drawn
  const offer = (withNews: boolean): Step => ({ kind: 'offer', withNews, want: pick(lines.wantAdventure), leave: pick(lines.wantNothing) });
  // The greeting, made once as the window opens (not in an effect, which React runs twice in development): his
  // welcome, a word on the season and on nothing, then the news not seen yet, or his offer
  const [opening] = useState(() => {
    const words = [pick(lines.greetings), ...(halloween() ? [pick(lines.halloween)] : []), pick(lines.rare !== undefined && Math.random() < RARE ? lines.rare : lines.smallTalk)];
    const fresh = news.find((n) => !seenNews(host).has(n.id));
    if (fresh !== undefined) {
      return {
        said: [...words, pick(lines.newsIntro).replace('{0}', guideText(fresh.text, lang))],
        step: { kind: 'news', item: fresh, leave: pick(lines.wantNothing) } as Step,
        face: moments.news,
      };
    }
    return { said: [...words, pick(lines.offer)], step: offer(news.length > 0), face: moments.greet };
  });
  const [said, setSaid] = useState<Said[]>(() => opening.said.map(spoken));
  // How many of his lines show: all of Igor's; Gorm's, one after another
  const [shown, setShown] = useState(host.lively ? 1 : Infinity);
  const [step, setStep] = useState<Step>(opening.step);
  const [answers, setAnswers] = useState<Answers>({});
  const [face, setFace] = useState(opening.face);
  const [asleep, setAsleep] = useState(false);
  const jugs = useRef(0);
  const log = useRef<HTMLDivElement>(null);

  const say = (...texts: string[]) => setSaid((now) => [...now, ...texts.map(spoken)]);
  // The conversations are short: an answer clears what was said, and Igor's reply is all that shows (kozka, 23
  // October 2026). The player's words stay on their button
  const reply = (_text: string) => {
    setSaid([]);
    setShown(host.lively ? 1 : Infinity);
    setAsleep(false);
  };
  // A word on the side, after what he had said, which shows whole
  const aside = (line: string) => {
    setSaid((now) => [...now.filter((s) => s.aside !== true), { ...spoken(line), aside: true }]);
    setShown(Infinity);
  };

  useEffect(() => {
    if (shown >= said.length) return;
    const timer = setTimeout(() => setShown((n) => n + 1), readingTime(said[shown - 1]!.text));
    return () => clearTimeout(timer);
  }, [said, shown]);

  useEffect(() => {
    if (!host.lively) return;
    // The pictures ready, so that none is late to its line
    for (const url of Object.values(host.faces)) new Image().src = url;
  }, [host]);

  // Nobody answers: Gorm falls asleep, until something is pressed
  useEffect(() => {
    if (lines.asleep === undefined || asleep || step.kind === 'bye') return;
    const timer = setTimeout(() => {
      setAsleep(true);
      aside(pick(lines.asleep!));
    }, DOZE_MS);
    return () => clearTimeout(timer);
  }, [said, step, asleep]);

  const wake = () => {
    if (!asleep) return false;
    setAsleep(false);
    aside(pick(lines.awake!));
    return true;
  };

  const pressJug = () => {
    if (wake()) return;
    const n = jugs.current++;
    aside(n < lines.jug!.length ? lines.jug![n]! : pick(lines.jugEmpty!));
  };

  // A new reply starts at the top
  useEffect(() => {
    log.current?.scrollTo({ top: 0 });
  }, [step]);

  const ask = (given: Answers) => {
    const question = nextQuestion(all, given, player(host), Math.random, rules);
    if (question === null) {
      const picks = recommend(all, given, player(host), 3, Math.random, rules);
      say(pick(picks.length === 0 ? lines.resultsNone : picks.length < 3 ? lines.resultsFew : lines.results));
      setFace(moments.results);
      setStep({ kind: 'results', picks });
      return;
    }
    say(pick(lines.questions[question].ask));
    setFace(moments.ask);
    setStep({ kind: 'ask', question });
  };

  const startQuestions = (text: string) => {
    reply(text);
    setAnswers({});
    say(pick(lines.beforeQuestions));
    ask({});
  };

  const answer = (question: QuestionId, option: string) => {
    reply(lines.questions[question].options[option]!);
    const ack = lines.acks[`${question}:${option}`];
    say(pick(ack !== undefined && Math.random() < 0.7 ? ack : lines.acks.any!));
    const given = { ...answers, [question]: option };
    setAnswers(given);
    ask(given);
  };

  const showNews = (item: NewsItem) => {
    markSeen(host, item.id);
    const scenario = item.scenario === undefined ? null : guideScenarios().find((s) => s.key === item.scenario) ?? null;
    if (scenario === null) {
      say(pick(lines.offer));
      setStep(offer(false));
      return;
    }
    setFace(moments.results);
    setStep({ kind: 'shown', scenario });
  };

  const goodbye = (text: string) => {
    reply(text);
    say(pick(lines.farewell));
    setFace(moments.bye);
    setStep({ kind: 'bye' });
  };

  const choices: { text: string; act: () => void }[] = [];
  if (step.kind === 'offer') {
    const want = step.want;
    choices.push({ text: want, act: () => startQuestions(want) });
    if (step.withNews) {
      choices.push({
        text: lines.wantNews,
        act: () => {
          reply(lines.wantNews);
          const item = news[0]!;
          say(guideText(item.text, lang));
          showNews(item);
        },
      });
    }
  } else if (step.kind === 'news') {
    choices.push({ text: lines.newsMore, act: () => (reply(lines.newsMore), showNews(step.item)) });
    choices.push({ text: lines.newsOther, act: () => (markSeen(host, step.item.id), startQuestions(lines.newsOther)) });
  } else if (step.kind === 'ask') {
    for (const option of rules.options[step.question]) {
      choices.push({ text: lines.questions[step.question].options[option]!, act: () => answer(step.question, option) });
    }
  } else if (step.kind === 'results' || step.kind === 'shown') {
    choices.push({ text: lines.askAgain, act: () => startQuestions(lines.askAgain) });
  }
  if (step.kind !== 'bye' && step.kind !== 'ask') {
    const leave = step.kind === 'results' || step.kind === 'shown' ? lines.thanks : step.leave;
    choices.push({ text: leave, act: () => goodbye(leave) });
  }

  const visible = said.slice(0, shown);
  const now = visible.findLast((line) => line.face !== undefined)?.face ?? face;
  const picture = <img key={now} src={host.faces[now]} alt="" draggable={false} />;

  return (
    <div className="igor-layer" onKeyDown={(e) => e.key === 'Escape' && close()} onClick={(e) => e.target === e.currentTarget && close()}>
      <section className="igor-window" data-host={host.id} role="dialog" aria-modal="true" aria-labelledby="igor-title">
        {lines.jug === undefined ? (
          <figure className="igor-portrait" aria-hidden="true">
            {picture}
          </figure>
        ) : (
          <button type="button" className="igor-portrait" data-face={now} aria-label={lines.jugLabel} onClick={pressJug}>
            {picture}
          </button>
        )}
        <div className="igor-talk" onPointerDown={wake}>
          <h2 id="igor-title">{host.name}</h2>
          <div className="igor-log" ref={log} aria-live="polite">
            {visible.map((line, i) => (
              <p key={i} className="igor-line">
                {line.text}
              </p>
            ))}
            {step.kind === 'results' &&
              step.picks.map((s) => <Adventure key={s.key} scenario={s} answers={answers} lines={lines} lang={lang} go={() => go(s.key)} />)}
            {step.kind === 'shown' && <Adventure scenario={step.scenario} answers={{}} lines={lines} lang={lang} go={() => go(step.scenario.key)} />}
          </div>
          <div className="igor-choices">
            {choices.map((c) => (
              <button key={c.text} type="button" className="igor-choice" onClick={c.act}>
                {c.text}
              </button>
            ))}
            {step.kind === 'bye' && (
              <button type="button" className="igor-choice" autoFocus onClick={close}>
                {lines.close}
              </button>
            )}
          </div>
        </div>
        <button type="button" className="igor-close" aria-label={lines.close} onClick={close}>
          ×
        </button>
      </section>
    </div>
  );
}

/**
 * Igor's portrait, or Gorm's, at the bottom right, which opens his window; only where there is a guide (not DooM). go: what the
 * menu does to take the player to an adventure (the list, which then opens it).
 */
export function IgorButton({ go }: { go: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!hasGuide()) return null;
  const host = hostOfGame();
  const waiting = activeNews(host).some((n) => !seenNews(host).has(n.id));
  return (
    <>
      <button type="button" className="igor-button" data-news={waiting ? '' : undefined} aria-label={uni(host.open)} title={uni(host.open)} onClick={() => setOpen(true)}>
        <img src={host.button} alt="" draggable={false} />
        <span className="igor-button-name">{host.name}</span>
      </button>
      {open && (
        <IgorDialog
          host={host}
          close={() => setOpen(false)}
          go={(key) => {
            setOpen(false);
            go(key);
          }}
        />
      )}
    </>
  );
}
