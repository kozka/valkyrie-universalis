// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/Scripts/UI/Screens/QuestSelectionScreen.cs
// The list of scenarios: the store's (online) or the ones on this device (offline), sorted, searched and filtered as
// Valkyrie does, with the same configuration keys. The store's covers come straight from the authors' repositories:
// ImgAsyncLoader is the browser's lazy <img>. Adding a .valkyrie file is the app's: it is what copying it into
// Valkyrie's Download folder does. The filter window keeps its settings in config.ini, as Valkyrie's does.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CommonStringKeys,
  ContentData,
  Destroyer,
  Directory,
  ExtractManager,
  File,
  Game,
  GameStateManager,
  LocalizationRead,
  Path,
  QuestListMode,
  QuestLoader,
  SearchOption,
  StringKey,
  ValkyrieConstants,
  ValkyrieDebug,
  boolToString,
  isNullOrWhiteSpace,
  type QuestData,
} from '@universalis/engine';
import { listingKeptFiles, listingPackages } from '../host/storage.ts';
import { Picture, RemotePicture } from '../ui/Picture.tsx';
import { run } from '../ui/run.ts';
import { show, update, useUI } from '../ui/store.ts';
import { checkScenarioPackage } from '../host/scenarioPackage.ts';
import { gameName, uni, val } from '../ui/text.ts';
import { Difficulty } from './Difficulty.tsx';
import { openQuestDetails } from './QuestDetailsScreen.tsx';
import { isDoomQuest, playingDoom } from './doom.ts';
import { newScreens } from '../themes/themes.ts';
import { downloadPackage, updateAll } from './QuestAndContentPackDownload.ts';
import './QuestSelectionScreen.css';
import '../themes/universalis/scenarios.css';
import { MarkBadges } from '../ui/MarkButtons.tsx';
import { CATEGORIES, guideOf, hasGuide, type GuideTag } from '../guide/guide.ts';
import {
  DOWNLOAD_FILTERS,
  MARK_FILTERS,
  PLAYED_FILTERS,
  downloadFilter,
  markFilter,
  marksOf,
  playedFilter,
  playersFilter,
  categoriesFilter,
  setCategoriesFilter,
  shownByCategories,
  setDownloadFilter,
  setMarkFilter,
  setPlayedFilter,
  setPlayersFilter,
  shownByDownload,
  shownByMarks,
  shownByPlayers,
  type DownloadFilter,
  type MarkFilter,
  type PlayedFilter,
} from '../ui/marks.ts';
import { plainText, RichText } from '../ui/RichText.tsx';

// filters
// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.langs
import {
  NB_DAYS_DURATION_TEXT,
  SORT_OPTIONS_OFFLINE,
  SORT_OPTIONS_ONLINE,
  buildGitHubIssueUrl,
  daysSince,
  getJustAdded,
  listQuests,
  localQuestsReady,
  online,
  packagePath,
  questGetTranslations,
  setJustAdded,
  setOnlineMode,
  setSort,
  sortOf,
  type AddedState,
  type ListedQuest,
} from './questSelection/questSelectionModel.ts';
import { QuestCard } from './questSelection/QuestCard.tsx';
import { FilterPopup, activeFilters, clearFilters } from './questSelection/QuestSelectionFilters.tsx';

export function openQuestSelection(): void {
  const game = Game.get();
  // If a dialog window is open we force it closed (this shouldn't happen)
  game.ui.destroyTag(Game.DIALOG);
  // Clean up downloader if present
  game.ui.destroyTag(Game.QUESTUI);
  show({ name: 'quest-selection' });
}


