// The editor's lists to pick from: Valkyrie's selection windows as a drop-down with a search box, its choices under
// their groups in alphabetical order (alphabetical.ts). Typing leaves what holds every word typed, the arrows and Enter
// choose, and what a sound's list adds to each choice is a button to hear it. Not ported from Valkyrie.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { CommonStringKeys, StringKey, type EditorChoice } from '@universalis/engine';
import { val } from '../ui/text.ts';
import { alphabetical } from './alphabetical.ts';
import { Icon } from './Icon.tsx';
import { edi } from './text.ts';

/** How a choice reads: {NEW:Type} as Valkyrie's {New Type}, '' as {None}, the rest as it is. */
export function choiceLabel(value: string): string {
  if (value === '') return val('NONE');
  const made = /^\{NEW:(\w+)\}$/.exec(value);
  if (made !== null) return val('NEW_X', new StringKey('val', made[1]!.toUpperCase()));
  if (value === '{NEW}') return '{' + CommonStringKeys.NEW.translate() + '}';
  if (value === '{NUMBER}') return '{' + val('NUMBER') + '}';
  return value;
}

/** The heading of a group of choices: Valkyrie's word for it when it has one. */
function groupLabel(group: string): string {
  if (['GENERAL', 'Special', 'NEW', 'FFG', 'ADVENTURES', 'APPEARS'].includes(group)) return edi('EDITOR_GROUP_' + group.toUpperCase());
  return new StringKey('val', group.toUpperCase()).translate();
}

/** Lower case without accents, as the selection windows search. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

interface Shown {
  choice: EditorChoice;
  label: string;
}

/** The choices that hold every word of a search, under their groups, each in alphabetical order, but for a campaign's adventures, which are in theirs. */
function grouped(choices: EditorChoice[], labelOf: (value: string) => string, search: string): [string, Shown[]][] {
  const words = plain(search).split(/\s+/).filter((w) => w !== '');
  const groups = new Map<string, EditorChoice[]>();
  for (const c of choices) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
  return [...groups]
    .map(([group, list]): [string, Shown[]] => [
      group,
      (group === 'ADVENTURES' ? list : alphabetical(list, (c) => c.value, labelOf))
        .map((choice) => ({ choice, label: labelOf(choice.value) }))
        .filter(({ choice, label }) => {
          const text = plain(label + ' ' + choice.value);
          return words.every((w) => text.includes(w));
        }),
    ])
    .filter(([, list]) => list.length > 0);
}

/** Where the list opens: under its button, as wide at least, or over it where there is more room. */
function placeOf(anchor: HTMLElement): CSSProperties {
  const r = anchor.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - 8;
  const above = r.top - 8;
  const under = below >= 320 || below >= above;
  const width = Math.min(window.innerWidth - 8, Math.max(r.width, 260));
  return {
    left: Math.max(4, Math.min(r.left, window.innerWidth - width - 4)),
    width,
    maxHeight: Math.min(480, under ? below : above),
    ...(under ? { top: r.bottom + 2 } : { bottom: window.innerHeight - r.top + 2 }),
  };
}

interface ListProps {
  label: string;
  value: string | null;
  choices: EditorChoice[];
  labelOf: (value: string) => string;
  extra?: (value: string) => ReactNode;
  typed: string;
  anchor: HTMLElement;
  onPick: (value: string) => void;
  /** Closed without choosing; whether the button takes the focus back. */
  onClose: (focus: boolean) => void;
}

