// Tests of the editor's checks and of its graph of what leads to what (packages/engine/src/QuestEditor/checks), on
// small Mansions quests written here. Not ported from Valkyrie, whose Validate button does nothing; the checks come
// from the skills' validators, and tools/battery/checks-compare.ts compares them on every downloaded scenario.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Application, Directory, File, Game, ScenarioFiles, TileSideData, ValkyrieDebug } from '@universalis/engine';
import { checkPackage } from '../packages/engine/src/QuestEditor/checks/PackageChecks.ts';
import { checkQuest, lookups, readQuestForChecks, richTagProblems } from '../packages/engine/src/QuestEditor/checks/QuestChecks.ts';
import { QuestGraph } from '../packages/engine/src/QuestEditor/checks/QuestGraph.ts';
import type { Problem } from '../packages/engine/src/QuestEditor/checks/Problem.ts';
import { createEnvironment, type Environment } from '../tools/battery/environment.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const QUEST = '/AppData/Valkyrie/MoM/Editor/CheckTest';
const NL = '\r\n';

let env: Environment;
let stopLog: () => void;

/** A quest of a game with these data files (name to sections) and English texts. */
function write(files: Record<string, string[]>, english: string[], quest: string[] = [], game: 'MoM' | 'D2E' = 'MoM'): string {
  const folder = game === 'MoM' ? QUEST : '/AppData/Valkyrie/D2E/Editor/CheckTest';
  if (Directory.exists(folder)) Directory.delete(folder, true);
  const data = Object.keys(files);
  const questIni = ['[Quest]', 'format=21', 'type=' + game, 'defaultlanguage=English', 'image=cover.jpg', 'lengthmin=60', 'lengthmax=90', ...quest, '', '[QuestText]', 'Localization.English.txt', '', '[QuestData]', ...data, ''];
  File.writeAllText(folder + '/quest.ini', questIni.join(NL));
  for (const [name, lines] of Object.entries(files)) File.writeAllText(folder + '/' + name, lines.join(NL));
  File.writeAllText(folder + '/Localization.English.txt', ['.,English', 'quest.name,Check test', 'quest.description,A test', 'quest.synopsys,Test', 'quest.authors,Claude', ...english, ''].join(NL));
  File.writeAllBytes(folder + '/cover.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
  return folder + '/quest.ini';
}

function problems(path: string): Problem[] {
  const { files, qd } = readQuestForChecks(path);
  return checkQuest({ game: env.game, files, qd });
}

const codes = (list: Problem[]) => list.map((p) => `${p.level} ${p.code} ${p.where}`);

function writeQuestFiles(
  files: Record<string, string[]>,
  english: string[],
  questLines: string[] = [],
  dir = QUEST,
  game: 'MoM' | 'D2E' = 'MoM',
  extraTextFiles: Record<string, string[]> = {},
): string {
  if (Directory.exists(dir)) Directory.delete(dir, true);
  Directory.createDirectory(dir);
  const data = Object.keys(files);
  const textFiles = ['Localization.English.txt', ...Object.keys(extraTextFiles)];
  const questIni = [
    '[Quest]',
    ...(questLines.some((l) => l.startsWith('format=')) ? [] : ['format=21']),
    ...(questLines.some((l) => l.startsWith('type=')) ? [] : ['type=' + game]),
    ...(questLines.some((l) => l.startsWith('defaultlanguage=')) ? [] : ['defaultlanguage=English']),
    ...(questLines.some((l) => l.startsWith('minhero=')) ? [] : ['minhero=1']),
    ...(questLines.some((l) => l.startsWith('maxhero=')) ? [] : ['maxhero=4']),
    ...(questLines.some((l) => l.startsWith('image=')) ? [] : ['image=cover.jpg']),
    ...(questLines.some((l) => l.startsWith('lengthmin=')) ? [] : ['lengthmin=60']),
    ...(questLines.some((l) => l.startsWith('lengthmax=')) ? [] : ['lengthmax=90']),
    ...questLines,
    '',
    '[QuestText]',
    ...textFiles,
    '',
    '[QuestData]',
    ...data,
    '',
  ];
  File.writeAllText(dir + '/quest.ini', questIni.join(NL));
  for (const [name, lines] of Object.entries(files)) {
    File.writeAllText(dir + '/' + name, lines.join(NL));
  }
  File.writeAllText(
    dir + '/Localization.English.txt',
    [
      '.,English',
      'quest.name,Cov Test',
      'quest.description,Line 1\\nLine 2',
      'quest.synopsys,Short summary',
      'quest.authors,Author One\\r\\nAuthor Two',
      'quest.authors_short,A1',
      ...english,
      '',
    ].join(NL),
  );
  for (const [name, lines] of Object.entries(extraTextFiles)) {
    File.writeAllText(dir + '/' + name, lines.join(NL));
  }
  File.writeAllBytes(dir + '/cover.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
  return dir + '/quest.ini';
}

function missingAndUnexpected(
  probs: readonly Problem[],
  present: readonly string[],
  absent: readonly string[] = [],
): { missing: string[]; unexpected: string[] } {
  const codesSet = new Set(probs.map((p) => p.code));
  return {
    missing: present.filter((c) => !codesSet.has(c)),
    unexpected: absent.filter((c) => codesSet.has(c)),
  };
}

/** A quest that starts, can end in victory, defeat and time, and has nothing wrong. */
const GOOD_EVENTS = [
  '[EventStart]', 'trigger=EventStart', 'display=false', 'buttons=1', 'event1=EventIntro', 'add=TileHall TokenLook', 'operations=$mythosMinor,=,1', '',
  '[EventIntro]', 'buttons=1', 'event1=EventNothing', '',
  '[EventNothing]', 'display=false', '',
  '[TokenLook]', 'type=TokenSearch', 'xposition=1.75', 'yposition=1.75', 'buttons=1', 'event1=EventWin', '',
  '[EventWin]', 'buttons=1', 'remove=TokenLook', 'operations=$end,=,1', '',
  '[EventDead]', 'trigger=Eliminated', 'buttons=1', 'operations=$end,=,1', '',
  '[EventTime]', 'trigger=EndRound', 'vartests=VarOperation:#round,>=,10', 'buttons=1', 'operations=$end,=,1', '',
];
const GOOD_TEXTS = ['EventIntro.text,Welcome', 'EventIntro.button1,Go', 'TokenLook.text,A desk', 'TokenLook.button1,Search', 'EventWin.text,You win', 'EventWin.button1,End', 'EventDead.text,Dead', 'EventDead.button1,End', 'EventTime.text,Too late', 'EventTime.button1,End'];
const TILES = ['[TileHall]', 'side=TileSideAlley1', 'xposition=0', 'yposition=0', ''];

describe('QuestChecksTests', () => {
  beforeAll(() => {
    env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);
  }, 120_000);

  beforeEach(() => {
    Application.fatalErrors.length = 0;
    stopLog = ValkyrieDebug.onLog(() => {});
  });

  afterEach(() => {
    stopLog();
  });

  it('Graph_LinksReachEndingsAndLoops', () => {
    const path = write(
      {
        'events.ini': [
          ...GOOD_EVENTS,
          '[EventLoopA]', 'trigger=StartRound', 'buttons=1', 'event1=EventLoopB', '',
          '[EventLoopB]', 'buttons=1', 'event1=EventLoopA', '',
          '[EventAlone]', 'buttons=1', '',
        ],
        'tiles.ini': TILES,
      },
      GOOD_TEXTS,
    );
    const { qd, files } = readQuestForChecks(path);
    const graph = new QuestGraph(qd!.components, files.texts);
    expect(graph.outgoing.get('EventStart')!.map((l) => `${l.kind} ${l.to}`)).toEqual(['button EventIntro', 'add TileHall', 'add TokenLook']);
    expect(graph.incoming.get('EventWin')!.map((l) => l.from)).toEqual(['TokenLook']);
    const reached = graph.reachable();
    expect([...reached].sort()).toEqual(['EventDead', 'EventIntro', 'EventLoopA', 'EventLoopB', 'EventNothing', 'EventStart', 'EventTime', 'EventWin', 'TileHall', 'TokenLook']);
    expect(reached.has('EventAlone')).toBe(false);
    expect(graph.endings()).toEqual(['EventWin', 'EventDead', 'EventTime']);
    expect(graph.leadsToEnd('TokenLook')).toBe(true);
    expect(graph.leadsToEnd('EventIntro')).toBe(false);
    expect(graph.loops()).toEqual([['EventLoopA', 'EventLoopB']]);
    expect(graph.written.get('$end')!.map((u) => u.component)).toEqual(['EventWin', 'EventDead', 'EventTime']);
    expect(graph.read.get('#round')!.map((u) => `${u.component} ${u.how}`)).toEqual(['EventTime test']);
  });

  it('Graph_VariablesShownInTexts', () => {
    const path = write({ 'events.ini': [...GOOD_EVENTS, '[EventCount]', 'buttons=1', 'operations=clues,+,1', ''] }, [
      ...GOOD_TEXTS,
      'EventCount.text,You have {var:clues} clues',
      'EventCount.button1,{var:clues}',
      'EventWin.button2,{var:clues} and {var:#round}',
    ]);
    const { qd, files } = readQuestForChecks(path);
    const graph = new QuestGraph(qd!.components, files.texts);
    expect([...graph.shown.get('clues')!]).toEqual(['EventCount', 'EventWin']);
    expect([...graph.shown.get('#round')!]).toEqual(['EventWin']);
    // A text that shows a variable does not test it
    expect(graph.read.has('clues')).toBe(false);
  });

  it('Graph_EventsOfATriggerRunLastFirst', () => {
    const path = write({ 'events.ini': ['[EventA]', 'trigger=StartRound', '', '[EventB]', 'trigger=StartRound', ''] }, []);
    const { qd } = readQuestForChecks(path);
    expect(new QuestGraph(qd!.components).triggered('StartRound')).toEqual(['EventB', 'EventA']);
  });

  it('Graph_ReadingOrder_TheTreeOpenedAllTheWay', () => {
    const path = write(
      {
        'events.ini': [
          '[EventStart]', 'trigger=EventStart', 'buttons=2', 'event1=EventLeft', 'event2=EventRight', 'add=TokenLook', '',
          '[EventLeft]', 'buttons=1', 'event1=EventEnd', 'operations=@door,=,1', '',
          '[EventRight]', 'buttons=1', 'event1=EventLeft', '',
          '[EventEnd]', 'buttons=1', 'operations=$end,=,1', '',
          '[TokenLook]', 'type=TokenSearch', 'xposition=1', 'yposition=1', 'buttons=1', 'event1=EventRight', '',
          '[EventOpens]', 'trigger=Vardoor', 'buttons=1', '',
          '[EventRound]', 'trigger=StartRound', 'buttons=1', 'add=SpawnCultist', '',
          '[SpawnCultist]', 'monster=MonsterCultist', 'buttons=1', '',
          '[EventDefeated]', 'trigger=DefeatedSpawnCultist', 'buttons=1', '',
          '[EventAfter]', 'buttons=1', '',
          '[EventAlone]', 'buttons=1', 'event1=EventAfter', '',
        ],
        'tiles.ini': TILES,
      },
      [],
    );
    const { qd } = readQuestForChecks(path);
    const order = new QuestGraph(qd!.components).readingOrder();
    // Each trigger's events, EventStart's first, each followed by what it leads to: its buttons' events, what it adds,
    // the events a variable it sets starts and those its defeat starts; each once
    expect(order.reached).toEqual(['EventStart', 'EventLeft', 'EventEnd', 'EventOpens', 'EventRight', 'TokenLook', 'EventRound', 'SpawnCultist', 'EventDefeated']);
    // Then what nothing reaches, in the quest's order but those that nothing leads to first
    expect(order.loose).toEqual(['EventAlone', 'EventAfter', 'TileHall']);
    expect(order.reached.length + order.loose.length).toBe(qd!.components.size);
  });

  it('GoodQuest_HasNothingButHints', () => {
    const found = problems(write({ 'events.ini': GOOD_EVENTS, 'tiles.ini': TILES }, GOOD_TEXTS));
    expect(found.filter((p) => p.level !== 'hint')).toEqual([]);
  });

  it('AddOfAMissingComponent_BreaksValkyrie', () => {
    const events = GOOD_EVENTS.map((l) => (l === 'add=TileHall TokenLook' ? 'add=TileHall TokenLook TokenNope' : l));
    const found = problems(write({ 'events.ini': events, 'tiles.ini': TILES }, GOOD_TEXTS));
    expect(found).toContainEqual({ level: 'breaks', code: 'add-missing', where: 'EventStart', key: 'add', params: { target: 'TokenNope' } });
  });

  it('ButtonWithoutLabelAndEventWithoutText', () => {
    const texts = GOOD_TEXTS.filter((t) => !t.startsWith('EventIntro.'));
    const found = codes(problems(write({ 'events.ini': GOOD_EVENTS, 'tiles.ini': TILES }, texts)));
    expect(found).toContain('wrong button-no-label EventIntro');
    expect(found).toContain('hint event-no-text EventIntro');
  });

  it('KeyInOtherLetterCase_IsLostOnSaving', () => {
    const events = GOOD_EVENTS.map((l) => (l === 'type=TokenSearch' ? 'type=TokenSearch\r\ntokenSize=small' : l));
    const found = problems(write({ 'events.ini': events, 'tiles.ini': TILES }, GOOD_TEXTS));
    expect(found).toContainEqual({ level: 'breaks', code: 'key-letter-case', where: 'TokenLook', key: 'tokenSize', params: { key: 'tokenSize', fix: 'tokensize' } });
  });

  it('UIThatNeverGoes_BlocksThePhase_UnlessItEndsTheGame', () => {
    const ui = ['[UIBanner]', 'image=cover.jpg', 'buttons=1', 'event1=EventNothing', ''];
    const events = GOOD_EVENTS.map((l) => (l === 'add=TileHall TokenLook' ? 'add=TileHall TokenLook UIBanner' : l));
    expect(codes(problems(write({ 'events.ini': events, 'tiles.ini': TILES, 'ui.ini': ui }, [...GOOD_TEXTS, 'UIBanner.button1,Close'])))).toContain('wrong ui-stays UIBanner');
    const ending = GOOD_EVENTS.map((l) => (l === 'remove=TokenLook' ? 'remove=TokenLook\r\nadd=UIBanner' : l));
    expect(codes(problems(write({ 'events.ini': ending, 'tiles.ini': TILES, 'ui.ini': ui }, [...GOOD_TEXTS, 'UIBanner.button1,Close'])))).not.toContain('wrong ui-stays UIBanner');
  });

  it('Files_AComponentInTwoFilesAndALineOfSpaces', () => {
    const found = codes(problems(write({ 'events.ini': GOOD_EVENTS, 'tiles.ini': TILES, 'more.ini': ['[EventIntro]', '   ', 'buttons=1', ''] }, GOOD_TEXTS)));
    expect(found).toContain('breaks component-twice EventIntro');
    expect(found).toContain('breaks ini-space-line more.ini');
  });

  it('Texts_MixedLineEndingsAndAComponentMarkThatIsNotThere', () => {
    const path = write({ 'events.ini': GOOD_EVENTS, 'tiles.ini': TILES }, [...GOOD_TEXTS, 'EventNothing.text,See {c:TileNope}']);
    const text = File.readAllText(QUEST + '/Localization.English.txt');
    File.writeAllText(QUEST + '/Localization.English.txt', text.replace('EventWin.text,You win\r\n', 'EventWin.text,You win\n'));
    const found = codes(problems(path));
    expect(found).toContain('breaks text-line-endings-mixed Localization.English.txt');
    expect(found).toContain('wrong text-component-missing texts English');
  });

  it('QuestSection_FormatTypeAndLanguage', () => {
    const path = write({ 'events.ini': GOOD_EVENTS, 'tiles.ini': TILES }, GOOD_TEXTS);
    File.writeAllText(QUEST + '/quest.ini', File.readAllText(QUEST + '/quest.ini').replace('format=21', 'format=30').replace('type=MoM', 'type=D2E').replace('defaultlanguage=English', 'defaultlanguage=Klingon'));
    const found = codes(problems(path));
    expect(found).toContain('breaks format-out-of-range [Quest]');
    expect(found).toContain('breaks type-wrong [Quest]');
    expect(found).toContain('breaks default-language-unknown [Quest]');
    expect(found).toContain('breaks default-language-no-file [Quest]');
  });

  it('Variables_TriggersAndNamesThatOnlyDifferInCase', () => {
    const events = [...GOOD_EVENTS, '[EventSet]', 'buttons=1', 'operations=@door,=,1 counter,+,1 Counter,+,1', '', '[EventLook]', 'buttons=1', 'vartests=VarOperation:flag,==,1', ''];
    const found = problems(write({ 'events.ini': events, 'tiles.ini': TILES }, GOOD_TEXTS));
    expect(found).toContainEqual({ level: 'wrong', code: 'var-trigger-none', where: '', params: { variable: '@door' } });
    expect(found).toContainEqual({ level: 'wrong', code: 'var-letter-case', where: '', params: { variables: 'Counter counter' } });
    expect(found).toContainEqual({ level: 'hint', code: 'var-never-set', where: '', params: { variable: 'flag', where: 'EventLook' } });
  });

  it('Variables_AndAndOrWithoutBrackets', () => {
    // VarManager.Test reads them from left to right with no precedence: "a OR b AND c" is "(a OR b) AND c"
    const mixed = 'VarOperation:alpha,==,1 VarTestsLogicalOperator:OR VarOperation:beta,==,1 VarTestsLogicalOperator:AND VarOperation:gamma,==,1';
    const grouped = 'VarTestsParenthesis:( VarOperation:alpha,==,1 VarTestsLogicalOperator:OR VarOperation:beta,==,1 VarTestsParenthesis:) VarTestsLogicalOperator:AND VarOperation:gamma,==,1';
    const inside = 'VarOperation:gamma,==,1 VarTestsLogicalOperator:AND VarTestsParenthesis:( VarOperation:alpha,==,1 VarTestsLogicalOperator:OR VarOperation:beta,==,1 VarTestsLogicalOperator:AND VarOperation:gamma,==,2 VarTestsParenthesis:)';
    const events = [...GOOD_EVENTS, '[EventA]', 'vartests=' + mixed, '', '[EventB]', 'vartests=' + grouped, '', '[EventC]', 'vartests=' + inside, ''];
    const found = problems(write({ 'events.ini': events, 'tiles.ini': TILES }, GOOD_TEXTS)).filter((p) => p.code === 'test-and-or-mixed');
    expect(found).toEqual([
      { level: 'wrong', code: 'test-and-or-mixed', where: 'EventA', key: 'vartests' },
      { level: 'wrong', code: 'test-and-or-mixed', where: 'EventC', key: 'vartests' },
    ]);
  });

  it('Texts_LookupsAsValkyrieReadsThem', () => {
    const dictionaries = ['ffg', 'val', 'qst'];
    // DictQuery: with brackets inside, the key is what comes before the first ':' outside them
    expect(lookups('A {qst:EventIntro.text} and {qst:Count:{0}:{var:x}}, {ffg:X}', dictionaries)).toEqual([
      { dict: 'qst', key: 'EventIntro.text' },
      { dict: 'qst', key: 'Count' },
      { dict: 'ffg', key: 'X' },
    ]);
    // DictLookup looks for the end from the second character on, so "{qst:}" is never closed; "{qst" is no lookup
    expect(lookups('{qst:}', dictionaries)).toEqual([{ dict: 'qst', key: null }]);
    expect(lookups('Lost {qst', dictionaries)).toEqual([]);
    const texts = [...GOOD_TEXTS.filter((t) => !t.startsWith('EventTime.text')), 'EventTime.text,Too late {qst:EventDead.text', 'EventNothing.text,{qst:EventWin.text} {qst:EventNope.text}'];
    const found = problems(write({ 'events.ini': GOOD_EVENTS, 'tiles.ini': TILES }, texts));
    expect(found).toContainEqual({ level: 'breaks', code: 'text-mark-unclosed', where: 'texts English', key: 'EventTime.text', params: { key: 'EventTime.text', dict: 'qst' } });
    expect(found.filter((p) => p.code === 'text-key-missing')).toEqual([
      { level: 'hint', code: 'text-key-missing', where: 'texts English', key: 'EventNothing.text', params: { key: 'EventNothing.text', name: 'EventNope.text' } },
    ]);
  });

  it('Texts_RichTextTagsOutOfPlace', () => {
    // As the skill's validator reads them, in any letter case: a close with nothing open to close, one that closes
    // before a tag opened inside it (which is closed with it, so its own close has nothing left), tags never closed,
    // colours that are neither #RGB(A), #RRGGBB(AA) nor one of Unity's names, and good ones in quotes
    expect(richTagProblems('<b>Margaret</b> <color=#7CFC00>«Ganas 1{clue}»</color> <COLOR=Red><i>x</i></color> <color=#BDB76B>━━━━⊱⋆⊰━━━━</color>')).toEqual([]);
    expect(richTagProblems('<B>A</b> </i> <b><i>B</b></i> <color=crimson>C</color> <color="#FFD700">D</color> <size=30>E')).toEqual([
      { kind: 'stray', tag: 'i', detail: '' },
      { kind: 'crossed', tag: 'b', detail: 'i' },
      { kind: 'stray', tag: 'i', detail: '' },
      { kind: 'colour', tag: 'color', detail: 'crimson' },
      { kind: 'quoted', tag: 'color', detail: '"#FFD700"' },
      { kind: 'unclosed', tag: 'size', detail: '' },
    ]);
    const texts = [...GOOD_TEXTS.filter((t) => !t.startsWith('EventWin.text')), 'EventWin.text,<i>You win</b> <color=crimson>now'];
    const found = problems(write({ 'events.ini': GOOD_EVENTS, 'tiles.ini': TILES }, texts)).filter((p) => /^text-(tag|colour)-/.test(p.code));
    const where = { where: 'texts English', key: 'EventWin.text' };
    expect(found).toEqual([
      { level: 'wrong', code: 'text-tag-stray', ...where, params: { key: 'EventWin.text', tag: 'b' } },
      { level: 'wrong', code: 'text-colour-unknown', ...where, params: { key: 'EventWin.text', colour: 'crimson' } },
      { level: 'hint', code: 'text-tag-unclosed', ...where, params: { key: 'EventWin.text', tag: 'i' } },
      { level: 'hint', code: 'text-tag-unclosed', ...where, params: { key: 'EventWin.text', tag: 'color' } },
    ]);
  });

  it('Explore_SaysThatWhoExploredMayMoveIn', () => {
    // As the official app ends its explorations, and the skill's validator looks for it in what follows the token
    const explore = ['[TokenDoor]', 'type=TokenExplore', 'xposition=0', 'yposition=0', 'buttons=1', 'event1=EventReveal', '', '[EventReveal]', 'buttons=1', 'event1=EventSetUp', '', '[EventSetUp]', 'buttons=1', ''];
    const events = [...GOOD_EVENTS.map((l) => (l === 'add=TileHall TokenLook' ? 'add=TileHall TokenLook TokenDoor' : l)), ...explore];
    const texts = [...GOOD_TEXTS, 'TokenDoor.text,A door', 'TokenDoor.button1,Explore', 'EventReveal.text,The study', 'EventReveal.button1,Go on', 'EventSetUp.button1,Go on'];
    const silent = problems(write({ 'events.ini': events, 'tiles.ini': TILES }, [...texts, 'EventSetUp.text,<color=#FFD700>⪻Place a search token⪼</color>']));
    expect(silent.filter((p) => p.code === 'explore-no-move')).toEqual([{ level: 'hint', code: 'explore-no-move', where: '', params: { count: 1, tokens: 'TokenDoor' } }]);
    const said = problems(write({ 'events.ini': events, 'tiles.ini': TILES }, [...texts, 'EventSetUp.text,<color=#7CFC00>«You may move 1 space into the explored area»</color>']));
    expect(said.filter((p) => p.code === 'explore-no-move')).toEqual([]);
  });

  it('Tiles_NamedByTheirOfficialName', () => {
    // The table has to know which piece to take: as the skill's validator reads it, a tile an event adds is named when
    // some text, in any language, has {c:} of a tile of the same side, or the side's {ffg:} key
    const hint = (tiles: string[], texts: string[], events = GOOD_EVENTS) =>
      problems(write({ 'events.ini': events, 'tiles.ini': tiles }, texts)).filter((p) => p.code === 'tile-not-named');
    expect(hint(TILES, GOOD_TEXTS)).toEqual([{ level: 'hint', code: 'tile-not-named', where: '', params: { count: 1, tiles: 'TileHall' } }]);
    const intro = (text: string) => GOOD_TEXTS.map((t) => (t.startsWith('EventIntro.text,') ? 'EventIntro.text,' + text : t));
    expect(hint(TILES, intro('<color=#FFD700>⪻Place the {c:TileHall} tile⪼</color>'))).toEqual([]);
    expect(hint(TILES, intro('Add the {ffg:TILE_ALLEY_1_MAD20} tile.'))).toEqual([]);
    // Another tile of the same side, named, says which piece it is; one no event adds is not on the table
    const more = [...TILES, '[TileHall2]', 'side=TileSideAlley1', 'xposition=7', 'yposition=0', '', '[TileStudy]', 'side=TileSideStudy', 'xposition=0', 'yposition=7', '', '[TileUnused]', 'side=TileSideAttic', 'xposition=14', 'yposition=0', ''];
    const events = GOOD_EVENTS.map((l) => (l === 'remove=TokenLook' ? 'remove=TokenLook\r\nadd=TileHall2 TileStudy' : l));
    expect(hint(more, intro('Place the {c:TileHall} tile.'), events)).toEqual([{ level: 'hint', code: 'tile-not-named', where: '', params: { count: 1, tiles: 'TileStudy' } }]);
    expect(hint(more, intro('Place the {c:TileHall2} and {c:TileStudy} tiles.'), events)).toEqual([]);
  });

  it('Texts_SayNothingTheAppShows', () => {
    // Where something goes, the app's map shows: a phrase that sends the table to it says nothing, as the skill's
    // validator finds it, in Spanish and English
    const hint = (text: string) =>
      problems(write({ 'events.ini': GOOD_EVENTS, 'tiles.ini': TILES }, GOOD_TEXTS.map((t) => (t.startsWith('EventIntro.text,') ? 'EventIntro.text,' + text : t)))).filter((p) => p.code === 'text-app-shown');
    const where = { where: 'texts English', key: 'EventIntro.text' };
    expect(hint('Coloca la loseta de la calle como se ve en la app: empezáis en el espacio marcado')).toEqual([{ level: 'hint', code: 'text-app-shown', ...where, params: { key: 'EventIntro.text', phrase: 'como se ve en la app' } }]);
    expect(hint('Coloca el pasillo, tal y como aparece en la aplicación.')).toEqual([{ level: 'hint', code: 'text-app-shown', ...where, params: { key: 'EventIntro.text', phrase: 'tal y como aparece en la aplicación' } }]);
    expect(hint('Place the hall as shown in the app.')).toEqual([{ level: 'hint', code: 'text-app-shown', ...where, params: { key: 'EventIntro.text', phrase: 'as shown in the app' } }]);
    // The official formulas, and the app's menus a text sends to, are not that
    expect(hint('Coloca el módulo {c:TileHall} y una ficha de Pared en el lugar señalado. Coloca a los investigadores como se indica.')).toEqual([]);
    expect(hint('Puedes leer el diario en el menú de Objetos de la aplicación.')).toEqual([]);
  });

  it('Start_SaysHowManyCluesEachInvestigatorBeginsWith', () => {
    // As nearly every scenario does when it places the investigators, and the skill's validator looks for it in what
    // EventStart starts and what follows it: events, the UI elements they add and those elements' buttons, in any
    // language and through a {qst:} lookup, but not tokens, which are pressed later
    const hint = (events: string[], texts: string[]) =>
      problems(write({ 'events.ini': events, 'tiles.ini': TILES }, texts)).filter((p) => p.code === 'start-no-clues');
    expect(hint(GOOD_EVENTS, GOOD_TEXTS)).toEqual([{ level: 'hint', code: 'start-no-clues', where: '' }]);
    const intro = (text: string) => GOOD_TEXTS.map((t) => (t.startsWith('EventIntro.text,') ? 'EventIntro.text,' + text : t));
    expect(hint(GOOD_EVENTS, intro('Welcome. Each investigator begins with two Clues.'))).toEqual([]);
    expect(hint(GOOD_EVENTS, intro('<color=#7CFC00>«Cada investigador comienza con 2{clue}»</color>'))).toEqual([]);
    expect(hint(GOOD_EVENTS, intro('Cada investigador empieza con 2 Pistas.'))).toEqual([]);
    expect(hint(GOOD_EVENTS, intro('Empezáis sin Pistas.'))).toEqual([]);
    expect(hint(GOOD_EVENTS, intro('{qst:StartClues}'))).toEqual([{ level: 'hint', code: 'start-no-clues', where: '' }]);
    expect(hint(GOOD_EVENTS, [...intro('{qst:StartClues}'), 'StartClues,You begin with 1 Clue'])).toEqual([]);
    // Words about clues with no number are not the clues they begin with
    expect(hint(GOOD_EVENTS, intro('You follow the clue of the killer.'))).toEqual([{ level: 'hint', code: 'start-no-clues', where: '' }]);
    // Through a UI element the start adds, and the event its button goes on to
    const ui = GOOD_EVENTS.map((l) => (l === 'event1=EventIntro' ? 'event1=' : l === 'add=TileHall TokenLook' ? 'add=TileHall TokenLook UISplash' : l));
    const splash = [...ui, '[UISplash]', 'xposition=0', 'yposition=0', 'buttons=1', 'event1=EventIntro', ''];
    expect(hint(splash, [...GOOD_TEXTS, 'UISplash.uitext,Go on'])).toEqual([{ level: 'hint', code: 'start-no-clues', where: '' }]);
    expect(hint(splash, [...intro('Each investigator starts with 1 Clue.'), 'UISplash.uitext,Go on'])).toEqual([]);
    expect(hint(splash, [...GOOD_TEXTS, 'UISplash.uitext,Each investigator starts with 3 {clue}'])).toEqual([]);
    // A token's text is pressed later: it does not count
    expect(hint(GOOD_EVENTS, GOOD_TEXTS.map((t) => (t.startsWith('TokenLook.text,') ? 'TokenLook.text,You gain 2 Clues' : t)))).toEqual([
      { level: 'hint', code: 'start-no-clues', where: '' },
    ]);
  });

  it('UI_ClearOfThePhaseBar', () => {
    // Mansions' phase bar takes the bottom 2.5 of the screen's 30 units from the first tile on, the phase's name from
    // 28.2 (NextStageButton): a button or a text that goes down there, as the skill's validator measures it
    const ui = (name: string, lines: string[]) => [`[${name}]`, 'buttons=1', 'event1=EventWin', ...lines, ''];
    const events = [
      ...GOOD_EVENTS.map((l) => (l === 'add=TileHall TokenLook' ? 'add=TileHall TokenLook UILow UIEdge UIHigh UIBack UIWide UIBottom UIPicture' : l)),
      // centred, in screen heights: 0.5 + 0.462 ± 0.029, over the name; 0.5 + 0.39 ± 0.029, into the bar; 0.37, clear
      ...ui('UILow', ['image=', 'vunits=true', 'size=0.058', 'yposition=0.462', 'textaspect=4.4']),
      ...ui('UIEdge', ['image=', 'vunits=true', 'size=0.058', 'yposition=0.4', 'textaspect=4.4']),
      ...ui('UIHigh', ['image=', 'vunits=true', 'size=0.058', 'yposition=0.37', 'textaspect=4.4']),
      // a background as high as the screen is not in the way
      ...ui('UIBack', ['image=', 'vunits=true', 'size=1']),
      // in screen widths (16:9): 0.2 wide and 0.2 / 5 high, its centre at 0.5 + 0.25 · 16/9
      ...ui('UIWide', ['image=', 'size=0.2', 'textaspect=5', 'yposition=0.25']),
      // from the bottom edge: 0.02 above it
      ...ui('UIBottom', ['image=', 'vunits=true', 'size=0.05', 'valign=bottom', 'yposition=0.02']),
      // a picture measured in widths: its height depends on its pixels
      ...ui('UIPicture', ['image=img/button.png', 'size=0.1', 'yposition=0.45']),
      // Only before the first tile: the prologue's button never meets the bar
      '[EventPrologue]', 'trigger=EventStart', 'buttons=0', 'add=UIPrologue', '',
      ...ui('UIPrologue', ['image=', 'vunits=true', 'size=0.058', 'yposition=0.462', 'textaspect=4.4']),
    ];
    const texts = [...GOOD_TEXTS, ...['UILow', 'UIEdge', 'UIHigh', 'UIBack', 'UIWide', 'UIBottom', 'UIPicture', 'UIPrologue'].map((n) => `${n}.uitext,Go on`)];
    const found = problems(write({ 'events.ini': events, 'tiles.ini': TILES }, texts)).filter((p) => p.code.includes('phase-bar'));
    expect(found).toEqual([
      { level: 'wrong', code: 'ui-over-phase-bar', where: 'UILow', key: 'yposition', params: { percent: '99', y: '0.371' } },
      { level: 'hint', code: 'ui-near-phase-bar', where: 'UIEdge', key: 'yposition', params: { percent: '93', y: '0.371' } },
      { level: 'wrong', code: 'ui-over-phase-bar', where: 'UIWide', key: 'yposition', params: { percent: '98', y: '0.205' } },
      { level: 'wrong', code: 'ui-over-phase-bar', where: 'UIBottom', key: 'yposition', params: { percent: '98', y: '0.1' } },
    ]);
  });

  it('Tiles_BothSidesOfOnePiece', () => {
    // TileSideAlley1 is printed on the back of TileSideBedroom1
    const tiles = [...TILES, '[TileBedroom]', 'side=TileSideBedroom1', 'xposition=10', 'yposition=0', ''];
    const found = problems(write({ 'events.ini': GOOD_EVENTS, 'tiles.ini': tiles }, GOOD_TEXTS));
    expect(found).toContainEqual({ level: 'hint', code: 'tile-both-sides', where: '', params: { side: 'TileSideAlley1', reverse: 'TileSideBedroom1' } });
    expect(found.filter((p) => p.code === 'tile-both-sides')).toHaveLength(1);
  });

  it('Puzzle_APictureCutForAnotherGrid', () => {
    const puzzle = (level: number, alt: number) => ['[PuzzleSuspects]', 'class=image', 'image=PuzzleTheUsualSuspects', `puzzlelevel=${level}`, `puzzlealtlevel=${alt}`, 'buttons=1', ''];
    const texts = [...GOOD_TEXTS, 'PuzzleSuspects.text,Put it together', 'PuzzleSuspects.button1,Done'];
    const wrong = problems(write({ 'events.ini': [...GOOD_EVENTS, ...puzzle(3, 3)], 'tiles.ini': TILES }, texts));
    expect(wrong).toContainEqual({ level: 'hint', code: 'puzzle-image-grid', where: 'PuzzleSuspects', key: 'puzzlelevel', params: { image: 'PuzzleTheUsualSuspects', grid: '4x2', used: '3x3' } });
    const right = problems(write({ 'events.ini': [...GOOD_EVENTS, ...puzzle(4, 2)], 'tiles.ini': TILES }, texts));
    expect(codes(right).filter((c) => c.includes('puzzle-image-grid'))).toEqual([]);
  });
});

describe('QuestChecksTests (Descent)', () => {
  beforeAll(() => {
    env = createEnvironment('D2E', join(root, 'packages', 'engine', 'data'), []);
  }, 120_000);

  beforeEach(() => {
    Application.fatalErrors.length = 0;
    stopLog = ValkyrieDebug.onLog(() => {});
  });

  afterEach(() => {
    stopLog();
  });

  const START = ['[EventStart]', 'trigger=EventStart', 'display=false', 'buttons=1', 'add=TileOne', ''];
  const PLACES = ['[MPlaceA]', 'xposition=0', 'yposition=0', '', '[MPlaceB]', 'xposition=1', 'yposition=0', ''];

  it('Spawn_APlacementForEveryNumberOfHeroes_ButForALieutenant', () => {
    const spawns = [
      '[SpawnGoblins]', 'monster=MonsterGoblinArcher', 'xposition=0', 'yposition=0', 'placement2=MPlaceA', 'placement3=MPlaceA MPlaceB', 'buttons=1', '',
      '[SpawnQuiet]', 'monster=MonsterGoblinArcher', 'display=false', 'placement2=MPlaceA', 'buttons=1', '',
      '[SpawnSplig]', 'monster=MonsterSplig', 'xposition=2', 'yposition=0', 'placement2=MPlaceB', 'buttons=1', '',
    ];
    const tiles = ['[TileOne]', 'side=TileSide1A', 'xposition=0', 'yposition=0', ''];
    const found = problems(write({ 'events.ini': [...START, ...spawns], 'mplaces.ini': PLACES, 'tiles.ini': tiles }, [], ['minhero=1', 'maxhero=4'], 'D2E'));
    expect(found.filter((p) => p.code === 'spawn-placement-heroes')).toEqual([
      { level: 'hint', code: 'spawn-placement-heroes', where: 'SpawnGoblins', key: 'placement1', params: { heroes: 1 } },
      { level: 'hint', code: 'spawn-placement-heroes', where: 'SpawnGoblins', key: 'placement4', params: { heroes: 4 } },
    ]);
  });

  it('Tiles_OnlyANumberedPieceIsUnique', () => {
    const tiles = [
      '[TileOne]', 'side=TileSide1A', 'xposition=0', 'yposition=0', '',
      '[TileBack]', 'side=1B', 'xposition=10', 'yposition=0', '',
      '[TileCap1]', 'side=TileSideCapA', 'xposition=20', 'yposition=0', '',
      '[TileCap2]', 'side=TileSideCapA', 'xposition=30', 'yposition=0', '',
      '[TileCap3]', 'side=TileSideCapB', 'xposition=40', 'yposition=0', '',
    ];
    const found = problems(write({ 'events.ini': START, 'tiles.ini': tiles }, [], [], 'D2E'));
    expect(found.filter((p) => p.code.startsWith('tile-both') || p.code === 'tile-side-twice')).toEqual([
      { level: 'hint', code: 'tile-both-sides', where: '', params: { side: 'TileSide1A', reverse: 'TileSide1B' } },
    ]);
  });

  it('Package_WhatAChangeOfQuestReachesAndTheFameOfItems', () => {
    const package_ = (start: string[]) => {
      const events = ['[EventStart]', 'trigger=EventStart', 'buttons=1', 'event1=Second/quest.ini', ...start, '', '[QItemShop]', 'traits=act1', 'starting=False', ''];
      const path = write({ 'events.ini': events }, ['EventStart.text,Go', 'EventStart.button1,On'], [], 'D2E');
      const folder = path.substring(0, path.length - '/quest.ini'.length);
      const sub = (name: string, language: string) => {
        File.writeAllText(`${folder}/${name}/quest.ini`, ['[Quest]', 'format=21', 'type=D2E', `defaultlanguage=${language}`, 'hidden=True', '', '[QuestText]', `Localization.${language}.txt`, '', '[QuestData]', 'events.ini', ''].join(NL));
        File.writeAllText(`${folder}/${name}/events.ini`, ['[EventStart]', 'trigger=EventStart', 'buttons=1', 'operations=$end,=,1', ''].join(NL));
        File.writeAllText(`${folder}/${name}/Localization.${language}.txt`, [`.,${language}`, 'EventStart.text,Fin', 'EventStart.button1,Fin', ''].join(NL));
        return `${folder}/${name}/quest.ini`;
      };
      const quests = [path, sub('Second', 'Spanish'), sub('Unused', 'English')].map((q) => ({ game: env.game, ...readQuestForChecks(q), root: folder }));
      return checkPackage(env.game, quests);
    };
    // Quest.ChangeQuest reads the player's language and English, not Second's Spanish; and with no fame threshold set,
    // the items drawn by traits come from the legendary ones only
    expect(package_([])).toEqual([
      { level: 'hint', code: 'package-not-reached', where: 'Unused' },
      { level: 'wrong', code: 'package-english', where: '', params: { count: 1, example: 'Second', language: 'Spanish' } },
      { level: 'wrong', code: 'package-fame', where: '', params: { items: 'QItemShop' } },
    ]);
    // The thresholds come after the main quest drew its items, until $restock draws them again
    expect(package_(['operations=$%famenoteworthy,=,5']).filter((p) => p.code.startsWith('package-fame'))).toEqual([
      { level: 'wrong', code: 'package-fame-load', where: '', params: { items: 'QItemShop', events: 'EventStart' } },
    ]);
    expect(package_(['operations=$%famenoteworthy,=,5 $restock,=,1']).filter((p) => p.code.startsWith('package-fame'))).toEqual([]);
  });

  it('Variables_AOneLetterNameBreaksAChangeOfQuest', () => {
    const events = (start: string) => ['[EventStart]', 'trigger=EventStart', 'buttons=1', start, 'operations=x,=,1', ''];
    const found = (start: string) => problems(write({ 'events.ini': events(start) }, ['EventStart.text,Go', 'EventStart.button1,On'], [], 'D2E'));
    expect(found('event1=Second/quest.ini')).toContainEqual({ level: 'breaks', code: 'var-one-char', where: '', params: { variable: 'x' } });
    expect(found('event1=')).toContainEqual({ level: 'hint', code: 'var-one-char', where: '', params: { variable: 'x' } });
  });

  describe('QuestChecks MoM', () => {
    beforeAll(() => {
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);
    }, 120_000);

    it('reports quest section, media, keys, positions, variables, events, items, custom monsters, puzzles, and whole-quest MoM problems', () => {
      const dir = '/AppData/Valkyrie/MoM/Editor/EditorScenario Bad Name';
      if (Directory.exists(dir)) Directory.delete(dir, true);
      Directory.createDirectory(dir);
      Directory.createDirectory(dir + '/img');
      Directory.createDirectory(dir + '/English');
      File.writeAllBytes(dir + '/img/pic.png', new Uint8Array([1, 2, 3]));
      File.writeAllBytes(dir + '/img/pic.bmp', new Uint8Array([1, 2, 3]));
      File.writeAllBytes(dir + '/snd.mp3', new Uint8Array([1, 2, 3]));
      File.writeAllBytes(dir + '/English/local.png', new Uint8Array([1, 2, 3]));

      const ini = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart1]',
            'trigger=EventStart',
            'display=false',
            'buttons=2',
            'event1=EventNoText',
            'event2=MissingEv TileA sub/quest.ini',
            'randomevents=true',
            'event1Condition=VarOperation:a,==,1 VarTestsLogicalOperator:AND VarOperation:b,==,2 VarTestsLogicalOperator:OR VarTestsParenthesis:( VarOperation:c,==,3',
            'event1ConditionAction=bogus',
            'event2ConditionAction=hide',
            'buttoncolor1=notacolor',
            'operations=#round,=,1 x,??,1 one,two',
            'conditions=y,==,1',
            'add=MissingAdd SpawnA EventNoText QItemA QItemB TileBadSlash TokenA',
            'remove=MissingRemove #badspecial #tiles TileBadSlash QItemA',
            'audio=AudioNotInPacks',
            'music=my song.ogg',
            'hero=MissingHero',
            '',
            '[EventStart2]',
            'trigger=EventStart',
            'buttons=1',
            'quota=15',
            'button1=InlineLabel',
            'audio=snd.mp3',
            'music=img/pic.bmp',
            '',
            '[EventNoText]',
            'buttons=1',
            'event1=EventList2',
            'Display=true',
            'event1condition=VarOperation:a,==,1',
            'unknownKey=1',
            'conditions=z,==,1',
            'vartests=VarOperation:a,==,1 VarOperation:b,==,2 VarOperation:x,??,1 VarTestsLogicalOperator:XOR VarTestsParenthesis:X BadItem',
            'operations=@untriggered,=,1 $@also,=,1 a,=,1,extra mythosUnfinished,=,1',
            'trigger=VarNeverSet',
            '',
            '[EventList2]',
            'trigger=DefeatedUniqueSpawnA',
            'buttons=0',
            'display=false',
            'event1=EventStart1',
            'audio=missing.ogg',
            '',
            '[EventBadTrigger]',
            'trigger=DefeatedMissingMon',
            '',
            '[EventUnknownTrig]',
            'trigger=NotATrigger',
            '',
            '[TileA]',
            'side=TileSideAlley1',
            '',
            '[TileB]',
            'side=TileSideAlley1',
            '',
            '[TileBadSlash]',
            'side=TileSideAlley1',
            'customImage=img\\PIC.PNG',
            'xposition=1,5',
            'yposition=abc',
            'rotation=45',
            '',
            '[TileRot]',
            'side=TileSideStudy',
            'rotation=bad',
            'xposition=20',
            'yposition=20',
            '',
            '[TokenA]',
            'type=TokenExplore',
            'buttons=1',
            'event1=EventNoText',
            'vartests=VarOperation:a,==,1',
            'tokensize=bogus',
            'customImage=img/pic with space.png',
            'xposition=0',
            'yposition=0',
            '',
            '[TokenB]',
            'type=UnknownTokenType',
            'clickeffect=1',
            'xposition=5',
            'yposition=5',
            '',
            '[TokenEmpty]',
            'xposition=6',
            'yposition=6',
            '',
            '[UIStay]',
            'image=English/local.png',
            'textcolor=bad',
            'halign=center',
            'valign=middle',
            'textAlignment=LEFT',
            'vposition=0.95',
            'buttons=1',
            '',
            '[UIEmpty]',
            '',
            '[SpawnA]',
            'monster=UnknownMon',
            '',
            '[SpawnNoMon]',
            '',
            '[SpawnNoAct]',
            'monster=CustomMonsterNoAct',
            '',
            '[CustomMonsterNoAct]',
            '',
            '[CustomMonsterBad]',
            'base=NoSuchBase',
            'activation=EventMissingAct',
            'evadeevent=NoEvade',
            'attacks=badtype:abc physical:2',
            'image=missing_mon.png',
            '',
            '[CustomMonsterAct]',
            'activation=EventStart1 NoSuchAct',
            'attacks=mental:1',
            '',
            '[CustomMonsterAllTest]',
            'activation=CustomTest',
            '',
            '[ActivationCustomTest]',
            'vartests=VarOperation:a,==,1',
            '',
            '[StartingItem1]',
            'itemname=NoSuchItem',
            'inspect=NoInspect',
            'vartests=VarOperation:a,==,1',
            'starting=false',
            '',
            '[QItemA]',
            'itemname=ItemCommonKnife',
            '',
            '[QItemB]',
            'itemname=ItemCommonKnife',
            '',
            '[QItemTraits]',
            'traits=nonexistent_trait_xyz',
            '',
            '[QItemEmpty]',
            '',
            '[PuzzleBad]',
            'class=bogus',
            'puzzlelevel=abc',
            '',
            '[PuzzleImg]',
            'class=image',
            '',
            '[PuzzleCode]',
            'class=code',
            'puzzlelevel=3',
            'puzzlealtlevel=4',
            'puzzlesolution=1 9',
            'image=bogus',
            'skill={bogus}',
            '',
          ],
        },
        [
          'EventNoText.text,{c:MissingComp} {qst:missingKey} {qst:unclosed {rnd:hero} {heart} {MAD24} {unknownMark} <color="red">hi</color> <b><i>x</b></i> <b>unclosed <color=bogus>y</color>',
          'EventNoText.button1,{rnd:hero} as shown in the app',
          'OrphanComp.text,orphan',
        ],
        [
          'format=19',
          'type=D2E',
          'hidden=true',
          'defaultlanguage=English',
          'packs=MoMBase RN UnknownPack',
          'difficulty=2.5',
          'image=bad cover.jpg',
        ],
        dir,
        'MoM',
        {
          'Localization.Spanish.txt': ['.,Spanish', 'EventStart1.text,Hola', ''],
        },
      );

      const { files, qd } = readQuestForChecks(ini);
      files.components.get('TileA')!.data.delete('side');
      files.components.get('TileB')!.data.set('side', 'NonExistentSide');
      const probs = checkQuest({ game: env.game, files, qd: qd! });
      Directory.delete(dir, true);

      expect(
        missingAndUnexpected(probs, [
          'type-wrong',
          'hidden',
          'pack-unknown',
          'pack-base',
          'pack-conversion-kit',
          'difficulty-range',
          'cover-spaces',
          'cover-missing',
          'folder-default-name',
          'folder-spaces',
          'key-letter-case',
          'key-condition-case',
          'key-unknown',
          'position-comma',
          'position-not-number',
          'rotation-not-right-angle',
          'rotation-not-integer',
          'test-no-operator',
          'test-operator-unknown',
          'test-parenthesis-unknown',
          'test-item-unknown',
          'test-parentheses-unpaired',
          'test-and-or-mixed',
          'conditions-ignored',
          'conditions-old',
          'token-tests-ignored',
          'operation-parts',
          'operation-extra-parts',
          'operation-operator',
          'operation-read-only',
          'test-comparison',
          'silent-no-button',
          'event-missing',
          'quest-change-missing',
          'event-not-event',
          'random-one-event',
          'condition-action-unknown',
          'condition-action-alone',
          'button-color',
          'button-label-in-ini',
          'puzzle-no-button',
          'music-spaces',
          'hero-event-missing',
          'quota-over-ten',
          'quota-no-second-button',
          'add-missing',
          'add-spawn',
          'add-not-board',
          'add-several-items',
          'remove-special-unknown',
          'remove-special-format',
          'remove-missing',
          'add-remove-item',
          'add-remove-same',
          'trigger-defeated-unique-mom',
          'trigger-defeated-unknown',
          'trigger-unknown',
          'tile-no-side',
          'tile-side-unknown',
          'tile-custom-image-format',
          'token-no-type',
          'token-type-unknown',
          'token-size',
          'token-format',
          'ui-empty',
          'ui-color',
          'ui-halign',
          'ui-valign',
          'ui-text-alignment',
          'spawn-no-monster',
          'spawn-monster-unknown',
          'monster-base-unknown',
          'monster-no-category',
          'monster-no-activation',
          'activation-event-missing',
          'activation-event-mixed',
          'attack-type',
          'attack-format',
          'attack-no-text',
          'monster-no-name',
          'item-starting-item',
          'item-no-starting',
          'item-nothing',
          'item-unknown',
          'item-inspect-missing',
          'item-tests-not-starting',
          'item-twice',
          'puzzle-class',
          'puzzle-level-not-integer',
          'puzzle-image-none',
          'puzzle-solution-length',
          'puzzle-solution-value',
          'puzzle-code-image',
          'puzzle-skill',
          'puzzle-no-event',
          'text-component-missing',
          'text-mark-unclosed',
          'text-key-missing',
          'text-random-hero-button',
          'text-app-shown',
          'text-tag-crossed',
          'text-tag-unclosed',
          'text-colour-quoted',
          'text-colour-unknown',
          'text-symbol-d2e',
          'text-symbol-mad24',
          'text-mark-unknown',
          'texts-orphans',
          'texts-missing-language',
          'mythos-none',
          'explore-no-move',
          'start-no-clues',
          'start-several',
        ]),
      ).toEqual({ missing: [], unexpected: [] });
    });

    it('detects ui-near-phase-bar, ui-stays, and activation errors in MoM', () => {
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);
      const momDir = '/AppData/Valkyrie/MoM/Editor/MomExtraChecks';
      const ini = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'buttons=1',
            'event1=EventNext',
            'add=UIBefore',
            '',
            '[EventNext]',
            'buttons=1',
            'add=TileA TileB UINear UIStay',
            '',
            '[UIBefore]',
            'vposition=0.95',
            'buttons=1',
            '',
            '[UINear]',
            'valign=top',
            'yposition=0.87',
            'vunits=true',
            'size=0.05',
            'buttons=1',
            '',
            '[UIStay]',
            'vposition=0.2',
            'buttons=1',
            '',
            '[TileA]',
            'side=TileSideAlley1',
            'xposition=0',
            'yposition=0',
            '',
            '[TileB]',
            'side=TileSideAlley1',
            'xposition=7',
            'yposition=0',
            '',
            '[TokenSeal]',
            'type=TokenWall',
            'xposition=1.75',
            'yposition=0',
            '',
            '[QItemPool]',
            'traits=common',
            '',
            '[QItemNamed]',
            'itemname=ItemCommonKnife',
            '',
            '[QItemExp]',
            'itemname=ItemHeavyWeapon',
            '',
            '[SpawnUnused]',
            'monster=CustomMonsterPartial',
            '',
            '[CustomMonsterPartial]',
            'activation=ActGood MissingAct',
            '',
            '[ActivationActGood]',
            'comment=ok',
            '',
            '[CustomMonsterUnusedNoAct]',
            '',
            '[CustomMonsterUnusedBadAct]',
            'activation=NoSuchAct1',
            '',
            '[SpawnBadAct]',
            'monster=CustomMonsterBadAct',
            '',
            '[CustomMonsterBadAct]',
            'activation=NoSuchAct2',
            '',
            '[PuzzleImgGrid]',
            'class=image',
            'image=PuzzleRitualRunes',
            'puzzlelevel=4',
            'puzzlealtlevel=4',
            '',
          ],
        },
        [],
        [],
        momDir,
      );
      const { files, qd } = readQuestForChecks(ini);
      const probs = checkQuest({ game: env.game, files, qd: qd! });
      Directory.delete(momDir, true);

      expect(
        missingAndUnexpected(probs, [
          'ui-near-phase-bar',
          'ui-stays',
          'activation-missing',
          'monster-no-activation-unused',
          'activation-none-valid-unused',
          'activation-none-valid',
        ]),
      ).toEqual({ missing: [], unexpected: [] });
    });

    it('detects subquest format, type, language, and difficulty errors', () => {
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);
      const momDir = '/AppData/Valkyrie/MoM/Editor/MomSubBad';
      const ini = writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, [], [], momDir);
      const { qd } = readQuestForChecks(ini);
      const sfBadQuest = ScenarioFiles.fromFiles(momDir + '/sub', {
        localization: new Map(),
        data: new Map([['quest.ini', '[Quest]\ntype=D2E\ndifficulty=abc\n[QuestText]\n[QuestData]\n']]),
        unreadable: [],
      });
      const probs = checkQuest({ game: env.game, files: sfBadQuest, qd: qd!, root: momDir });
      Directory.delete(momDir, true);

      expect(
        missingAndUnexpected(probs, [
          'format-missing',
          'type-wrong-subquest',
          'default-language-missing',
          'default-language-no-file',
          'difficulty-not-number',
        ]),
      ).toEqual({ missing: [], unexpected: [] });
    });

    it.each([
      ['abc', 'format-not-number'],
      ['999', 'format-out-of-range'],
    ] as const)('detects invalid quest format "%s" as %s', (fmt, code) => {
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);
      const momDir = '/AppData/Valkyrie/MoM/Editor/MomFmt';
      const ini = writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, [], [], momDir);
      const { qd } = readQuestForChecks(ini);
      const sfFmt = ScenarioFiles.fromFiles(momDir, {
        localization: new Map(),
        data: new Map([['quest.ini', `[Quest]\nformat=${fmt}\n[QuestText]\n[QuestData]\n`]]),
        unreadable: [],
      });
      const probs = checkQuest({ game: env.game, files: sfFmt, qd: qd! });
      Directory.delete(momDir, true);
      expect(missingAndUnexpected(probs, [code])).toEqual({ missing: [], unexpected: [] });
    });

    it('detects item-drawn-before and pack-undeclared-content in MoM', () => {
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);
      const momBDir = '/AppData/Valkyrie/MoM/Editor/MomBranches';
      const momExpTile = [...env.game.cd.getAll(TileSideData)].find(([, t]) => t.sets.length > 0 && !t.sets.includes('MoMBase'));
      const momBIni = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'buttons=1',
            'add=QItemDraw QItemLater',
            '',
            '[QItemDraw]',
            'traits=common',
            '',
            '[QItemLater]',
            'itemname=ItemCommonKnife',
            '',
            '[TileMomExp]',
            'side=' + (momExpTile?.[0] ?? 'TileSideAlley1'),
            'customImage=img\\unadded.png',
            'xposition=0',
            'yposition=0',
            '',
            '[TokenSlash]',
            'type=TokenSearch',
            'customImage=img\\tok.png',
            '',
          ],
        },
        [],
        ['packs=MoMBase'],
        momBDir,
      );
      const momBLoaded = readQuestForChecks(momBIni);
      const probs = checkQuest({ game: env.game, files: momBLoaded.files, qd: momBLoaded.qd! });
      Directory.delete(momBDir, true);
      expect(
        missingAndUnexpected(probs, momExpTile ? ['item-drawn-before', 'pack-undeclared-content'] : ['item-drawn-before']),
      ).toEqual({ missing: [], unexpected: [] });
    });

    it('returns error and null qd when readQuestForChecks fails to load missing file', () => {
      const badRead = readQuestForChecks('/AppData/DoesNotExist/quest.ini');
      expect({ qd: badRead.qd, hasError: badRead.error !== undefined }).toEqual({ qd: null, hasError: true });
    });

    it('detects var-letter-case, text-long, text-tag-stray, mythos-no-intensity, and monster-figures in MoM', () => {
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);
      const momDir = '/AppData/Valkyrie/MoM/Editor/MomExtraTextVar';
      const longText = 'x'.repeat(905);
      const ini = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'operations=myVar,=,1 MyVar,=,2 $mythosCustom,=,1',
            '',
            '[Spawn1]',
            'monster=MonsterCultist',
            '',
            '[Spawn2]',
            'monster=MonsterCultist',
            '',
            '[Spawn3]',
            'monster=MonsterCultist',
            '',
            '[Spawn4]',
            'monster=MonsterCultist',
            '',
            '[Spawn5]',
            'monster=MonsterCultist',
            '',
            '[Spawn6]',
            'monster=MonsterCultist',
            '',
            '[Spawn7]',
            'monster=MonsterCultist',
            '',
          ],
        },
        [`EventStart.text,${longText} </b>`],
        [],
        momDir,
      );
      const loaded = readQuestForChecks(ini);
      const probs = checkQuest({ game: env.game, files: loaded.files, qd: loaded.qd! });
      Directory.delete(momDir, true);
      expect(
        missingAndUnexpected(probs, [
          'var-letter-case',
          'text-long',
          'text-tag-stray',
          'mythos-no-intensity',
          'monster-figures',
        ]),
      ).toEqual({ missing: [], unexpected: [] });
    });
  });

  describe('QuestChecks D2E', () => {
    let d2eEnv: Environment;
    const D2E_DIR = '/AppData/Valkyrie/D2E/Editor/D2ECovTest';

    beforeAll(() => {
      d2eEnv = createEnvironment('D2E', join(root, 'packages', 'engine', 'data'), []);
    }, 120_000);

    beforeEach(() => {
      Application.fatalErrors.length = 0;
      stopLog = ValkyrieDebug.onLog(() => {});
      if (Directory.exists(D2E_DIR)) Directory.delete(D2E_DIR, true);
    });

    afterEach(() => {
      stopLog();
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);
    });

    it('checks D2E quest section, doors, spawns, custom monsters, activations, items, puzzles, morale, shop, places, and joined groups', () => {
      const ini = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=StartRound',
            'buttons=1',
            'event1=EventShop',
            'add=SpawnGoblin1 SpawnGoblin2 SpawnBad SpawnCustomD2E DoorBad MPlaceUnused',
            '',
            '[EventShop]',
            'buttons=1',
            'event1=EventUnreached PuzzleD2E PuzzleD2EImg',
            'add=QItem1 QItem2',
            '',
            '[EventUnreached]',
            'buttons=1',
            'operations=$unknownDollar,=,1 $%campaignVar,=,1',
            'vartests=VarOperation:#unknownBuiltIn,==,1 VarOperation:#eliminated,==,1',
            '',
            '[EventNoMorale]',
            'trigger=NoMorale',
            'buttons=1',
            'event1=EventMoraleLoop',
            '',
            '[EventMoraleLoop]',
            'buttons=1',
            'event1=EventNoMorale',
            '',
            '[EventDefeatedJoined]',
            'trigger=DefeatedSpawnGoblin2',
            '',
            '[EventMomTrig]',
            'trigger=Mythos',
            '',
            '[DoorBad]',
            'color=notacolor',
            'xposition=1.5',
            'rotation=45',
            '',
            '[MPlace1]',
            'master=maybe',
            'tokensize=badsize',
            '',
            '[MPlace2]',
            'master=true',
            '',
            '[MPlace3]',
            'master=true',
            '',
            '[MPlaceUnused]',
            '',
            '[SpawnGoblin1]',
            'monster=GoblinArcher',
            'placement1=MPlace2 MPlace3 MissingPlace DoorBad',
            'placement5=MPlace1',
            'unique=true',
            'uniquehealth=bad',
            '',
            '[SpawnGoblin2]',
            'monster=GoblinArcher',
            'xposition=1',
            'yposition=1',
            'placement1=MPlace1',
            'display=false',
            '',
            '[SpawnBad]',
            'monster=SpawnMissing NoSuchMon',
            '',
            '[SpawnCustomD2E]',
            'monster=CustomMonsterD2E',
            '',
            '[SpawnNone]',
            'monster=NoSuchMon',
            '',
            '[CustomMonsterD2E]',
            'base=NoBaseD2E',
            'activation=EventStart ActivationPrefix',
            'health=abc',
            'image=img\\missing.png',
            'evadeevent=Ev1',
            '',
            '[ActivationPrefix]',
            'masterfirst=true',
            'minionfirst=true',
            '',
            '[QItem1]',
            'itemname=NoItemA NoItemB',
            '',
            '[QItem2]',
            'itemname=ItemD2EDagger',
            '',
            '[PuzzleD2E]',
            'class=slide',
            'puzzlelevel=1',
            '',
            '[PuzzleD2EImg]',
            'class=image',
            'image=missing_puzzle.png',
            '',
            '[Tile1]',
            'side=1A',
            'xposition=0',
            'yposition=0',
            '',
          ],
        },
        ['SpawnGoblin1.uniquetitle,Master', 'EventStart.text,{strength}'],
        ['minhero=5', 'maxhero=3', 'difficulty=bad', 'packs=D2EBase'],
        D2E_DIR,
        'D2E',
      );
      const { files, qd } = readQuestForChecks(ini);
      const probs = checkQuest({ game: d2eEnv.game, files, qd: qd! });
      Directory.delete(D2E_DIR, true);

      expect(
        missingAndUnexpected(
          probs,
          [
            'heroes-min-over-max',
            'difficulty-not-number',
            'position-not-on-square',
            'rotation-not-right-angle',
            'door-color',
            'mplace-bool',
            'token-size',
            'mplace-unused',
            'shop-never-closed',
            'morale-repeats',
            'trigger-defeated-joined',
            'trigger-mom-only',
            'add-opens-shop',
            'placement-over-four',
            'placement-missing',
            'placement-not-mplace',
            'placement-masters',
            'spawn-no-position',
            'spawn-silent',
            'unique-no-text',
            'unique-title-unused',
            'spawn-health-not-number',
            'spawn-spawn-missing',
            'activation-event-d2e',
            'activation-with-prefix',
            'monster-health-not-number',
            'custom-image-backslash',
            'monster-image-missing',
            'monster-key-mom-only',
            'activation-empty',
            'activation-no-ability',
            'activation-both-first',
            'item-none-exists',
            'puzzle-slide-one',
            'puzzle-image-missing-d2e',
            'text-symbol-mom',
            'var-builtin-unknown-d2e',
            'var-dollar-unknown',
            'var-campaign-own',
            'var-eliminated-d2e',
          ],
          ['morale-no-defeat'],
        ),
      ).toEqual({ missing: [], unexpected: [] });
    });

    it('detects hero bounds and item-traits-none without morale-repeats when NoMorale has a way out', () => {
      const d2eDir = '/AppData/Valkyrie/D2E/Editor/D2EExtraChecks';
      const d2eIni = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'buttons=1',
            'event1=EventEnd',
            'add=UIStayD2E',
            '',
            '[EventEnd]',
            'buttons=1',
            'operations=$end,=,1',
            '',
            '[UIStayD2E]',
            'buttons=1',
            '',
            '[EventMoraleWayOut]',
            'trigger=NoMorale',
            'buttons=1',
            'event1=EventEnd',
            '',
            '[EventMoraleFix]',
            'trigger=NoMorale',
            'buttons=1',
            'operations=$%morale,=,5',
            '',
            '[QItemNone]',
            'traits=nonexistent_d2e_trait',
            '',
          ],
        },
        [],
        ['minhero=0', 'maxhero=6'],
        d2eDir,
        'D2E',
      );
      const d2eLoaded = readQuestForChecks(d2eIni);
      const probs = checkQuest({ game: d2eEnv.game, files: d2eLoaded.files, qd: d2eLoaded.qd! });
      Directory.delete(d2eDir, true);

      expect(
        missingAndUnexpected(probs, ['heroes-max-d2e', 'heroes-min-under-one', 'item-traits-none'], ['morale-repeats']),
      ).toEqual({ missing: [], unexpected: [] });
    });

    it('detects subquest-not-hidden and heroes-not-number in D2E subquest', () => {
      const d2eDir = '/AppData/Valkyrie/D2E/Editor/D2ESub';
      const d2eIni = writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, [], [], d2eDir, 'D2E');
      const { qd } = readQuestForChecks(d2eIni);
      const sfD2eSub = ScenarioFiles.fromFiles(d2eDir + '/sub', {
        localization: new Map([['Localization.English.txt', '.,English\n']]),
        data: new Map([['quest.ini', '[Quest]\nformat=21\ntype=D2E\nminhero=abc\n[QuestText]\nLocalization.English.txt\n[QuestData]\n']]),
        unreadable: [],
      });
      const probs = checkQuest({ game: d2eEnv.game, files: sfD2eSub, qd: qd!, root: d2eDir });
      Directory.delete(d2eDir, true);

      expect(missingAndUnexpected(probs, ['subquest-not-hidden', 'heroes-not-number'])).toEqual({
        missing: [],
        unexpected: [],
      });
    });

    it('detects morale-no-defeat when D2E quest lacks NoMorale trigger', () => {
      const d2eDir = '/AppData/Valkyrie/D2E/Editor/D2ENoMorale';
      const ini = writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, [], [], d2eDir, 'D2E');
      const loaded = readQuestForChecks(ini);
      const probs = checkQuest({ game: d2eEnv.game, files: loaded.files, qd: loaded.qd! });
      Directory.delete(d2eDir, true);

      expect(missingAndUnexpected(probs, ['morale-no-defeat'])).toEqual({ missing: [], unexpected: [] });
    });

    it('detects ui-stays-quest-change and pack-undeclared-tested in D2E', () => {
      const d2eBDir = '/AppData/Valkyrie/D2E/Editor/D2EBranches';
      const nonBasePack = d2eEnv.game.cd.allPacks.find((p) => p.id && p.id !== 'D2EBase');
      const expTile = [...d2eEnv.game.cd.getAll(TileSideData)].find(([, t]) => t.sets.length > 0 && !t.sets.includes('D2EBase'));
      const d2eBIni = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'add=UIStayB',
            'vartests=VarOperation:#' + (expTile?.[1].sets[0] ?? nonBasePack?.id ?? 'LoR') + ',==,1',
            '',
            '[EventQuestSwitch]',
            'trigger=StartRound',
            'buttons=1',
            'event1=sub/quest.ini',
            '',
            '[UIStayB]',
            'buttons=1',
            '',
            '[TileExp]',
            'side=' + (expTile?.[0] ?? 'TileSide1A'),
            'xposition=0',
            'yposition=0',
            '',
            '[ActivationHero]',
            '',
          ],
        },
        ['ActivationHero.ability,Deal {0} damage', 'ActivationHero.master,Attack'],
        ['packs=D2EBase'],
        d2eBDir,
        'D2E',
      );
      const d2eBLoaded = readQuestForChecks(d2eBIni);
      const probs = checkQuest({ game: d2eEnv.game, files: d2eBLoaded.files, qd: d2eBLoaded.qd! });
      Directory.delete(d2eBDir, true);

      expect(
        missingAndUnexpected(probs, expTile ? ['ui-stays-quest-change', 'pack-undeclared-tested'] : ['ui-stays-quest-change']),
      ).toEqual({ missing: [], unexpected: [] });
    });

    it('detects var-one-char in D2E with and without quest-change links', () => {
      const d2eDir = '/AppData/Valkyrie/D2E/Editor/D2EOneChar';
      const ini = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'buttons=1',
            'event1=sub/quest.ini',
            'operations=a,=,1',
            '',
          ],
        },
        [],
        [],
        d2eDir,
        'D2E',
      );
      const loaded = readQuestForChecks(ini);
      const probs = checkQuest({ game: d2eEnv.game, files: loaded.files, qd: loaded.qd! });
      Directory.delete(d2eDir, true);

      expect(probs).toContainEqual(expect.objectContaining({ code: 'var-one-char', level: 'breaks' }));
    });

    it('detects var-one-char as hint in D2E when no quest-change link exists', () => {
      const d2eDir = '/AppData/Valkyrie/D2E/Editor/D2EOneCharHint';
      const ini = writeQuestFiles(
        { 'events.ini': ['[EventStart]', 'trigger=EventStart', 'operations=a,=,1', ''] },
        [],
        [],
        d2eDir,
        'D2E',
      );
      const loaded = readQuestForChecks(ini);
      const probs = checkQuest({ game: d2eEnv.game, files: loaded.files, qd: loaded.qd! });
      Directory.delete(d2eDir, true);

      expect(probs).toContainEqual(expect.objectContaining({ code: 'var-one-char', level: 'hint' }));
    });
  });
});
