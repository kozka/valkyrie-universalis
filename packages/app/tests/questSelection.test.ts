import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/board/perspective.ts', () => ({}));
vi.mock('../src/ui/Picture.tsx', () => ({
  Picture: () => null,
  RemotePicture: () => null,
}));
vi.mock('../src/screens/QuestDetailsScreen.tsx', () => ({
  openQuestDetails: () => {},
}));
import {
  Application,
  ContentData,
  DictionaryI18n,
  Directory,
  Game,
  HeadlessUI,
  LocalizationRead,
  QuestData,
  QuestListMode,
  QuestsManager,
  VirtualFileSystem,
  setFileSystem,
} from '@universalis/engine';
import { QuestCard, QuestCardWrap } from '../src/screens/questSelection/QuestCard.tsx';
import { FilterPopup, activeFilters, clearFilters } from '../src/screens/questSelection/QuestSelectionFilters.tsx';
import {
  buildGitHubIssueUrl,
  daysSince,
  getJustAdded,
  hasSelectedLanguage,
  listQuests,
  localQuestsReady,
  missingExpansionsHidden,
  online,
  packagePath,
  questAction,
  questGetTranslations,
  questLanguages,
  selectedLangs,
  setFilterLang,
  setFilterMissingExpansions,
  setJustAdded,
  setOnlineMode,
  setSort,
  sortOf,
  type ListedQuest,
} from '../src/screens/questSelection/questSelectionModel.ts';

