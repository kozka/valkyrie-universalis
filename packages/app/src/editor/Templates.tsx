// The templates' tab: what most scenarios have, each with a small drawing, to add at a press or drop on the map
// (templates.ts makes them). One asks only what it cannot guess: its name, what a door shows, what opens it. Not in
// Valkyrie.
import { useState, type ReactNode } from 'react';
import { Game, Mathf, MonsterData, QuestData } from '@universalis/engine';
import { create } from 'zustand';
import { run } from '../ui/run.ts';
import { say, useEditor } from './editorState.ts';
import { Icon, typeIcon } from './Icon.tsx';
import { setLayout } from './layout.ts';
import { Pick } from './Pick.tsx';
import { edi, hasText } from './text.ts';
import { TEMPLATES, makeTemplate, monsterTypes, stemOf } from './templates.ts';
import { openEnds, showingEvents, templateGame, unshown, type Template, type TemplateOption } from './templates/parts.ts';

/** The kind of what is dragged from here to the map (EditorMap.tsx). */
export const TEMPLATE_DRAG = 'application/x-universalis-template';

interface Open {
  id: string | null;
  /** Where it was dropped; null, where the map is looking. */
  at: { x: number; y: number } | null;
}
const useOpen = create<Open>(() => ({ id: null, at: null }));
let dragged: string | null = null;

/** The template dragged was dropped there: its questions open, to be made there. */
export function dropTemplate(at: { x: number; y: number }): void {
  if (dragged === null) return;
  useOpen.setState({ id: dragged, at });
  setLayout({ rightTab: 'templates' });
}

/* The drawings: lines in the text's colour, what matters in the accent's */

