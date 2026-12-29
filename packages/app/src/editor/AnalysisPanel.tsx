// Not in Valkyrie (7 November 2026; Descent and DooM, 29 December): the analysis of a scenario, in a tab of the panel below. It plays
// it many times with made-up investigators, heroes or marines (analysis/), for each number of them it allows, and shows how
// long it lasts against what it says, where the actions go (walking, looking at what gives nothing, waiting, fighting,
// carrying a key across the house), the new things met round by round, how it ends, and advice; a component it names
// is selected with a press. A guide for the author: a table plays otherwise.
import { useState } from 'react';
import { Game, MonsterData, QuestData } from '@universalis/engine';
import { run } from '../ui/run.ts';
import { analyze, type Analysis, type HeroesFigures } from './analysis/analyze.ts';
import { KINDS, type Profile } from './analysis/simulate.ts';
import { isDoom } from './analysis/simulateDescent.ts';
import { useEditor } from './editorState.ts';
import { select } from './session.ts';
import { edi, hasText } from './text.ts';

const PROFILES: Profile[] = ['normal', 'curious', 'direct'];
const RUNS = [50, 100, 200];

/** The last analysis, kept while the editor is open, and the scenario it was made of. */
let kept: { folder: string; at: number; analysis: Analysis } | null = null;

type AnalysisGame = Analysis['game'];
type Say = (key: string, ...params: (string | number)[]) => string;

/** The analysis's texts in the words of the game: Descent and DooM have some of their own (_D2E), where %h and %H are what
 * their players play. */
function sayer(game: AnalysisGame): Say {
  if (game === 'MoM') return edi;
  const people = game === 'DooM' ? '_DOOM' : '_D2E';
  return (key, ...params) =>
    edi(hasText(key + '_D2E') ? key + '_D2E' : key, ...params)
      .replaceAll('%H', edi('ANALYSIS_HEROES' + people))
      .replaceAll('%h', edi('ANALYSIS_HERO' + people));
}

