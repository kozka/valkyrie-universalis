// Split from QuestSelectionScreen.tsx (Apache-2.0)
import {
  CommonStringKeys,
  ContentData,
  Directory,
  ExtractManager,
  File,
  Game,
  LocalizationRead,
  Path,
  QuestListMode,
  SearchOption,
  StringKey,
  ValkyrieConstants,
  ValkyrieDebug,
  boolToString,
  isNullOrWhiteSpace,
  type QuestData,
} from '@universalis/engine';
import { listingPackages } from '../../host/storage.ts';
import { CATEGORIES, guideOf, hasGuide } from '../../guide/guide.ts';
import { plainText } from '../../ui/RichText.tsx';
import { run } from '../../ui/run.ts';
import {
  categoriesFilter,
  downloadFilter,
  markFilter,
  marksOf,
  playedFilter,
  playersFilter,
  shownByCategories,
  shownByDownload,
  shownByMarks,
  shownByPlayers,
} from '../../ui/marks.ts';
import { update } from '../../ui/store.ts';
import { uni, val } from '../../ui/text.ts';
import { isDoomQuest, playingDoom } from '../doom.ts';

export const LANGS = 'English,Spanish,French,German,Italian,Portuguese,Polish,Russian,Chinese,Czech,Korean,Japanese,Ukrainian'.split(',');

/** Valkyrie draws a flag for each language; the app writes its code. */
export const LANGUAGE_CODES: Record<string, string> = {
  English: 'EN',
  Spanish: 'ES',
  French: 'FR',
  German: 'DE',
  Italian: 'IT',
  Portuguese: 'PT',
  Polish: 'PL',
  Russian: 'RU',
  Chinese: 'ZH',
  Czech: 'CS',
  Korean: 'KO',
  Japanese: 'JA',
  Ukrainian: 'UK',
};

/** The sort options (QuestSelectionScreen.Start), by config name and text key. */
export const SORT_OPTIONS_OFFLINE: [string, string][] = [
  ['author', 'SORT_BY_AUTHOR'],
  ['name', 'SORT_BY_NAME'],
  ['difficulty', 'SORT_BY_DIFFICULTY'],
  ['duration', 'SORT_BY_DURATION'],
];
export const SORT_OPTIONS_ONLINE: [string, string][] = [
  ['rating', 'SORT_BY_RATING'],
  ['date', 'SORT_BY_DATE'],
  ['average_win_ratio', 'SORT_BY_WIN_RATIO'],
  ['average_duration', 'SORT_BY_AVERAGE_DURATION'],
];

/** The headings of the list sorted by date, by days since the update (QuestSelectionScreen.Start, nbDays_durationText). */
export const NB_DAYS_DURATION_TEXT: [number, string][] = [
  [7, 'UPDATED_THIS_WEEK'],
  [30, 'UPDATED_THIS_MONTH'],
  [90, 'UPDATED_THIS_TRIMESTER'],
  [180, 'UPDATED_THIS_SEMESTER'],
  [356, 'UPDATED_THIS_YEAR'],
  [700, 'UPDATED_TWO_YEARS_AGO'],
  [999999, 'UPDATE_OLDER_THAN_TWO_YEAR'],
];

// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.Show (the part before drawing)

export function online(): boolean {
  return Game.get().questsList.quest_list_mode === QuestListMode.ONLINE;
}

/** Not in Valkyrie: a downloaded package stays on disk until the engine reads it (host/storage.ts). */
export function packagePath(key: string): string {
  return Path.combine(ContentData.downloadPath(), key + ValkyrieConstants.ScenarioDownloadContainerExtension);
}

let readingPackages = false;

/**
 * Whether the list of this device's quests can be drawn. Not in Valkyrie: LoadAllLocalQuests extracts every package's
 * quest.ini, translations and picture, so the packages are read from disk first, one at a time (host/storage.ts); until
 * then the list says it is loading.
 */
export function localQuestsReady(): boolean {
  const game = Game.get();
  if (online() || game.questsList.local_quests_data !== null) return true;
  if (!readingPackages) {
    readingPackages = true;
    const download = ContentData.downloadPath();
    const packages = Directory.exists(download) ? Directory.getFiles(download, ValkyrieConstants.ContentPackDownloadContainerExtensionAllFileReference, SearchOption.AllDirectories) : [];
    void listingPackages(
      packages,
      // What ExtractManager.ExtractPackages does for each
      (path) => run(() => ExtractManager.extractSinglePackagePartial(path)),
      () => run(() => game.questsList.loadAllLocalQuests()),
    ).finally(() => {
      readingPackages = false;
      // A list that failed shows what it has, rather than trying again and again
      game.questsList.local_quests_data ??= new Map();
      update();
    });
  }
  return false;
}

// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.SetOnlineMode
export function setOnlineMode(go_online: boolean): void {
  const game = Game.get();
  if (go_online) {
    ValkyrieDebug.log('INFO: Set online mode for quests');
    game.questsList.setMode(QuestListMode.ONLINE);
  } else {
    ValkyrieDebug.log('INFO: Set offline mode for quests');
    game.questsList.setMode(QuestListMode.LOCAL);
  }
  // DrawOnlineModeButton and ReloadQuestList
  update();
}

/** The languages the player reads (UserConfig filterLangs), or Valkyrie's default: all but Japanese. */
export function selectedLangs(): Set<string> {
  const config = Game.get().config.data.get('UserConfig') ?? new Map<string, string>();
  const saved = config.get('filterLangs');
  if (saved !== undefined) return new Set(saved.split(';').filter((lang) => LANGS.includes(lang)));
  return new Set(LANGS.filter((lang) => lang !== 'Japanese'));
}

/** Whether the scenarios whose expansions are missing are hidden (UserConfig filterMissingExpansions). */
export function missingExpansionsHidden(): boolean {
  // bool.TryParse ignores letter case
  return Game.get().config.data.get('UserConfig', 'filterMissingExpansions').toLowerCase() === 'true';
}

// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.SetFilterLang
export function setFilterLang(lang: string): void {
  const game = Game.get();
  // update configuration
  const langs_selected = new Map(LANGS.map((l) => [l, selectedLangs().has(l)]));
  langs_selected.set(lang, !langs_selected.get(lang));

  // count active langs
  let list_langs = '';
  for (const [l, selected] of langs_selected) {
    if (selected) list_langs += l + ';';
  }

  // ignore last flag deactivation
  if (list_langs.length === 0) return;

  // save filter configuration
  list_langs = list_langs.substring(0, list_langs.length - 1);
  game.config.data.add('UserConfig', 'filterLangs', list_langs);
  game.config.save();
}

// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.SetFilterMissingExpansions
export function setFilterMissingExpansions(): void {
  const game = Game.get();
  // save filter configuration
  game.config.data.add('UserConfig', 'filterMissingExpansions', boolToString(!missingExpansionsHidden()));
  game.config.save();
}

// check if the quest proposes at least one selected language
// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.HasSelectedLanguage
export function hasSelectedLanguage(q: QuestData.Quest, langs: Set<string>): boolean {
  for (const lang of LANGS) {
    // check if lang is selected in filters
    if (!langs.has(lang)) continue;

    if (!online()) {
      // check list of languages when offline
      if (q.localizationDict === null) {
        ValkyrieDebug.log('WARNING: Scenario ' + q.package_url + ' does not have dictionary, this should not happen');
        return false;
      }
      if (q.localizationDict.serializeMultiple().has(lang)) return true;
    } else {
      // check list of languages when online
      if (q.languages_name !== null && q.languages_name.size <= 0) {
        ValkyrieDebug.log('WARNING: Scenario ' + q.package_url + ' does not have a name, this should not happen');
        return false;
      }
      if (q.languages_name!.has(lang)) return true;
    }
  }
  return false;
}

/** The name and synopsys of a quest in the player's language, or its default one. */
// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.QuestGetTranslations
export function questGetTranslations(q: QuestData.Quest): [string, string] {
  const game = Game.get();
  let name_translation = '';
  let synopsys_translation = '';
  if (online()) {
    // quest name is local language, or default language
    if (q.languages_name !== null) {
      const value = q.languages_name.get(game.currentLang);
      name_translation = value ?? '';
      if (value === undefined || isNullOrWhiteSpace(value)) name_translation = q.languages_name.get(q.defaultLanguage) ?? '';
    }
    // same thing for synopsys: local language, or default language
    if (q.languages_synopsys !== null) {
      const value = q.languages_synopsys.get(game.currentLang);
      synopsys_translation = value ?? '';
      if (value === undefined || isNullOrWhiteSpace(value)) synopsys_translation = q.languages_synopsys.get(q.defaultLanguage) ?? '';
    }
  } else {
    LocalizationRead.removeDictionary('qst');
    LocalizationRead.addDictionary('qst', q.localizationDict);
    name_translation = q.name.translate();
    synopsys_translation = q.synopsys.translate(true);
  }
  return [name_translation, synopsys_translation];
}