const DRAWINGS: Record<string, ReactNode> = {
  PROLOGUE: (
    <>
      <rect className="fill" x="10" y="12" width="32" height="32" />
      <path d="M50 16h36M50 22h36M50 28h30M50 34h34" />
      <rect className="accent" x="57" y="39" width="22" height="7" />
    </>
  ),
  CUTSCENE: (
    <>
      <path className="fill" d="M6 42 28 18l14 14 12-9 36 19v8H6z" />
      <path d="M22 38h52M22 43h40" />
      <rect className="accent" x="37" y="47" width="22" height="6" />
    </>
  ),
  LETTER: (
    <>
      <path className="fill" d="M32 5h26l7 7v34H32z" />
      <path d="M38 16h16M38 22h21M38 28h21M38 34h14" />
      <rect className="accent" x="37" y="47" width="22" height="6" />
    </>
  ),
  EXPLORE: (
    <>
      <rect className="fill" x="8" y="10" width="36" height="36" />
      <path strokeDasharray="4 3" d="M52 10h36v36H52z" />
      <circle className="accent" cx="48" cy="28" r="8" />
      <path d="m45 28 3-4 3 4M48 24v8" />
    </>
  ),
  SEARCH: (
    <>
      <path className="fill" d="M10 26h40v18H10zM10 34h40M30 26v18" />
      <circle className="accent" cx="66" cy="22" r="10" />
      <path d="m73 29 9 10" />
    </>
  ),
  PERSON: (
    <>
      <circle className="fill" cx="26" cy="20" r="8" />
      <path className="fill" d="M10 46c0-10 7-15 16-15s16 5 16 15z" />
      <rect className="accent" x="50" y="10" width="36" height="8" />
      <rect className="accent" x="50" y="23" width="36" height="8" />
      <rect className="accent" x="50" y="36" width="36" height="8" />
    </>
  ),
  ENDINGS: (
    <>
      <path d="M20 28h16M36 28l16-14M36 28l16 14" />
      <circle className="fill" cx="16" cy="28" r="5" />
      <path className="accent" d="m62 6 2.6 5.4 6 .8-4.4 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z" />
      <path d="m56 36 12 12M68 36 56 48" />
    </>
  ),
  DOOR: (
    <>
      <rect className="fill" x="8" y="10" width="34" height="36" />
      <path strokeDasharray="4 3" d="M54 10h34v36H54z" />
      <rect className="door-yellow" x="44" y="17" width="8" height="22" />
    </>
  ),
  LOCKED_DOOR: (
    <>
      <rect className="fill" x="8" y="10" width="34" height="36" />
      <path strokeDasharray="4 3" d="M54 10h34v36H54z" />
      <rect className="door-red" x="44" y="17" width="8" height="22" />
      <rect className="accent" x="63" y="27" width="16" height="12" />
      <path d="M66 27v-4a5 5 0 0 1 10 0v4" />
    </>
  ),
  LOOT: (
    <>
      <path className="fill" d="M26 24h44v22H26z" />
      <path className="fill" d="M26 24c0-9 5-13 10-13h24c5 0 10 4 10 13z" />
      <rect className="accent" x="44" y="21" width="8" height="9" />
    </>
  ),
  BOSS: (
    <>
      <path className="fill" d="M32 24c0-10 7-17 16-17s16 7 16 17v12l-5-3-5 3-6-3-6 3-5-3-5 3z" />
      <circle className="accent" cx="42" cy="22" r="2.5" />
      <circle className="accent" cx="54" cy="22" r="2.5" />
      <path className="accent" d="M26 43h44v6H26z" />
    </>
  ),
  START_MOM: (
    <>
      <rect className="fill" x="14" y="8" width="44" height="40" />
      <circle className="accent" cx="28" cy="32" r="5" />
      <circle className="accent" cx="42" cy="32" r="5" />
      <path d="M68 28h18M79 21l7 7-7 7" />
    </>
  ),
  START_D2E: (
    <>
      <rect className="fill" x="10" y="16" width="28" height="28" />
      <rect className="fill" x="38" y="23" width="20" height="14" />
      <circle className="accent" cx="19" cy="25" r="4" />
      <circle className="accent" cx="29" cy="35" r="4" />
      <path d="M68 28h18M79 21l7 7-7 7" />
    </>
  ),
  START_DOOM: (
    <>
      <rect className="fill" x="10" y="14" width="46" height="30" />
      <circle className="accent" cx="25" cy="29" r="9" />
      <circle cx="25" cy="29" r="4" />
      <path d="M68 28h18M79 21l7 7-7 7" />
    </>
  ),
  PUZZLE_MOM: (
    <>
      <rect className="fill" x="26" y="6" width="44" height="44" />
      <path d="M41 6v44M55 6v44M26 21h44M26 35h44" />
      <rect className="accent" x="41" y="21" width="14" height="14" />
    </>
  ),
  MYTHOS: (
    <>
      <circle className="fill" cx="48" cy="28" r="21" />
      <path className="accent" d="M48 28V7a21 21 0 0 1 21 21z" />
      <path d="M48 28V13M48 28l10 7" />
    </>
  ),
  BOSS_MOM: (
    <>
      <path className="fill" d="M26 46c2-12-6-14-4-24 2-9 12-15 26-15s24 6 26 15c2 10-6 12-4 24-5 0-6-6-10-6s-4 7-12 7-8-7-12-7-5 6-10 6z" />
      <circle className="accent" cx="40" cy="24" r="3.5" />
      <circle className="accent" cx="56" cy="24" r="3.5" />
    </>
  ),
  VILLAGER: (
    <>
      <circle className="fill" cx="30" cy="18" r="8" />
      <path className="fill" d="M14 46c0-11 7-17 16-17s16 6 16 17z" />
      <path className="accent" d="M54 10h32v20H66l-7 7v-7h-5z" />
    </>
  ),
  GROUP: (
    <>
      <path d="M24 8v40M40 8v40M56 8v40M72 8v40M16 14h64M16 28h64M16 42h64" />
      <circle className="accent" cx="48" cy="21" r="6" />
      <circle className="fill" cx="32" cy="21" r="5" />
      <circle className="fill" cx="64" cy="21" r="5" />
      <circle className="fill" cx="48" cy="35" r="5" />
    </>
  ),
  SHOP: (
    <>
      <path className="accent" d="M20 8h56l6 13H14z" />
      <path className="fill" d="M20 21h56v26H20z" />
      <path d="M20 34h56M32 34v-7M48 34v-7M64 34v-7" />
    </>
  ),
  PORTAL: (
    <>
      <ellipse className="fill" cx="48" cy="28" rx="19" ry="23" />
      <ellipse className="accent" cx="48" cy="28" rx="11" ry="15" />
      <path d="M14 44l10-6M82 44l-10-6M14 12l10 6M82 12l-10 6" />
    </>
  ),
  CARD_DOOR: (
    <>
      <rect className="fill" x="8" y="10" width="34" height="36" />
      <rect className="door-yellow" x="44" y="17" width="8" height="22" />
      <rect className="accent" x="62" y="18" width="24" height="17" />
      <path d="M66 24h9M66 29h14" />
    </>
  ),
  MEDKIT: (
    <>
      <rect className="fill" x="24" y="14" width="48" height="32" />
      <path d="M40 14V8h16v6" />
      <path className="accent" d="M44 21h8v5h5v8h-5v5h-8v-5h-5v-8h5z" />
    </>
  ),
  WEAPON: (
    <>
      <path className="fill" d="M12 20h52v10H42l-4 6h-8l-2-6h-6l-4 14h-9l4-16z" />
      <path className="accent" d="M64 22h22v5H64z" />
    </>
  ),
  TELEPORTER: (
    <>
      <ellipse className="fill" cx="48" cy="42" rx="26" ry="8" />
      <ellipse className="accent" cx="48" cy="42" rx="14" ry="4" />
      <path d="M34 36V10M48 32V6M62 36V10" />
    </>
  ),
  CONSOLE: (
    <>
      <rect className="fill" x="24" y="8" width="48" height="28" />
      <path d="M30 16h20M30 22h28M18 47l6-11h48l6 11z" />
      <rect className="accent" x="54" y="26" width="12" height="5" />
    </>
  ),
  EXAMINE: (
    <>
      <rect className="fill" x="24" y="6" width="48" height="30" />
      <circle className="accent" cx="54" cy="20" r="8" />
      <path d="m60 26 7 7M30 44h36" />
    </>
  ),
  COVER: (
    <>
      <rect className="fill" x="10" y="5" width="76" height="46" />
      <path d="M28 15h40M34 21h28" />
      <rect className="accent" x="36" y="28" width="24" height="5" />
      <rect className="accent" x="36" y="36" width="24" height="5" />
      <rect className="accent" x="36" y="44" width="24" height="5" />
    </>
  ),
  DIARY: (
    <>
      <rect className="accent" x="16" y="6" width="18" height="8" />
      <rect className="fill" x="39" y="6" width="18" height="8" />
      <rect className="fill" x="62" y="6" width="18" height="8" />
      <rect className="fill" x="16" y="14" width="64" height="36" />
      <path d="M24 23h36M24 30h46M24 37h28" />
    </>
  ),
};

