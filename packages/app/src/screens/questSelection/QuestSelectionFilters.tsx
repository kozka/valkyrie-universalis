// Split from QuestSelectionScreen.tsx (Apache-2.0)
import { useState, type ReactNode } from 'react';
import { CommonStringKeys, Game, StringKey, boolToString } from '@universalis/engine';
import { CATEGORIES, hasGuide, type GuideTag } from '../../guide/guide.ts';
import {
  DOWNLOAD_FILTERS,
  MARK_FILTERS,
  PLAYED_FILTERS,
  categoriesFilter,
  downloadFilter,
  markFilter,
  playedFilter,
  playersFilter,
  setCategoriesFilter,
  setDownloadFilter,
  setMarkFilter,
  setPlayedFilter,
  setPlayersFilter,
  type DownloadFilter,
  type MarkFilter,
  type PlayedFilter,
} from '../../ui/marks.ts';
import { run } from '../../ui/run.ts';
import { update } from '../../ui/store.ts';
import { uni, val } from '../../ui/text.ts';
import { newScreens } from '../../themes/themes.ts';
import {
  LANGS,
  LANGUAGE_CODES,
  missingExpansionsHidden,
  online,
  selectedLangs,
  setFilterLang,
  setFilterMissingExpansions,
} from './questSelectionModel.ts';

export const CATEGORY_TEXT: Partial<Record<GuideTag, string>> = {
  beginners: 'CATEGORY_BEGINNERS',
  short: 'CATEGORY_SHORT',
  narrative: 'CATEGORY_NARRATIVE',
  combat: 'CATEGORY_COMBAT',
  campaign: 'CATEGORY_CAMPAIGN',
  replayable: 'CATEGORY_REPLAYABLE',
};

/**
 * Not in Valkyrie: the filters that leave scenarios out now, in words, so that the list says plainly that it is
 * filtered and by what (a player who forgot a filter thought scenarios were missing, 23 October 2026).
 */
export function activeFilters(search: string): string[] {
  const labels: string[] = [];
  if (search !== '') labels.push(uni('FILTER_SEARCH_ON', search));
  const langs = selectedLangs();
  const defaults = LANGS.filter((lang) => lang !== 'Japanese');
  if (langs.size !== defaults.length || defaults.some((lang) => !langs.has(lang))) {
    labels.push(uni('FILTER_LANGS_ON', LANGS.filter((lang) => langs.has(lang)).map((lang) => LANGUAGE_CODES[lang]).join(' ')));
  }
  if (missingExpansionsHidden()) labels.push(uni('FILTER_EXPANSIONS_ON'));
  const players = playersFilter();
  if (players !== null) labels.push(uni('FILTER_PLAYERS_ON', players));
  if (playedFilter() !== 'all') labels.push(uni(PLAYED_FILTER_TEXT[playedFilter()]));
  if (online() && downloadFilter() !== 'all') labels.push(uni(DOWNLOAD_FILTER_TEXT[downloadFilter()]));
  if (markFilter() !== 'all') labels.push(uni(MARK_FILTER_TEXT[markFilter()]));
  if (hasGuide()) for (const category of categoriesFilter()) labels.push(uni(CATEGORY_TEXT[category]!));
  return labels;
}

/** Not in Valkyrie: every filter back to how a new player finds it (the languages to Valkyrie's default). */
export function clearFilters(): void {
  const game = Game.get();
  game.config.data.remove('UserConfig', 'filterLangs');
  game.config.data.add('UserConfig', 'filterMissingExpansions', boolToString(false));
  game.config.save();
  setPlayedFilter('all');
  setMarkFilter('all');
  setDownloadFilter('all');
  setPlayersFilter(null);
  setCategoriesFilter(new Set());
}

/** Not in Valkyrie: Igor (igor/Igor.tsx) asks the list to open a scenario once it is drawn: its identifier. */
let openWhenListed: string | null = null;


const PLAYED_FILTER_TEXT: Record<PlayedFilter, string> = { all: 'FILTER_ALL', played: 'FILTER_PLAYED_ONLY', unplayed: 'FILTER_UNPLAYED' };
const MARK_FILTER_TEXT: Record<MarkFilter, string> = { all: 'FILTER_ALL', favorite: 'FILTER_FAVORITES', pending: 'FILTER_PENDING' };
const DOWNLOAD_FILTER_TEXT: Record<DownloadFilter, string> = { all: 'FILTER_ALL', downloaded: 'FILTER_DOWNLOADED_ONLY', notDownloaded: 'FILTER_NOT_DOWNLOADED' };

/** The investigators' icon, as the list's facts show it (themes/universalis/scenarios.css, data-fact heroes). */
function PlayersIcon() {
  return (
    <svg className="filter-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM1 21c0-4.2 3.6-7 8-7s8 2.8 8 7zm17.2 0c0-2.1-.7-3.9-1.9-5.3 3.4.3 6.7 2.4 6.7 5.3z" />
    </svg>
  );
}