/** Whole days from the update to today, as .NET subtracts local DateTimes (wall-clock times, whatever the offsets). */
export function daysSince(date: Date): number {
  const wall = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.trunc((wall(today) - wall(date)) / 86_400_000);
}

/** What the action button of a quest does (UpdateButtonVisuals). */
export type QuestAction = 'no-entry' | 'play' | 'update' | 'download';
export type AddedState = 'shown' | 'filtered' | 'invalid';

let justAdded: string | null = null;
export function getJustAdded(): string | null {
  return justAdded;
}
export function setJustAdded(name: string | null): void {
  justAdded = name;
}

export interface QuestStats {
  playCount: number;
  winRatio: number;
  avgDuration: number;
  rating: number;
}

export interface ListedQuest {
  key: string;
  quest: QuestData.Quest;
  name: string;
  synopsys: string;
  packs: { id: string; missing: boolean }[];
  languages: string[];
  stats: QuestStats | null;
  /** The heading DrawSortInfo puts before it, sorted by author or by date. */
  heading: string | null;
  action: QuestAction;
}

// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.UpdateButtonVisuals
export function questAction(q: QuestData.Quest, is_expansion_missing: boolean): QuestAction {
  if (is_expansion_missing) return 'no-entry';
  if (!online()) return 'play';
  if (q.downloaded) return q.update_available ? 'update' : 'play';
  return 'download';
}

// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.QuestRenderLanguageFlags
export function questLanguages(q: QuestData.Quest): string[] {
  if ((q.languages_name !== null && q.languages_name.size > 0) || (q.localizationDict !== null && !online())) {
    return q.languages_name!.size > 0 ? [...q.languages_name!.keys()] : q.localizationDict!.getLanguagesList();
  }
  return [];
}

/** The configured sort, online or offline (GetQuestList). */
export function sortOf(): { criteria: string; order: string } {
  const config = Game.get().config.data.get('UserConfig') ?? new Map<string, string>();
  // check if connected on internet, and display scenario list accordingly (local or online)
  if (online()) return { criteria: config.get('sortCriteria') ?? 'rating', order: config.get('sortOrder') ?? 'descending' };
  // check offline sort option is available
  return { criteria: config.get('offlineSortCriteria') ?? 'name', order: config.get('offlineSortOrder') ?? 'descending' };
}