/** What an option starts with. */
function first(option: TemplateOption, monsters: { id: string; used: boolean }[]): string {
  if (option.kind === 'choice') return option.values[0]!;
  if (option.kind === 'toggle') return option.on ? '1' : '';
  if (option.kind === 'monsters' && !option.none) return (monsters.find((m) => !m.used) ?? monsters[0])?.id ?? '';
  if (option.kind === 'appears') return showingEvents().start;
  if (option.kind === 'follows') return '';
  return '';
}

/** A choice's words: the template's own, or, for a variable of the scenario, the key it stands for. */
function valueText(id: string, value: string): string {
  const key = `EDITOR_TEMPLATE_${id.toUpperCase()}_${value.toUpperCase().replaceAll('/', '_')}`;
  if (hasText(key)) return edi(key);
  return /^(llave|key)_/.test(value) ? edi('EDITOR_TEMPLATE_KEY_OF', value.substring(value.indexOf('_') + 1)) : value;
}

function Questions({ template }: { template: Template }) {
  useEditor((s) => s.revision);
  const at = useOpen((s) => s.at);
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [reveals, setReveals] = useState<string[]>([]);
  const game = Game.get();
  const components = game.currentQuest!.qd.components;
  const options = template.options();
  const monsters = options.some((o) => o.kind === 'monsters') ? monsterTypes() : [];
  const value = (option: TemplateOption): string => ('id' in option ? (chosen[option.id] ?? first(option, monsters)) : '');
  const set = (id: string, to: string) => setChosen({ ...chosen, [id]: to });
  const waiting = unshown();
  const stem = template.stem[game.currentLang === 'Spanish' ? 0 : 1];

  const add = () =>
    run(() => {
      const round = game.gameType.selectionRound();
      const camera = game.cc.position;
      const to = at ?? camera;
      const place = { x: round * Mathf.round(to.x / round), y: round * Mathf.round(to.y / round) };
      const opt = Object.fromEntries(options.flatMap((o) => ('id' in o ? [[o.id, value(o)]] : [])));
      const made = makeTemplate(template, name, opt, reveals.filter((r) => waiting.includes(r)), place);
      useOpen.setState({ id: null, at: null });
      say(edi('EDITOR_TEMPLATE_MADE', edi('EDITOR_TEMPLATE_' + template.id), made));
    });

  return (
    <form
      className="editor-template-form"
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
    >
      <label className="editor-template-field">
        <span>{edi('EDITOR_TEMPLATE_NAME')}</span>
        <input type="text" value={name} placeholder={stem} onChange={(e) => setName(e.target.value)} />
      </label>
      {name !== '' && stemOf(name) !== name && <p className="quiet">{edi('EDITOR_TEMPLATE_NAME_AS', stemOf(name) || stem)}</p>}
      {options.map((option) => {
        if (option.kind === 'toggle') {
          return (
            <label key={option.id} className="editor-check editor-template-check">
              <input type="checkbox" checked={value(option) === '1'} onChange={(e) => set(option.id, e.target.checked ? '1' : '')} />
              <span>{edi('EDITOR_TEMPLATE_' + option.id.toUpperCase())}</span>
            </label>
          );
        }
        if (option.kind === 'choice') {
          const label = edi('EDITOR_TEMPLATE_' + option.id.toUpperCase());
          return (
            <label key={option.id} className="editor-template-field">
              <span>{label}</span>
              <select aria-label={label} value={value(option)} onChange={(e) => set(option.id, e.target.value)}>
                {option.values.map((v) => (
                  <option key={v} value={v}>
                    {valueText(option.id, v)}
                  </option>
                ))}
              </select>
            </label>
          );
        }
        if (option.kind === 'appears') {
          // A screen without a token has nothing to show
          if (chosen['token'] === '') return null;
          const label = edi('EDITOR_TEMPLATE_APPEARS');
          return (
            <div key="appears" className="editor-template-field">
              <span>{label}</span>
              <Pick
                label={label}
                value={value(option)}
                choices={['', ...showingEvents().all].map((v) => ({ value: v, group: v === '' ? 'GENERAL' : 'Event' }))}
                labelOf={(v) => (v === '' ? edi('EDITOR_TEMPLATE_APPEARS_LATER') : v)}
                onPick={(v) => set('appears', v)}
              />
            </div>
          );
        }
        if (option.kind === 'follows') {
          const starts = chosen['start'] === '1' || (options.some((o) => 'id' in o && o.id === 'token') && chosen['token'] !== '');
          if (starts) return null;
          const label = edi('EDITOR_TEMPLATE_FOLLOWS');
          return (
            <div key="follows" className="editor-template-field">
              <span>{label}</span>
              <Pick
                label={label}
                value={value(option)}
                choices={['', ...openEnds()].map((v) => ({ value: v, group: v === '' ? 'GENERAL' : v.startsWith('Spawn') ? 'Spawn' : 'Event' }))}
                labelOf={(v) => (v === '' ? edi('EDITOR_TEMPLATE_FOLLOWS_LATER') : v)}
                onPick={(v) => set('follows', v)}
              />
            </div>
          );
        }
        if (option.kind === 'monsters') {
          const label = edi('EDITOR_TEMPLATE_' + option.id.toUpperCase());
          const groups = option.none ? [...components.values()].filter((c) => c instanceof QuestData.Spawn).map((c) => ({ value: c.sectionName, group: 'Spawn' })) : [];
          const names = new Map(monsters.map((m) => [m.id, m.name]));
          return (
            <div key={option.id} className="editor-template-field">
              <span>{label}</span>
              <Pick
                label={label}
                value={value(option)}
                choices={[...(option.none ? [{ value: '', group: 'GENERAL' }] : []), ...groups, ...monsters.map((m) => ({ value: m.id, group: MonsterData.type.toUpperCase() }))]}
                labelOf={(v) => (v === '' ? edi('EDITOR_TEMPLATE_NO_MONSTERS') : (names.get(v) ?? v))}
                onPick={(v) => set(option.id, v)}
              />
            </div>
          );
        }
        return (
          <fieldset key="reveals" className="editor-template-reveals">
            <legend>{edi('EDITOR_TEMPLATE_' + (option.label ?? 'REVEALS'))}</legend>
            {waiting.length === 0 && <p className="quiet">{edi(option.label === undefined ? 'EDITOR_TEMPLATE_REVEALS_NONE' : 'EDITOR_TEMPLATE_FIRST_TILES_NONE')}</p>}
            {waiting.map((piece) => (
              <label key={piece} className="editor-check editor-template-check">
                <input type="checkbox" checked={reveals.includes(piece)} onChange={(e) => setReveals(e.target.checked ? [...reveals, piece] : reveals.filter((r) => r !== piece))} />
                <Icon name={typeIcon(components.get(piece)!.typeDynamic)} />
                <span>{piece}</span>
              </label>
            ))}
          </fieldset>
        );
      })}
      {template.id === 'ENDINGS' && <p className="quiet">{edi('EDITOR_TEMPLATE_LINK')}</p>}
      {!['ENDINGS', 'ENDINGS_D2E', 'MYTHOS', 'SHOP', 'COVER', 'PROLOGUE', 'CUTSCENE'].includes(template.id) && chosen['token'] !== '' && <p className="quiet">{edi(at === null ? 'EDITOR_TEMPLATE_AT_CENTRE' : 'EDITOR_TEMPLATE_AT_DROP')}</p>}
      <button type="submit" className="editor-template-add">
        {edi('EDITOR_TEMPLATE_ADD')}
      </button>
    </form>
  );
}

