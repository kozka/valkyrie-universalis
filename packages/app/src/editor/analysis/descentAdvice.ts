// Not ported from Valkyrie (29 December 2026): what the editor's analysis tells of Descent and DooM alone, from the games
// simulateDescent.ts played: who knocks the heroes out, turns spent only walking, a boss that lasts too long, numbers of
// heroes the adventure treats very differently, and two faults of the script that only show while playing: a group that
// joins another and takes its own defeat's trigger with it, and a lost morale nothing answers. Pure: no DOM.
import type { Advice, HeroesFigures } from './analyze.ts';
import type { DescentRun } from './simulateDescent.ts';

export interface DescentFigures {
  /** Heroes knocked out in a game, on average. */
  knockouts: number;
  /** By which monsters, as a share of all of them, the worst first. */
  knockedBy: { name: string; share: number }[];
  /** Share of the turns that were nothing but steps. */
  marching: number;
  /** Share of the games where the morale was lost and nothing ended them. */
  noDefeat: number;
  /** Spawns that joined the group of another, whose name its defeat calls, in what share of the games. */
  joined: { spawn: string; into: string; share: number }[];
  /** The unique monster that stood longest, where one did: rounds, on average. */
  boss: { spawn: string; rounds: number } | null;
}

/** Counts by name, the most frequent first. */
function tally(entries: Iterable<[string, number]>): [string, number][] {
  const count = new Map<string, number>();
  for (const [name, n] of entries) count.set(name, (count.get(name) ?? 0) + n);
  return [...count].sort((a, b) => b[1] - a[1]);
}

export function descentFigures(runs: DescentRun[]): DescentFigures {
  const games = Math.max(1, runs.length);
  const sum = (f: (r: DescentRun) => number) => runs.reduce((s, r) => s + f(r), 0);
  const knockouts = sum((r) => r.knockouts);
  const joined = tally(runs.flatMap((r) => [...r.joined].map(([spawn, into]): [string, number] => [`${spawn} ${into}`, 1])));
  const bosses = runs.flatMap((r) => (r.boss === null ? [] : [r.boss]));
  const top = tally(bosses.map((b): [string, number] => [b.spawn, 1]))[0];
  const stood = bosses.filter((b) => b.spawn === top?.[0]);
  return {
    knockouts: knockouts / games,
    knockedBy: tally(runs.flatMap((r) => [...r.knockedBy])).map(([name, n]) => ({ name, share: n / Math.max(1, knockouts) })),
    marching: sum((r) => r.marched) / Math.max(1, sum((r) => r.turns)),
    noDefeat: sum((r) => (r.noDefeat ? 1 : 0)) / games,
    joined: joined.map(([names, n]) => ({ spawn: names.split(' ')[0]!, into: names.split(' ')[1]!, share: n / games })),
    boss: top === undefined ? null : { spawn: top[0], rounds: stood.reduce((s, b) => s + b.rounds, 0) / stood.length },
  };
}

const percent = (x: number) => Math.round(x * 100);

export function descentAdvice(figures: HeroesFigures[]): Advice[] {
  const out: Advice[] = [];
  const all = figures.flatMap((f) => (f.descent === undefined ? [] : [{ f, d: f.descent }]));
  if (all.length === 0) return out;
  const mean = (g: (d: DescentFigures) => number) => all.reduce((s, x) => s + g(x.d), 0) / all.length;

  if (mean((d) => d.noDefeat) > 0.02) out.push({ level: 'wrong', key: 'ANALYSIS_NO_DEFEAT', params: [percent(mean((d) => d.noDefeat))], components: [] });

  // One number of heroes for which nearly every game gets stuck, when the others do not
  const stuck = all.filter(({ f }) => f.endings.stuck > f.runs * 0.6);
  if (stuck.length > 0 && stuck.length < all.length) out.push({ level: 'wrong', key: 'ANALYSIS_STUCK_WITH', params: [stuck.map(({ f }) => f.heroes).join(', ')], components: [] });

  const joined = new Map<string, { into: string; share: number }>();
  for (const { d } of all) for (const j of d.joined) if (j.share > (joined.get(j.spawn)?.share ?? 0.05)) joined.set(j.spawn, j);
  for (const [spawn, { into, share }] of [...joined].sort((a, b) => b[1].share - a[1].share).slice(0, 4)) {
    out.push({ level: 'wrong', key: 'ANALYSIS_JOINED', params: [percent(share), spawn, into], components: [spawn, into] });
  }

  const lost = (f: HeroesFigures) => f.endings.eliminated / Math.max(1, f.runs);
  const hardest = all.reduce((a, b) => (lost(b.f) > lost(a.f) ? b : a)).f;
  const easiest = all.reduce((a, b) => (lost(b.f) < lost(a.f) ? b : a)).f;
  if (lost(hardest) - lost(easiest) > 0.4) out.push({ level: 'hint', key: 'ANALYSIS_UNEVEN', params: [hardest.heroes, percent(lost(hardest)), easiest.heroes, percent(lost(easiest))], components: [] });

  const falls = tally(all.flatMap(({ d }) => d.knockedBy.map((k): [string, number] => [k.name, k.share * d.knockouts])));
  const total = falls.reduce((s, [, n]) => s + n, 0);
  if (falls.length > 2 && falls[0]![0] !== 'Peril' && mean((d) => d.knockouts) >= 1 && falls[0]![1] > total * 0.5) {
    out.push({ level: 'hint', key: 'ANALYSIS_KILLER', params: [percent(falls[0]![1] / total), falls[0]![0]], components: falls[0]![0].startsWith('Custom') ? [falls[0]![0]] : [] });
  }
  if (mean((d) => d.knockouts) < 0.1) out.push({ level: 'hint', key: 'ANALYSIS_NO_DANGER', params: [mean((d) => d.knockouts).toFixed(1)], components: [] });

  const boss = all.map(({ f, d }) => ({ heroes: f.heroes, boss: d.boss })).sort((a, b) => (b.boss?.rounds ?? 0) - (a.boss?.rounds ?? 0))[0]!;
  if (boss.boss !== null && boss.boss.rounds >= 6) out.push({ level: 'hint', key: 'ANALYSIS_BOSS_LONG', params: [boss.heroes, boss.boss.spawn, Math.round(boss.boss.rounds)], components: [boss.boss.spawn] });

  if (mean((d) => d.marching) > 0.35) out.push({ level: 'hint', key: 'ANALYSIS_MARCHING', params: [percent(mean((d) => d.marching))], components: [] });
  return out;
}