/** What DrawListItems shows, in order, and how many it leaves out. */
// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.DrawQuestList and DrawListItems
export function listQuests(criteria: string, order: string, search: string): { shown: ListedQuest[]; total: number; filtered: number; added: AddedState | null; updatable: string[] } {
  const game = Game.get();
  if (!online()) {
    // Only need to load from disk if offline
    game.questsList.loadAllLocalQuests();
  }
  // Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.GetQuestList
  game.questsList.sortQuests();
  const questList = game.questsList.getList(criteria);
  if (order === 'descending') questList.reverse();

  const filterMissingExpansions = missingExpansionsHidden();
  const langs = selectedLangs();
  const loaded = game.cd.getLoadedPackIDs();
  const shown: ListedQuest[] = [];
  // Not in Valkyrie: the downloaded scenarios with a newer version in the store, whatever the filters (Update all)
  const updatable: string[] = [];
  let filtered = 0;
  let invalid = 0;
  let apart = 0;
  const doom = playingDoom();
  // reset sort information
  let last_author = '';
  let last_update_info: string | null = null;
  // Not in Valkyrie: what became of the scenario just added (addScenario)
  let added: AddedState | null = justAdded === null ? null : 'invalid';
  const isAdded = (key: string) => justAdded !== null && (Path.getFileName(key) ?? '').toLowerCase() === justAdded.toLowerCase();
  for (const key of questList) {
    const q = game.questsList.getQuestData(key);
    if (isAdded(key)) added = !q.valid ? 'invalid' : 'filtered';

    //skip the quest if it was marked as invalid
    if (!q.valid) {
      ValkyrieDebug.log('WARNING: Scenario ' + key + ' is not valid, skipping it');
      invalid++;
      continue;
    }

    // Not in Valkyrie: DooM's missions are listed under DooM's button only (doom.ts)
    if (isDoomQuest(q.packs) !== doom) {
      apart++;
      continue;
    }

    if (online() && q.downloaded && q.update_available) updatable.push(key);

    // Filter langs
    if (!hasSelectedLanguage(q, langs)) {
      filtered++;
      continue;
    }

    // Filter packages
    const missing = q.getMissingPacks(loaded);
    if (filterMissingExpansions && missing.length !== 0) {
      filtered++;
      continue;
    }

    // Not in Valkyrie: the player's marks (ui/marks.ts)
    if (!shownByMarks(marksOf(q.identifier))) {
      filtered++;
      continue;
    }

    // Not in Valkyrie: for how many investigators (ui/marks.ts)
    if (!shownByPlayers(q.minHero, q.maxHero)) {
      filtered++;
      continue;
    }

    // Not in Valkyrie: the scenario guide's categories, for Mansions (ui/marks.ts, guide/guide.ts)
    if (!shownByCategories(q.identifier)) {
      filtered++;
      continue;
    }

    // Not in Valkyrie: online, downloaded or not (ui/marks.ts)
    if (online() && !shownByDownload(q.downloaded)) {
      filtered++;
      continue;
    }

    // Filter search
    const [name, synopsys] = questGetTranslations(q);
    if (search !== '' && !name.toLowerCase().includes(search.toLowerCase())) {
      filtered++;
      continue;
    }

    try {
      // Statistics data preparation for this quest
      const filename = key.toLowerCase() + ValkyrieConstants.ScenarioDownloadContainerExtension;
      const q_stats = game.stats.scenarios_stats?.get(filename);
      const stats =
        q_stats === undefined
          ? null
          : {
              playCount: q_stats.scenario_play_count,
              winRatio: Math.trunc(Math.fround(q_stats.scenario_avg_win_ratio * 100)),
              avgDuration: Math.trunc(q_stats.scenario_avg_duration),
              rating: Math.fround(q_stats.scenario_avg_rating / 10),
            };

      // Text information displayed depending on sort option (DrawSortInfo)
      let heading: string | null = null;
      if (criteria === 'author') {
        const current_author = q.getShortAuthor();
        if (current_author !== last_author) {
          heading = current_author;
          last_author = current_author;
        }
      } else if (criteria === 'date') {
        const nb_days_since_update = daysSince(q.latest_update);
        const current_update_information = NB_DAYS_DURATION_TEXT.find(([days]) => nb_days_since_update < days)?.[1] ?? null;
        if (current_update_information !== last_update_info) {
          heading = current_update_information === null ? null : val(current_update_information);
          last_update_info = current_update_information;
        }
      }

      if (isAdded(key)) added = 'shown';
      shown.push({
        key,
        quest: q,
        name,
        synopsys,
        packs: q.packs.map((id) => ({ id, missing: missing.includes(id) })),
        languages: questLanguages(q),
        stats,
        heading,
        action: questAction(q, missing.length !== 0),
      });
    } catch (e) {
      ValkyrieDebug.log('ERROR: Error while processing quest ' + key + ': ' + (e instanceof Error ? e.message : String(e)));
    }
  }
  return { shown, total: questList.length - invalid - apart, filtered, added, updatable };
}

/** The address GitHub takes issues for a scenario at, or null. */
// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.BuildGitHubIssueUrl
export function buildGitHubIssueUrl(packageUrl: string): string | null {
  if (packageUrl === '') return null;
  const url = packageUrl.replaceAll('https://raw.githubusercontent.com', 'https://github.com');
  const parts = url.split('/');
  if (parts.length >= 5 && parts[2]!.includes('github.com')) return `${parts[0]}//${parts[2]}/${parts[3]}/${parts[4]}/issues`;
  return null;
}

// Select a quest: its details offline, or online the downloaded one, or its download
// Valkyrie: QuestSelectionScreen.cs QuestSelectionScreen.Selection

export function setSort(criteria: string, order: string): void {
  const game = Game.get();
  if (online()) {
    // save sort configuration
    game.config.data.add('UserConfig', 'sortCriteria', criteria);
    game.config.data.add('UserConfig', 'sortOrder', order);
  } else {
    // save sort configuration
    game.config.data.add('UserConfig', 'offlineSortCriteria', criteria);
    game.config.data.add('UserConfig', 'offlineSortOrder', order);
  }
  game.config.save();
  update();
}

/** What became of a scenario just added, once the list is drawn: listed, hidden by the filters, or not valid. */