/** The list itself, open beside what opened it. */
export function PickList({ label, value, choices, labelOf, extra, typed, anchor, onPick, onClose }: ListProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState(typed);
  const [at, setAt] = useState<CSSProperties>(() => placeOf(anchor));
  const groups = useMemo(() => grouped(choices, labelOf, search), [choices, search]);
  const all = groups.flatMap(([, list]) => list);
  const [active, setActive] = useState(() => (typed !== '' ? 0 : Math.max(0, all.findIndex((s) => s.choice.value === value))));

  useLayoutEffect(() => {
    input.current?.focus({ preventScroll: true });
    setAt(placeOf(anchor));
  }, [anchor]);
  useLayoutEffect(() => {
    box.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [active, search]);
  useEffect(() => {
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose(false);
    };
    // The panel scrolled under it, or the window sized: it follows its button
    const follow = (e: Event) => {
      if (e.target instanceof Node && box.current?.contains(e.target)) return;
      const r = anchor.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) onClose(false);
      else setAt(placeOf(anchor));
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
    };
  });

  const key = (e: KeyboardEvent) => {
    const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 };
    const step = steps[e.key];
    if (step !== undefined) {
      e.preventDefault();
      setActive(Math.max(0, Math.min(all.length - 1, active + step)));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = all[active];
      if (chosen !== undefined) onPick(chosen.choice.value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose(true);
    } else if (e.key === 'Tab') {
      onClose(true);
      return;
    } else return;
    e.stopPropagation();
  };

  let i = -1;
  return (
    <div className="editor-pick-list" ref={box} style={at}>
      <label className="editor-search-box">
        <Icon name="search" />
        <input
          ref={input}
          type="search"
          className="editor-search"
          role="combobox"
          aria-expanded
          aria-controls={id}
          aria-activedescendant={all.length > 0 ? `${id}-${active}` : undefined}
          aria-label={edi('EDITOR_PICK_SEARCH', label)}
          placeholder={edi('EDITOR_PICK_TYPE')}
          autoComplete="off"
          spellCheck={false}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setActive(0);
          }}
          onKeyDown={key}
        />
      </label>
      {/* A press on the list leaves the focus in the search box */}
      <div className="editor-pick-choices" role="listbox" id={id} aria-label={label} onMouseDown={(e) => e.preventDefault()}>
        {all.length === 0 && <p className="quiet">{edi('EDITOR_NOTHING_FOUND')}</p>}
        {groups.map(([group, list]) => (
          <div key={group} role="group" aria-label={group === '' ? undefined : groupLabel(group)}>
            {group !== '' && (
              <div className="editor-pick-group" aria-hidden="true">
                {groupLabel(group)}
              </div>
            )}
            {list.map(({ choice, label: text }) => {
              i++;
              const n = i;
              return (
                <div key={choice.value} className="editor-pick-row" data-active={n === active ? '' : undefined} onPointerMove={() => n !== active && setActive(n)}>
                  <div
                    id={`${id}-${n}`}
                    role="option"
                    aria-selected={choice.value === value}
                    data-value={choice.value}
                    className={'editor-pick-option' + (choice.greyed === true ? ' editor-greyed' : '')}
                    onClick={() => onPick(choice.value)}
                  >
                    {text + (choice.greyed === true ? ' ·' : '')}
                  </div>
                  {choice.value !== '' && extra?.(choice.value)}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

interface PickProps {
  label: string;
  /** What is chosen now, or null for a list to add from. */
  value: string | null;
  choices: EditorChoice[];
  onPick: (value: string) => void;
  className?: string;
  labelOf?: (value: string) => string;
  /** What follows each choice, a button of its own (a sound's, to hear it). */
  extra?: (value: string) => ReactNode;
}

function PickButton({ label, value, choices, onPick, className, labelOf = choiceLabel, extra }: PickProps) {
  const button = useRef<HTMLButtonElement>(null);
  // What was typed on the button to open it, which the search begins with
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open !== null}
        aria-label={label}
        data-value={value ?? ''}
        title={value === null ? undefined : labelOf(value)}
        className={'editor-pick ' + (className ?? '')}
        onClick={() => setOpen(open === null ? '' : null)}
        onKeyDown={(e) => {
          const typed = e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey;
          if (!typed && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          e.stopPropagation();
          setOpen(typed ? e.key : '');
        }}
      >
        <span>{value === null ? '+ ' + label : labelOf(value)}</span>
        <Icon name="chevron" />
      </button>
      {open !== null && button.current !== null && (
        <PickList
          label={label}
          value={value}
          choices={choices}
          labelOf={labelOf}
          extra={extra}
          typed={open}
          anchor={button.current}
          onPick={(v) => {
            setOpen(null);
            button.current?.focus({ preventScroll: true });
            if (v !== value) onPick(v);
          }}
          onClose={(focus) => {
            setOpen(null);
            if (focus) button.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
}

/** A selection window as a list to pick from, which shows what is chosen now. */
export function Pick(props: PickProps & { value: string }) {
  return <PickButton {...props} />;
}

/** A list to pick a new one from: it shows what it adds, and goes on so after each pick. */
export function AddPick({ choices, className, ...props }: Omit<PickProps, 'value'>) {
  return <PickButton {...props} value={null} choices={choices.filter((c) => c.value !== '')} className={'editor-add ' + (className ?? '')} />;
}