export function selection(key: string): void {
  ValkyrieDebug.log('INFO: Select quest ' + key);
  const game = Game.get();
  const q = game.questsList.getQuestData(key);

  if (!online()) {
    // Play
    Destroyer.dialog();
    // Clean up quest UI (header, filters, etc)
    game.ui.destroyTag(Game.QUESTUI);
    ValkyrieDebug.log('INFO: ... and launch offline quest');
    openQuestDetails(q);
  } else if (q.downloaded && !q.update_available) {
    // Play
    Destroyer.dialog();
    // Clean up quest UI (header, filters, etc)
    game.ui.destroyTag(Game.QUESTUI);
    ValkyrieDebug.log('INFO: ... and launch online quest');
    const localQ = QuestLoader.getSingleQuest(key);
    if (localQ === null) {
      ValkyrieDebug.log('ERROR: Failed to read quest file for: ' + key + ' (file may be corrupt or invalid)');
      let [displayName] = questGetTranslations(q);
      if (displayName === '') displayName = key;
      show({ name: 'quest-load-error', questName: displayName, packageUrl: q.package_url, key });
      return;
    }
    localQ.package_url = q.package_url;
    openQuestDetails(localQ);
  } else {
    // Download / Update
    ValkyrieDebug.log('INFO: ... and download quest');
    downloadPackage(key, false);
  }
}

/** A click on a quest: online, a downloaded one is read from disk first, as GetSingleQuest lists it. Not in Valkyrie. */
function select(key: string): Promise<void> {
  const q = Game.get().questsList.getQuestData(key);
  const reads = online() && q.downloaded && !q.update_available ? [packagePath(key)] : [];
  return listingKeptFiles(reads, () => run(() => selection(key)));
}

// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.SetSort



/**
 * Copies a .valkyrie file into Valkyrie's Download folder, as a player would on the desktop, and lists it. Not in
 * Valkyrie: the list goes to this device's scenarios, where an added one is (the store's list shows only the store's),
 * and the player is told when it belongs to another game or the filters hide it.
 */
async function addScenario(file: globalThis.File): Promise<void> {
  const given = file.name;
  // Not in Valkyrie: a zip is taken as well, kept with Valkyrie's extension, and checked (host/scenarioPackage.ts)
  if (!/\.(valkyrie|zip)$/i.test(given)) {
    update({ notice: uni('NOT_A_SCENARIO', given) });
    return;
  }
  const name = given.replace(/\.zip$/i, '.valkyrie');
  const check = checkScenarioPackage(new Uint8Array(await file.arrayBuffer()));
  if (check.kind === 'not-zip') {
    update({ notice: uni('NOT_A_ZIP', given) });
    return;
  }
  if (check.kind === 'no-quest-ini') {
    update({ notice: uni('NOT_A_SCENARIO', given) });
    return;
  }
  const { bytes, quest } = check;
  const report = [
    ...(check.fixedFrom !== null ? [uni('CHECK_FIXED_FOLDER', check.fixedFrom)] : []),
    ...check.errors.map((p) => uni(p.key, ...p.params)),
    ...check.warnings.map((p) => uni(p.key, ...p.params)),
  ];
  if (report.length > 0) {
    const title = uni(check.errors.length > 0 ? 'CHECK_TITLE_ERRORS' : 'CHECK_TITLE', name);
    useUI.setState({ scenarioReport: { title, lines: report } });
  }
  if (check.errors.length > 0) return;
  run(() => {
    const game = Game.get();
    File.writeAllBytes(Path.combine(ContentData.downloadPath(), name), bytes);
    game.questsList.unloadLocalQuests();
    // Valkyrie lists only the quests of the game being played; the Download folder is the same for both
    const type = quest.get('type') ?? '';
    const doom = isDoomQuest((quest.get('packs') ?? '').split(' '));
    // Without a type, Valkyrie lists it in neither game
    if (type === '') {
      update({ notice: uni('SCENARIO_INVALID', name) });
      return;
    }
    if (type !== game.gameType.typeName()) {
      update({ notice: uni('SCENARIO_OTHER_GAME', name, type === ValkyrieConstants.typeDescent || type === ValkyrieConstants.typeMom ? gameName(type) : type) });
      return;
    }
    if (type === ValkyrieConstants.typeDescent && doom !== playingDoom()) {
      update({ notice: uni('SCENARIO_OTHER_GAME', name, doom ? uni('DOOM_NAME') : gameName(type)) });
      return;
    }
    if (online()) game.questsList.setMode(QuestListMode.LOCAL);
    setJustAdded(name);
    update({ notice: uni('SCENARIO_ADDED', name) });
  });
}