/** A monster as its name is read, or its component's where it has none. */
function monsterName(type: string): string {
  if (type === 'Peril') return edi('ANALYSIS_KNOCKED_PERIL');
  const custom = Game.get().currentQuest!.qd.components.get(type);
  const name = (custom instanceof QuestData.CustomMonster ? custom.monsterName : Game.get().cd.tryGet(MonsterData, type)?.name)?.translate() ?? '';
  return name === '' || /^\{|^CustomMonster/.test(name) ? type.replace(/^(Custom)?Monster/, '').replace(/_/g, ' ') : name;
}

const percent = (x: number) => `${Math.round(x * 100)} %`;

function Curve({ figures, say }: { figures: HeroesFigures; say: Say }) {
  const most = Math.max(1, ...figures.curve);
  const width = 24;
  const height = 80;
  return (
    <svg className="editor-analysis-curve" viewBox={`0 0 ${figures.curve.length * width + 8} ${height + 22}`} role="img" aria-label={say('ANALYSIS_CURVE', figures.heroes)}>
      {figures.curve.map((value, i) => {
        const h = Math.max(1, (value / most) * height);
        const dead = figures.deadRounds.includes(i + 1);
        return (
          <g key={i}>
            <rect x={4 + i * width} y={height - h} width={width - 6} height={h} className={dead ? 'dead' : undefined}>
              <title>{say('ANALYSIS_CURVE_BAR', i + 1, value.toFixed(1))}</title>
            </rect>
            <text x={4 + i * width + (width - 6) / 2} y={height + 15} textAnchor="middle">
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** A mean as the sheet shows it: a dot for none, one decimal otherwise. */
const dot = (x: number) => (x < 0.05 ? '·' : x.toFixed(1));

/** The pacing sheet: one row a round, what the games still playing met, and who had nothing to do. */
function Pace({ figures, say }: { figures: HeroesFigures; say: Say }) {
  return (
    <div className="editor-analysis-scroll">
      <table className="editor-analysis-table editor-analysis-pace">
        <thead>
          <tr>
            <th>{say('ANALYSIS_PACE_ROUND')}</th>
            <th>{say('ANALYSIS_PACE_PLAYING')}</th>
            {KINDS.map((k) => (
              <th key={k}>{say('ANALYSIS_KIND_' + k.toUpperCase())}</th>
            ))}
            <th>{say('ANALYSIS_PACE_NOTHING')}</th>
            <th>{say('ANALYSIS_PACE_MONSTERS')}</th>
          </tr>
        </thead>
        <tbody>
          {figures.pace.map((row) => (
            <tr key={row.round} className={figures.deadRounds.includes(row.round) ? 'dead' : undefined}>
              <td>{row.round}</td>
              <td>{percent(row.playing)}</td>
              {KINDS.map((k) => (
                <td key={k}>{dot(row.kinds[k])}</td>
              ))}
              <td className={row.idleHeroes >= figures.heroes / 2 ? 'warn' : undefined}>{dot(row.idleHeroes)}</td>
              <td>{dot(row.monsters)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Endings({ figures, say }: { figures: HeroesFigures; say: Say }) {
  const parts = figures.endEvents.slice(0, 3).map((e) => (
    <span key={e.name}>
      <button type="button" className="editor-link" onClick={() => run(() => select(e.name))}>
        {e.name}
      </button>{' '}
      {percent(e.runs / figures.runs)}
      {e.eliminated > 0 && <span className="quiet"> ({say('ANALYSIS_ENDING_ELIMINATED')})</span>}
    </span>
  ));
  const other = (['eliminated', 'stuck', 'rounds', 'quest-change'] as const).filter((k) => figures.endings[k] > 0 && !(k === 'eliminated' && figures.endEvents.length > 0));
  return (
    <span className="editor-analysis-endings">
      {parts}
      {other.map((k) => (
        <span key={k} className="quiet">
          {say('ANALYSIS_ENDING_' + k.toUpperCase().replace('-', '_'))} {percent(figures.endings[k] / figures.runs)}
        </span>
      ))}
    </span>
  );
}

/** Descent and DooM: the monsters that knock the heroes out, the worst first. */
function KnockedBy({ figures, say }: { figures: HeroesFigures; say: Say }) {
  const { knockouts, knockedBy } = figures.descent!;
  if (knockedBy.length === 0) return null;
  return (
    <p className="editor-analysis-knocked">
      {say('ANALYSIS_KNOCKED_BY', figures.heroes, knockouts.toFixed(1))}{' '}
      {knockedBy
        .slice(0, 5)
        .map((k) => `${monsterName(k.name)} ${percent(k.share)}`)
        .join(' · ')}
    </p>
  );
}

export function AnalysisPanel({ folder }: { folder: string }) {
  useEditor((s) => s.revision);
  const [profile, setProfile] = useState<Profile>('normal');
  const [runs, setRuns] = useState(100);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, redraw] = useState(0);
  const [shown, setShown] = useState<number | null>(null);
  const game = Game.get();
  const say = sayer(game.gameType.typeName() === 'MoM' ? 'MoM' : isDoom(game.currentQuest!.qd) ? 'DooM' : 'D2E');
  const mine = kept !== null && kept.folder === folder ? kept : null;
  const start = () => {
    setError(null);
    setProgress(0);
    void analyze(game.currentQuest!.qd, { profile, runs, progress: (done) => setProgress(done) })
      .then((analysis) => {
        kept = { folder, at: Date.now(), analysis };
        setShown(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => {
        setProgress(null);
        redraw((n) => n + 1);
      });
  };
  const figures = mine?.analysis.figures ?? [];
  const chosen = figures.find((f) => f.heroes === shown) ?? figures.at(Math.floor(figures.length / 2));
  return (
    <div className="editor-analysis">
      <div className="editor-analysis-tools">
        <button type="button" className="button primary" disabled={progress !== null} onClick={start}>
          {say(mine === null ? 'ANALYSIS_RUN' : 'ANALYSIS_AGAIN')}
        </button>
        <label>
          {say('ANALYSIS_PROFILE')}{' '}
          <select value={profile} onChange={(e) => setProfile(e.target.value as Profile)}>
            {PROFILES.map((p) => (
              <option key={p} value={p}>
                {say('ANALYSIS_PROFILE_' + p.toUpperCase())}
              </option>
            ))}
          </select>
        </label>
        <label>
          {say('ANALYSIS_RUNS')}{' '}
          <select value={runs} onChange={(e) => setRuns(Number(e.target.value))}>
            {RUNS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {progress !== null && <progress value={progress} max={1} aria-label={say('ANALYSIS_WORKING')} />}
        <span className="editor-analysis-note">{say('ANALYSIS_NOTE')}</span>
      </div>
      {error !== null && <p className="editor-analysis-error">{error}</p>}
      {mine === null && progress === null && <p className="editor-analysis-note">{say('ANALYSIS_EMPTY')}</p>}
      {mine !== null && (
        <>
          {mine.analysis.advice.length > 0 && (
            <section>
              <h3>{say('ANALYSIS_ADVICE')}</h3>
              <ul className="editor-analysis-advice">
                {mine.analysis.advice.map((a, i) => (
                  <li key={i} className={a.level}>
                    {say(a.key, ...a.params.map((p) => (a.key === 'ANALYSIS_KILLER' && typeof p === 'string' ? monsterName(p) : p)))}
                    {a.components.length > 0 && (
                      <span className="editor-analysis-components">
                        {a.components.slice(0, 12).map((c) => (
                          <button key={c} type="button" className="editor-link" onClick={() => run(() => select(c))}>
                            {c}
                          </button>
                        ))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            <h3>{say('ANALYSIS_FIGURES', mine.analysis.figures[0]?.runs ?? 0, say('ANALYSIS_PROFILE_' + mine.analysis.profile.toUpperCase()))}</h3>
            <table className="editor-analysis-table">
              <thead>
                <tr>
                  <th>{say('ANALYSIS_COL_HEROES')}</th>
                  <th>{say('ANALYSIS_COL_MINUTES')}</th>
                  <th>{say('ANALYSIS_COL_ROUNDS')}</th>
                  <th>{say('ANALYSIS_COL_WALKING')}</th>
                  <th>{say('ANALYSIS_COL_WASTED')}</th>
                  <th>{say('ANALYSIS_COL_IDLE')}</th>
                  <th>{say('ANALYSIS_COL_FIGHTING')}</th>
                  {mine.analysis.game !== 'MoM' && <th>{say('ANALYSIS_COL_KNOCKOUTS')}</th>}
                  <th>{say('ANALYSIS_COL_ENDS')}</th>
                </tr>
              </thead>
              <tbody>
                {figures.map((f) => (
                  <tr key={f.heroes} aria-selected={f === chosen} onClick={() => setShown(f.heroes)}>
                    <td>{f.heroes}</td>
                    <td>
                      {Math.round(f.estimate.likely)}{' '}
                      <span className="quiet">
                        ({Math.round(f.estimate.low)}–{Math.round(f.estimate.high)})
                      </span>
                    </td>
                    <td>{f.rounds}</td>
                    <td>{percent(f.walking)}</td>
                    <td>{percent(f.wasted)}</td>
                    <td>{percent(f.idle)}</td>
                    <td>{percent(f.fighting)}</td>
                    {f.descent !== undefined && <td>{f.descent.knockouts.toFixed(1)}</td>}
                    <td>
                      <Endings figures={f} say={say} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {mine.analysis.declared.max > 0 && <p className="editor-analysis-note">{say('ANALYSIS_DECLARED', mine.analysis.declared.min, mine.analysis.declared.max)}</p>}
            {chosen !== undefined && <p className="editor-analysis-note">{say('ANALYSIS_ESTIMATE_NOTE', Math.round(chosen.minutes.median))}</p>}
            {chosen?.descent !== undefined && <KnockedBy figures={chosen} say={say} />}
            {chosen?.descent !== undefined && <p className="editor-analysis-note">{say('ANALYSIS_LIMITS')}</p>}
          </section>
          {chosen !== undefined && chosen.curve.length > 0 && (
            <section>
              <h3>{say('ANALYSIS_CURVE', chosen.heroes)}</h3>
              <Curve figures={chosen} say={say} />
              <p className="editor-analysis-note">{say('ANALYSIS_CURVE_NOTE')}</p>
            </section>
          )}
          {chosen !== undefined && chosen.pace.length > 0 && (
            <section>
              <h3>{say('ANALYSIS_PACE', chosen.heroes)}</h3>
              <p className="editor-analysis-note">{say('ANALYSIS_BEATS', chosen.beats.mean.toFixed(1), chosen.beats.longest)}</p>
              <Pace figures={chosen} say={say} />
              <p className="editor-analysis-note">{say('ANALYSIS_PACE_NOTE')}</p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