/** Not in Valkyrie: a choice of the filter window about the player's marks, saved at once as Valkyrie's are. */
function FilterChoice<T extends string>({ id, title, icon, choices, chosen, text, choose }: { id: string; title: string; icon?: ReactNode; choices: readonly T[]; chosen: T; text: (value: T) => string; choose: (value: T) => void }) {
  return (
    <div className="filter-choice">
      <p id={id}>
        {icon}
        {title}
      </p>
      <div className="filter-options" role="radiogroup" aria-labelledby={id}>
        {choices.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === chosen} className="filter-option" onClick={() => run(() => choose(c))}>
            {text(c)}
          </button>
        ))}
      </div>
    </div>
  );
}

// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.FilterPopup and DrawFlags
export function FilterPopup({ close }: { close: () => void }) {
  // Each choice is saved at once, as in Valkyrie; the list behind is drawn again with OK
  const [, redraw] = useState(0);
  const langs = selectedLangs();
  const hidden = missingExpansionsHidden();
  // Not in Valkyrie: from one investigator to as many as the game takes (Mansions 10, Descent 4)
  const players = ['all', ...Array.from({ length: Game.get().gameType.maxHeroes() }, (_, i) => String(i + 1))];
  const categories = categoriesFilter();
  return (
    <div className="window-layer filter-layer">
      <section className="window panel filter-popup" role="dialog" aria-modal="true" aria-labelledby="filter-title">
        <h2 id="filter-title">{val('FILTER_TITLE')}</h2>
        <p id="filter-langs">{val('FILTER_SELECT_LANG')}</p>
        {/* Valkyrie's flags, as language codes, darkened when not chosen */}
        <div className="filter-langs" role="group" aria-labelledby="filter-langs">
          {LANGS.map((lang) => (
            <button
              key={lang}
              type="button"
              className="filter-lang"
              aria-pressed={langs.has(lang)}
              title={lang}
              onClick={() =>
                run(() => {
                  setFilterLang(lang);
                  redraw((n) => n + 1);
                })
              }
            >
              {LANGUAGE_CODES[lang]}
            </button>
          ))}
        </div>
        {/* Not in Valkyrie: the player's marks (ui/marks.ts) */}
        <FilterChoice
          id="filter-players"
          title={uni('FILTER_PLAYERS')}
          icon={<PlayersIcon />}
          choices={players}
          chosen={String(playersFilter() ?? 'all')}
          text={(v) => (v === 'all' ? uni('FILTER_ALL') : v)}
          choose={(v) => { setPlayersFilter(v === 'all' ? null : Number(v)); redraw((n) => n + 1); }}
        />
        {/* Not in Valkyrie: the scenario guide's categories, several at once (guide/guide.ts) */}
        {hasGuide() && (
          <div className="filter-choice">
            <p id="filter-categories">{uni('FILTER_CATEGORIES')}</p>
            <div className="filter-options" role="group" aria-labelledby="filter-categories">
              {CATEGORIES.map((category) => {
                const on = categories.has(category);
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={on}
                    className="filter-option filter-category"
                    onClick={() =>
                      run(() => {
                        const next = new Set(categories);
                        if (on) next.delete(category);
                        else next.add(category);
                        setCategoriesFilter(next);
                        redraw((n) => n + 1);
                      })
                    }
                  >
                    {uni(CATEGORY_TEXT[category]!)}
                  </button>
                );
              })}
            </div>
            <p className="filter-note">{uni('FILTER_CATEGORIES_NOTE')}</p>
          </div>
        )}
        <FilterChoice id="filter-played" title={uni('FILTER_PLAYED')} choices={PLAYED_FILTERS} chosen={playedFilter()} text={(v) => uni(PLAYED_FILTER_TEXT[v])} choose={(v) => { setPlayedFilter(v); redraw((n) => n + 1); }} />
        {online() && (
          <FilterChoice id="filter-downloaded" title={uni('FILTER_DOWNLOADED')} choices={DOWNLOAD_FILTERS} chosen={downloadFilter()} text={(v) => uni(DOWNLOAD_FILTER_TEXT[v])} choose={(v) => { setDownloadFilter(v); redraw((n) => n + 1); }} />
        )}
        <FilterChoice id="filter-mark" title={uni('FILTER_MARKS')} choices={MARK_FILTERS} chosen={markFilter()} text={(v) => uni(MARK_FILTER_TEXT[v])} choose={(v) => { setMarkFilter(v); redraw((n) => n + 1); }} />
        <button
          type="button"
          className="filter-missing"
          aria-pressed={hidden}
          onClick={() =>
            run(() => {
              setFilterMissingExpansions();
              redraw((n) => n + 1);
            })
          }
        >
          {val(hidden ? 'FILTER_MISSING_EXPANSIONS_ON' : 'FILTER_MISSING_EXPANSIONS_OFF')}
        </button>
        {/* OK button closes popup and refresh quest list */}
        <button
          type="button"
          className="button primary"
          onClick={() =>
            run(() => {
              close();
              update();
            })
          }
        >
          {CommonStringKeys.OK.translate()}
        </button>
      </section>
    </div>
  );
}