/** Not in Valkyrie: what the app found in a scenario (or a content pack, addContentPack.ts) the player added, until they close it. */
export function ScenarioReport() {
  const report = useUI((s) => s.scenarioReport);
  if (report === null) return null;
  const close = () => useUI.setState({ scenarioReport: null });
  return (
    <div className="window-layer" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <section className="window panel scenario-report" role="dialog" aria-modal="true" aria-labelledby="scenario-report-title">
        <h2 id="scenario-report-title">{report.title}</h2>
        <ul>
          {report.lines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <button type="button" className="button primary" autoFocus onClick={close}>
          {CommonStringKeys.CLOSE.translate()}
        </button>
      </section>
    </div>
  );
}

/** Tells the player what became of the scenario just added, once the list has it. */
function reportAdded(added: AddedState | null): void {
  const name = getJustAdded();
  if (added === null || name === null) return;
  setJustAdded(null);
  if (added === 'filtered') update({ notice: uni('SCENARIO_FILTERED', name) });
  else if (added === 'invalid') update({ notice: uni('SCENARIO_INVALID', name) });
}

// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.DrawOnlineModeButton
function OnlineModeButton() {
  const mode = Game.get().questsList.quest_list_mode;
  if (mode === QuestListMode.ERROR_DOWNLOAD) {
    // error download (no connection, timeout, of file not available)
    return <span className="connection error">{val('OFFLINE_DUE_TO_ERROR')}</span>;
  }
  if (mode === QuestListMode.DOWNLOADING) {
    // Download ongoing
    return (
      <span className="connection" role="status">
        {val('DOWNLOAD_ONGOING')}
      </span>
    );
  }
  // Download done: online, or the player has switched offline
  const goOffline = mode === QuestListMode.ONLINE;
  return (
    <button type="button" className={`button connection ${goOffline ? 'offline' : 'online'}`} onClick={() => run(() => setOnlineMode(!goOffline))}>
      {val(goOffline ? 'GO_OFFLINE' : 'GO_ONLINE')}
    </button>
  );
}

/** The rating as Valkyrie draws it: five marks, covered from the right by what is missing to 10 (QuestRenderRating). */

let openWhenListed: string | null = null;

export function openScenarioWhenListed(identifier: string): void {
  openWhenListed = identifier.toLowerCase();
}


export function QuestSelectionScreen() {
  const revision = useUI((s) => s.revision);
  const [filtering, setFiltering] = useState(false);
  // The text in the search box, and the search applied when the player ends editing it (Enter, or leaving the box)
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  // Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.PerformSearch
  const performSearch = () => {
    const newFilter = searchText.trim();
    if (newFilter !== search) setSearch(newFilter);
  };
  const input = useRef<HTMLInputElement>(null);
  const game = Game.get();
  const mode = game.questsList.quest_list_mode;

  // RemoteQuestsListDownload_cb: draw again once the store list arrives (or fails)
  useEffect(() => {
    if (mode === QuestListMode.DOWNLOADING) game.questsList.register_cb_download(() => update());
  }, [mode, game]);

  const { criteria, order } = sortOf();
  // Wait for the quest list to be downloaded (if online and still downloading), or offline for the packages to be read
  const loading = mode === QuestListMode.DOWNLOADING || !localQuestsReady();
  const { shown, total, filtered, added, updatable } = useMemo(
    () => (loading ? { shown: [], total: 0, filtered: 0, added: null, updatable: [] } : listQuests(criteria, order, search)),
    [loading, criteria, order, search, revision],
  );
  useEffect(() => reportAdded(added), [added]);
  // Igor's scenario, once the list has it: its details, or its download (openScenarioWhenListed)
  useEffect(() => {
    if (loading || openWhenListed === null) return;
    const wanted = openWhenListed;
    openWhenListed = null;
    const key = game.questsList.getList(criteria).find((k) => game.questsList.getQuestData(k).identifier.toLowerCase() === wanted);
    if (key === undefined) {
      update({ notice: uni('IGOR_NOT_LISTED') });
      return;
    }
    // One ready to play opens; one still to download is shown in the list, lit, for the player to decide
    const q = game.questsList.getQuestData(key);
    if (!online() || (q.downloaded && !q.update_available)) void select(key);
    else setHighlight(key);
  }, [loading]);
  // The scenario Igor brought the player to, in view and lit for a while; or why it is not there
  const [highlight, setHighlight] = useState<string | null>(null);
  useEffect(() => {
    if (highlight === null) return;
    const card = document.querySelector(`.quest.card[data-key="${CSS.escape(highlight)}"]`);
    if (card === null) {
      update({ notice: uni('IGOR_FILTERED') });
      setHighlight(null);
      return;
    }
    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const timer = setTimeout(() => setHighlight(null), 6000);
    return () => clearTimeout(timer);
  }, [highlight]);
  const filters = loading ? [] : activeFilters(search);
  const count =
    filtered > 0
      ? val('FILTER_TEXT_TOTAL_AND_FILTERED').split('{0}').join(String(total - filtered)).split('{1}').join(String(filtered))
      : val('FILTER_TEXT_TOTAL_ONLY', total);

  return (
    <main className="screen quest-selection">
      <header className="screen-head">
        <button type="button" className="button back" onClick={() => run(() => GameStateManager.mainMenu())}>
          {val('BACK')}
        </button>
        <h1>{val('SELECT', game.gameType.questName())}</h1>
        <OnlineModeButton />
      </header>

      <div className="list-tools">
        <p className="count quiet" aria-live="polite">
          {loading ? '' : count}
        </p>
        <label className="search">
          <span className="visually-hidden">{val('SEARCH_BY_NAME')}</span>
          <input
            type="search"
            value={searchText}
            placeholder={val('SEARCH_BY_NAME')}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && performSearch()}
            onBlur={performSearch}
          />
        </label>
        <button
          type="button"
          className="button filter-button"
          aria-haspopup="dialog"
          title={val('FILTER_TITLE')}
          data-active={filters.length > 0 ? '' : undefined}
          onClick={() => setFiltering(true)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3.5 5h17l-6.5 7.5v5.5l-4 2v-7.5z" />
          </svg>
          <span className="visually-hidden">{val('FILTER_TITLE')}</span>
          {/* Not in Valkyrie: how many filters are on, on the button itself */}
          {filters.length > 0 && <span className="filter-count">{filters.length}</span>}
        </button>
        <div className="sort">
          <label>
            {/* Not Valkyrie's own SORT_TITLE: some of its languages call it classify or filter (Spanish "Clasificar") */}
            <span>{uni('SORT_TITLE')}</span>{' '}
            <span className="select">
              <select value={criteria} onChange={(e) => run(() => setSort(e.target.value, order))}>
                {SORT_OPTIONS_OFFLINE.map(([option, key]) => (
                  <option key={option} value={option}>
                    {val(key)}
                  </option>
                ))}
                {/* The store's statistics sort the list only online (DrawSortCriteriaButtons) */}
                {SORT_OPTIONS_ONLINE.map(([option, key]) => (
                  <option key={option} value={option} disabled={!online()}>
                    {val(key)}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <span className="select">
            <select value={order} onChange={(e) => run(() => setSort(criteria, e.target.value))} aria-label={val('SORT_SELECT_ORDER')}>
              <option value="ascending">{val('SORT_ASCENDING')}</option>
              <option value="descending">{val('SORT_DESCENDING')}</option>
            </select>
          </span>
        </div>
        <button
          type="button"
          className="button reload"
          onClick={() =>
            run(() => {
              // The reload button
              game.questsList.unloadLocalQuests();
              update();
            })
          }
        >
          {uni('RELOAD_LIST')}
        </button>
        <button type="button" className="button add-scenario" onClick={() => input.current?.click()}>
          {uni('ADD_SCENARIO')}
        </button>
        {/* Not in Valkyrie: every downloaded scenario with a newer version, one after another (issues 1448 and 1151) */}
        {updatable.length > 0 && (
          <button type="button" className="button primary" onClick={() => updateAll(updatable)}>
            {uni('UPDATE_ALL', updatable.length)}
          </button>
        )}
        <input
          ref={input}
          className="visually-hidden"
          type="file"
          accept=".valkyrie,.zip"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void addScenario(file);
          }}
        />
      </div>

      {/* Not in Valkyrie: what the list is filtered by, and a way to show it all again */}
      {filters.length > 0 && (
        <div className="active-filters" role="status">
          <span className="active-filters-title">{uni('FILTERS_ON', total - filtered, total)}</span>
          <span className="active-filters-list">
            {filters.map((label, i) => (
              <span key={i} className="active-filter">
                {label}
              </span>
            ))}
          </span>
          <button
            type="button"
            className="button active-filters-clear"
            onClick={() =>
              run(() => {
                clearFilters();
                setSearchText('');
                setSearch('');
                update();
              })
            }
          >
            {uni('FILTERS_CLEAR')}
          </button>
        </div>
      )}
      {filtering && <FilterPopup close={() => setFiltering(false)} />}
      <ScenarioReport />

      {loading ? (
        <p className="empty" role="status">
          {val('LOADINGSCENARIOS')}
        </p>
      ) : shown.length === 0 && total === 0 && !online() ? (
        <p className="empty">{uni('NO_SCENARIOS')}</p>
      ) : shown.length === 0 && filtered > 0 ? (
        <p className="empty">{uni('FILTERS_HIDE_ALL')}</p>
      ) : (
        <ul className="quests">
          {shown.map((listed) => (
            <li key={listed.key}>
              {listed.heading !== null && <h2 className="sort-heading">{listed.heading}</h2>}
              <QuestCard listed={listed} highlighted={listed.key === highlight} onSelect={select} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.ShowQuestLoadError
export function QuestLoadErrorScreen({ questName, packageUrl, questKey }: { questName: string; packageUrl: string; questKey: string }) {
  // Report error button (only shown when a GitHub issues URL can be built)
  const reportUrl = buildGitHubIssueUrl(packageUrl);
  return (
    <main className="screen quest-load-error">
      <section className="panel load-error" role="alertdialog" aria-labelledby="load-error-title">
        <h1 id="load-error-title">{val('QUEST_LOAD_ERROR_TITLE')}</h1>
        <p>{new StringKey(new StringKey('val', 'QUEST_LOAD_ERROR_CANNOT_OPEN'), '{0}', questName).translate()}</p>
        <p className="quiet">{val('QUEST_LOAD_ERROR_DETAIL')}</p>
        <div className="load-error-actions">
          <button
            type="button"
            className="button primary"
            onClick={() =>
              run(() => {
                // Re-download button (primary action)
                const game = Game.get();
                const filePath = Path.combine(ContentData.downloadPath(), questKey + ValkyrieConstants.ScenarioDownloadContainerExtension);
                if (File.exists(filePath)) File.delete(filePath);
                game.questsList.setQuestAvailability(questKey, false);
                GameStateManager.Quest.list();
                selection(questKey);
              })
            }
          >
            {val('QUEST_LOAD_ERROR_REDOWNLOAD')}
          </button>
          {reportUrl !== null && (
            <a className="button" href={reportUrl} target="_blank" rel="noopener noreferrer">
              {val('QUEST_LOAD_ERROR_REPORT')}
            </a>
          )}
          <button type="button" className="button" onClick={() => run(() => GameStateManager.Quest.list())}>
            {val('QUEST_LOAD_ERROR_RETURN')}
          </button>
        </div>
      </section>
    </main>
  );
}