export function TemplateList() {
  const open = useOpen();
  const game = templateGame();
  const mine = TEMPLATES.filter((t) => t.games.includes(game));
  return (
    <div className="editor-templates">
      <p className="quiet">{edi('EDITOR_TEMPLATES_ABOUT')}</p>
      {(['game', 'screens'] as const).map((group) => {
        const list = mine.filter((t) => t.group === group);
        if (list.length === 0) return null;
        return (
          <section key={group}>
            <h3>{edi(group === 'screens' ? 'EDITOR_TEMPLATES_SCREENS' : 'EDITOR_TEMPLATES_PIECES')}</h3>
            <ul>
              {list.map((template) => {
                const label = edi('EDITOR_TEMPLATE_' + template.id);
                const shown = open.id === template.id;
                return (
                  <li key={template.id} className={shown ? 'editor-template-open' : undefined}>
                    <button
                      type="button"
                      className="editor-template"
                      aria-expanded={shown}
                      draggable
                      onDragStart={(e) => {
                        dragged = template.id;
                        e.dataTransfer.setData(TEMPLATE_DRAG, template.id);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onDragEnd={() => {
                        dragged = null;
                      }}
                      onClick={() => useOpen.setState({ id: shown ? null : template.id, at: null })}
                    >
                      <svg className="editor-template-drawing" viewBox="0 0 96 56" aria-hidden="true">
                        {DRAWINGS[template.id] ?? DRAWINGS['ENDINGS']}
                      </svg>
                      <span>
                        <b>{label}</b>
                        <small>{edi(`EDITOR_TEMPLATE_${template.id}_ABOUT`)}</small>
                      </span>
                    </button>
                    {shown && <Questions template={template} />}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