describe('questSelection split modules', () => {
  const prevGame = Game.game;

  afterEach(() => {
    Game.game = prevGame;
    setJustAdded(null);
  });

  function setupGame(mode: QuestListMode = QuestListMode.LOCAL): { game: Game; q: QuestData.Quest } {
    setFileSystem(new VirtualFileSystem());
    Application.applicationDataPath = '/AppData';
    Application.temporaryCachePath = '/Temp';
    Application.streamingAssetsPath = '/StreamingAssets';
    Directory.createDirectory('/StreamingAssets/content');
    Directory.createDirectory('/AppData/Valkyrie/Content');

    const valDict = new DictionaryI18n('English');
    valDict.addEntry('English', 'AUTHORS_SHORT', 'By {0}');
    valDict.addEntry('English', 'FILTER_MISSING_EXPANSIONS_ON', 'Hidden');
    valDict.addEntry('English', 'FILTER_ALL', 'All');
    LocalizationRead.removeDictionary('val');
    LocalizationRead.addDictionary('val', valDict);

    const game = new Game();
    game.gameType.typeName = () => 'MoM';
    game.currentLang = 'English';
    game.cd = new ContentData('/AppData/Valkyrie/Content');
    game.ui = new HeadlessUI();
    Game.game = game;

    const qm = new QuestsManager();
    qm.quest_list_mode = mode;
    game.questsList = qm;

    const qDir = '/Temp/MyQuest';
    Directory.createDirectory(qDir);
    const q = new QuestData.Quest(
      'MyQuest',
      new Map([
        ['format', '21'],
        ['type', 'MoM'],
        ['defaultlanguage', 'English'],
        ['difficulty', '0.5'],
        ['lengthmin', '60'],
        ['lengthmax', '120'],
      ]),
    );
    q.path = qDir;
    q.languages_name = new Map([['English', 'My Quest'], ['Spanish', 'Mi Gesta']]);
    q.languages_synopsys = new Map([['English', 'A spooky night.']]);
    q.languages_authors_short = new Map([['English', 'Alice']]);
    q.latest_update = new Date(Date.now() - 2 * 86_400_000);
    return { game, q };
  }

  it('covers questSelectionModel helpers, sorting, filtering, and listing', () => {
    const { game, q } = setupGame(QuestListMode.LOCAL);
    expect(online()).toBe(false);
    expect(packagePath('MyQuest')).toContain('MyQuest.valkyrie');
    expect(daysSince(new Date(Date.now() - 3 * 86_400_000))).toBeGreaterThanOrEqual(2);

    setJustAdded('MyQuest.valkyrie');
    expect(getJustAdded()).toBe('MyQuest.valkyrie');
    setJustAdded(null);

    expect(questAction(q, true)).toBe('no-entry');
    expect(questAction(q, false)).toBe('play');
    game.questsList.quest_list_mode = QuestListMode.ONLINE;
    expect(online()).toBe(true);
    q.downloaded = true;
    q.update_available = true;
    expect(questAction(q, false)).toBe('update');
    q.update_available = false;
    expect(questAction(q, false)).toBe('play');
    q.downloaded = false;
    expect(questAction(q, false)).toBe('download');

    expect(questLanguages(q)).toEqual(['English', 'Spanish']);
    expect(hasSelectedLanguage(q, new Set(['English']))).toBe(true);
    expect(hasSelectedLanguage(q, new Set(['French']))).toBe(false);
    expect(questGetTranslations(q)).toEqual(['My Quest', 'A spooky night.']);

    game.questsList.quest_list_mode = QuestListMode.LOCAL;
    expect(questGetTranslations(q)[0]).toBeTruthy();

    expect(sortOf()).toEqual({ criteria: 'name', order: 'descending' });
    setSort('author', 'ascending');
    expect(sortOf()).toEqual({ criteria: 'author', order: 'ascending' });

    game.questsList.quest_list_mode = QuestListMode.ONLINE;
    expect(sortOf()).toEqual({ criteria: 'rating', order: 'descending' });
    setSort('date', 'ascending');
    expect(sortOf()).toEqual({ criteria: 'date', order: 'ascending' });

    expect(buildGitHubIssueUrl('https://github.com/user/repo/raw/main/q.valkyrie')).toBe('https://github.com/user/repo/issues');
    expect(buildGitHubIssueUrl('https://example.com/q.valkyrie')).toBeNull();

    setFilterMissingExpansions();
    expect(missingExpansionsHidden()).toBe(true);
    setFilterMissingExpansions();
    expect(missingExpansionsHidden()).toBe(false);

    const wasSelected = selectedLangs().has('English');
    setFilterLang('English');
    expect(selectedLangs().has('English')).toBe(!wasSelected);
    setFilterLang('English');
    expect(selectedLangs().has('English')).toBe(wasSelected);

    // Listing quests in online mode with author and date headings
    q.valid = true;
    if (!selectedLangs().has('English')) setFilterLang('English');
    game.questsList.remote_quests_data = new Map([['MyQuest', q]]);
    game.questsList.getList = () => ['MyQuest'];
    game.questsList.getQuestData = () => q;
    q.downloaded = true;
    q.update_available = true;
    clearFilters();
    if (!selectedLangs().has('English')) setFilterLang('English');
    const resAuthor = listQuests('author', 'ascending', 'My Quest');
    expect(resAuthor.shown.length, JSON.stringify(resAuthor)).toBe(1);
    expect(resAuthor.shown[0]!.heading).toBeTruthy();
    expect(resAuthor.updatable).toEqual(['MyQuest']);

    const resDate = listQuests('date', 'descending', '');
    expect(resDate.shown.length).toBe(1);
    expect(resDate.shown[0]!.heading).toBeTruthy();

    // Test justAdded tracking & missing expansions filtering
    setJustAdded('MyQuest');
    q.packs = ['MissingExp'];
    setFilterMissingExpansions();
    const resFiltered = listQuests('name', 'ascending', '');
    expect(resFiltered.filtered).toBe(1);
    expect(resFiltered.added).toBe('filtered');

    setOnlineMode(true);
    expect(online()).toBe(true);
    setOnlineMode(false);
    expect(online()).toBe(false);
    expect(localQuestsReady()).toBe(false);
  });

  it('renders QuestCard and FilterPopup and exercises activeFilters/clearFilters', () => {
    const { q } = setupGame(QuestListMode.ONLINE);
    const listed: ListedQuest = {
      key: 'MyQuest',
      quest: q,
      name: 'My Quest',
      synopsys: 'A spooky night.',
      packs: [{ id: 'MoM', missing: false }],
      languages: ['English', 'Spanish'],
      stats: { playCount: 12, winRatio: 0.65, avgDuration: 75, rating: 4.2 },
      heading: null,
      action: 'play',
    };
    const cardHtml = renderToStaticMarkup(createElement(QuestCardWrap, { listed, highlighted: true, onSelect: () => {} }));
    expect(cardHtml).toContain('My Quest');
    expect(cardHtml).toContain('EN');

    setFilterLang('English');
    setFilterMissingExpansions();
    expect(activeFilters('test').length).toBeGreaterThan(0);

    const popupHtml = renderToStaticMarkup(createElement(FilterPopup, { close: () => {} }));
    expect(popupHtml).toContain('EN');

    clearFilters();
    expect(activeFilters('')).toEqual([]);
  });
});
