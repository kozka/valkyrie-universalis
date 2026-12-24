import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Application,
  Directory,
  EditorTools,
  File,
  Game,
  HeroData,
  ProblemFixes,
  QUEST_SELECTION,
  Quest,
  QuestData,
  QuestEditorData,
  QuestEditorHistory,
  QuestEditorVersions,
  QuestGraph,
  ScenarioFiles,
  StringKey,
  ToolsButton,
  ValkyrieDebug,
  ZipManager,
  checkPackage,
  problemSignature,
  readQuestForChecks,
  type Problem,
  type QuestFiles,
} from '../src/index.ts';
import { createEnvironment, type Environment } from '../../../tools/battery/environment.ts';
import { Problems } from '../src/QuestEditor/checks/Problem.ts';
import { changeReference } from '../src/QuestEditor/QuestEditorData.ts';
import { componentType } from '../src/QuestEditor/checks/ScenarioFiles.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NL = '\r\n';
const QUEST_DIR = '/AppData/Valkyrie/MoM/Editor/CovTest';
const VERSIONS_DIR = '/AppData/Valkyrie/MoM/EditorVersions/CovTest';

let env: Environment;
let stopLog: () => void;

function writeQuestFiles(
  files: Record<string, string[]>,
  english: string[],
  questLines: string[] = [],
  dir = QUEST_DIR,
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

function openInEditor(questDir: string): void {
  const game = Game.get();
  game.currentQuest = new Quest(new QuestData.Quest(questDir));
  new QuestEditorData();
}

function missingAndUnexpected(
  probs: readonly Problem[],
  present: readonly string[],
  absent: readonly string[] = [],
): { missing: string[]; unexpected: string[] } {
  const codes = new Set(probs.map((p) => p.code));
  return {
    missing: present.filter((c) => !codes.has(c)),
    unexpected: absent.filter((c) => codes.has(c)),
  };
}

function createBrokenScenarioFiles(dir: string): ScenarioFiles {
  const files: QuestFiles = {
    localization: new Map([
      [
        'Localization.English.txt',
        [
          'badheader,value',
          'key1,Hello',
          'key1,Duplicate',
          'noCommaLine',
          '// comment',
          '   ',
          'unclosed,"hello',
        ].join('\r\n') + '\n',
      ],
    ]),
    data: new Map([
      [
        'quest.ini',
        [
          '[Quest]',
          'format=21',
          'type=MoM',
          'defaultlanguage=English',
          '[QuestText]',
          'Localization.English.txt',
          'Missing.txt',
          '[QuestData]',
          'events.ini',
          'missing.ini',
          'extra.ini',
        ].join('\n'),
      ],
      [
        'events.ini',
        [
          'orphan=1',
          '[]',
          '   ',
          '[EventA]',
          'x=1',
          'x=2',
          '[EventA]',
          'y=3',
          '[UnknownSec]',
          'z=1',
        ].join('\n'),
      ],
    ]),
    unreadable: [],
  };
  return ScenarioFiles.fromFiles(dir, files);
}

describe('QuestEditor & Checks Coverage', () => {
  beforeAll(() => {
    env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);
  }, 120_000);

  beforeEach(() => {
    Application.fatalErrors.length = 0;
    stopLog = ValkyrieDebug.onLog(() => {});
    if (Directory.exists(QUEST_DIR)) Directory.delete(QUEST_DIR, true);
    if (Directory.exists(VERSIONS_DIR)) Directory.delete(VERSIONS_DIR, true);
  });

  afterEach(() => {
    stopLog();
    Game.get().testMode = false;
    Game.get().qed = null;
    Game.get().currentQuest = null;
    QuestEditorVersions.keep = 20;
    QuestEditorVersions.now = () => Date.now();
  });

  describe('Problem.ts', () => {
    it('builds problems and formats problemSignature with and without optional fields', () => {
      const p = new Problems();
      p.breaks('code-a', 'WhereA');
      p.wrong('code-b', 'WhereB', { count: 2 }, 'keyB');
      p.hint('code-c', 'WhereC', { name: 'x' });
      expect({
        count: p.list.length,
        sig0: problemSignature(p.list[0]!),
        sig1: problemSignature(p.list[1]!),
      }).toEqual({
        count: 3,
        sig0: 'code-a|WhereA||{}',
        sig1: 'code-b|WhereB|keyB|{"count":2}',
      });
    });
  });

  describe('ScenarioFiles.ts', () => {
    it('reports quest-file-missing when quest.ini does not exist', () => {
      const missing = ScenarioFiles.read('/AppData/Valkyrie/MoM/Editor/DoesNotExist/quest.ini');
      expect(missingAndUnexpected(missing.problems.list, ['quest-file-missing'])).toEqual({
        missing: [],
        unexpected: [],
      });
    });

    it('reports quest-section-missing when [Quest] section is absent', () => {
      const dir = '/AppData/Valkyrie/MoM/Editor/NoQuestSec';
      if (Directory.exists(dir)) Directory.delete(dir, true);
      Directory.createDirectory(dir);
      File.writeAllText(dir + '/quest.ini', '[EventStart]\n');
      const noSec = ScenarioFiles.read(dir + '/quest.ini');
      Directory.delete(dir, true);
      expect(missingAndUnexpected(noSec.problems.list, ['quest-section-missing'])).toEqual({
        missing: [],
        unexpected: [],
      });
    });

    it('detects all ini, text, and file problems from ScenarioFiles.fromFiles', () => {
      const dir = '/AppData/Valkyrie/MoM/Editor/ScenarioErr';
      if (Directory.exists(dir)) Directory.delete(dir, true);
      Directory.createDirectory(dir);
      File.writeAllText(dir + '/extra.ini', '[EventExtra]\n');

      const sf = createBrokenScenarioFiles(dir);
      Directory.delete(dir, true);
      expect(
        missingAndUnexpected(sf.problems.list, [
          'text-file-missing',
          'text-file-header',
          'text-key-repeated',
          'text-line-no-comma',
          'text-file-unclosed',
          'text-line-endings-mixed',
          'data-file-missing',
          'ini-space-line',
          'ini-section-repeated',
          'ini-key-repeated',
          'ini-section-empty-name',
          'ini-data-outside',
          'section-unknown',
        ]),
      ).toEqual({ missing: [], unexpected: [] });
    });

    it('resolves text keys with default-language fallback and classifies component types', () => {
      const dir = '/AppData/Valkyrie/MoM/Editor/ScenarioErr';
      if (Directory.exists(dir)) Directory.delete(dir, true);
      Directory.createDirectory(dir);
      File.writeAllText(dir + '/extra.ini', '[EventExtra]\n');

      const sf = createBrokenScenarioFiles(dir);
      Directory.delete(dir, true);
      expect({
        missingText: sf.text('missingKey'),
        fallbackText: sf.text('key1', 'French'),
        hasEventA: sf.ofType('Event').includes('EventA'),
        startingItemType: componentType('StartingItem1'),
        unknownType: componentType('NotAType'),
      }).toEqual({
        missingText: null,
        fallbackText: 'Hello',
        hasEventA: true,
        startingItemType: 'QItem',
        unknownType: null,
      });
    });

    it('detects duplicate components across files and checks fileOnDisk casing', () => {
      const dir = '/AppData/Valkyrie/MoM/Editor/CaseDup';
      const iniPath = writeQuestFiles(
        {
          'a.ini': ['[EventDup]', 'buttons=0', ''],
          'b.ini': ['[EventDup]', 'buttons=0', ''],
        },
        ['EventDup.text,Hi'],
        [],
        dir,
      );
      const sf = ScenarioFiles.read(iniPath);
      const result = {
        hasDup: sf.problems.list.some((p) => p.code === 'component-twice'),
        caseActual: sf.fileOnDisk('A.INI').actual,
        exactMatch: sf.fileOnDisk('a.ini'),
        missingFile: sf.fileOnDisk('nope.ini'),
      };
      Directory.delete(dir, true);
      expect(result).toEqual({
        hasDup: true,
        caseActual: 'a.ini',
        exactMatch: { exists: true },
        missingFile: { exists: false },
      });
    });

    it('detects file-letter-case mismatches in QuestText and QuestData', () => {
      const dir = '/AppData/Valkyrie/MoM/Editor/CaseDup';
      const iniPath = writeQuestFiles({ 'a.ini': ['[EventDup]', 'buttons=0', ''] }, [], [], dir);
      File.writeAllText(
        dir + '/quest.ini',
        ['[Quest]', 'format=21', 'type=MoM', '[QuestText]', 'LOCALIZATION.ENGLISH.TXT', '[QuestData]', 'A.INI', ''].join(NL),
      );
      const sfCase = ScenarioFiles.read(iniPath);
      Directory.delete(dir, true);
      expect(sfCase.problems.list.filter((p) => p.code === 'file-letter-case').length).toBe(2);
    });

    it('detects mixed CR-only and LF line endings in localization files', () => {
      const sfCr = ScenarioFiles.fromFiles(QUEST_DIR, {
        localization: new Map([['Localization.English.txt', '.,English\ra,b\nc,d\r']]),
        data: new Map([['quest.ini', '[Quest]\nformat=21\ntype=MoM\n[QuestText]\nLocalization.English.txt\n[QuestData]\n']]),
        unreadable: [],
      });
      expect(missingAndUnexpected(sfCr.problems.list, ['text-line-endings-mixed'])).toEqual({
        missing: [],
        unexpected: [],
      });
    });
  });

  describe('QuestGraph.ts', () => {
    it('tracks triggers, variable reads/writes, loops, leadsToEnd, and readingOrder', () => {
      const ini = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'buttons=1',
            'event1=EventQuota',
            'operations=a,=,b',
            'vartests=VarOperation:c,==,d',
            '',
            '[EventQuota]',
            'quota=qvar',
            'buttons=2',
            'event1=EventLoop1',
            'event2=',
            'event1Condition=VarOperation:e,>,f',
            '',
            '[EventLoop1]',
            'buttons=1',
            'event1=EventLoop2',
            '',
            '[EventLoop2]',
            'buttons=1',
            'event1=EventLoop1',
            '',
            '[EventDeadEnd]',
            'trigger=StartRound',
            'buttons=1',
            'event1=MissingEvent',
            '',
          ],
        },
        [],
      );
      const { qd, files } = readQuestForChecks(ini);
      const g = new QuestGraph(qd!.components, files.texts);
      const order = g.readingOrder();
      expect({
        triggers: g.triggers(),
        readB: g.read.get('b')?.[0]?.how,
        readD: g.read.get('d')?.[0]?.how,
        readF: g.read.get('f')?.[0]?.how,
        readQvar: g.read.get('qvar')?.[0]?.how,
        writtenQvar: g.written.get('qvar')?.[0]?.how,
        leadsToEndQuota: g.leadsToEnd('EventQuota'),
        loops: g.loops(),
        reachedStart: order.reached.includes('EventStart'),
        loose: order.loose,
      }).toEqual({
        triggers: ['EventStart', 'StartRound'],
        readB: 'value',
        readD: 'value',
        readF: 'value',
        readQvar: 'quota',
        writtenQvar: 'quota',
        leadsToEndQuota: false,
        loops: [['EventLoop1', 'EventLoop2']],
        reachedStart: true,
        loose: [],
      });
    });
  });

  describe('PackageChecks.ts', () => {
    it('returns empty array for empty package list', () => {
      expect(checkPackage(Game.get(), [])).toEqual([]);
    });

    it('detects unreached quests, missing English, and fame-load issues in D2E package', () => {
      const pkgRoot = '/AppData/Valkyrie/D2E/Editor/PkgCov';
      if (Directory.exists(pkgRoot)) Directory.delete(pkgRoot, true);
      const d2e = createEnvironment('D2E', join(root, 'packages', 'engine', 'data'), []);
      const mainIni = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'buttons=1',
            'event1=EventSwitch',
            '',
            '[EventSwitch]',
            'buttons=1',
            'event1=sub1/quest.ini',
            '',
            '[QItemSword]',
            'traits=act1',
            '',
          ],
        },
        ['QItemSword.name,Sword'],
        ['type=D2E'],
        pkgRoot,
        'D2E',
      );
      const sub1Ini = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'operations=$%famelegendary,=,1',
            '',
            '[QItemShield]',
            'traits=act1',
            '',
          ],
        },
        ['EventStart.text,Hola', 'QItemShield.name,Escudo'],
        ['type=D2E', 'defaultlanguage=Spanish'],
        pkgRoot + '/sub1',
        'D2E',
        { 'Localization.Spanish.txt': ['.,Spanish', 'EventStart.text,Hola', 'QItemShield.name,Escudo', ''] },
      );
      const sub2Ini = writeQuestFiles(
        { 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] },
        [],
        ['type=D2E', 'defaultlanguage=French'],
        pkgRoot + '/sub2',
        'D2E',
        { 'Localization.French.txt': ['.,French', 'EventStart.text,Bonjour', ''] },
      );

      File.delete(pkgRoot + '/sub1/Localization.English.txt');
      File.writeAllText(
        pkgRoot + '/sub1/quest.ini',
        ['[Quest]', 'format=21', 'type=D2E', 'defaultlanguage=Spanish', '[QuestText]', 'Localization.Spanish.txt', '[QuestData]', 'events.ini', ''].join(NL),
      );
      File.writeAllText(
        pkgRoot + '/sub2/quest.ini',
        ['[Quest]', 'format=21', 'type=D2E', 'defaultlanguage=French', '[QuestText]', 'Localization.French.txt', '[QuestData]', 'events.ini', ''].join(NL),
      );

      const probs = checkPackage(d2e.game, [
        { game: d2e.game, root: pkgRoot, ...readQuestForChecks(mainIni) },
        { game: d2e.game, root: pkgRoot, ...readQuestForChecks(sub1Ini) },
        { game: d2e.game, root: pkgRoot, ...readQuestForChecks(sub2Ini) },
      ]);
      Directory.delete(pkgRoot, true);
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);

      expect(missingAndUnexpected(probs, ['package-not-reached', 'package-english', 'package-fame-load'])).toEqual({
        missing: [],
        unexpected: [],
      });
    });

    it('detects package-english-missing and package-fame when English is partial and fame events are absent', () => {
      const pkgRoot = '/AppData/Valkyrie/D2E/Editor/PkgCovPartial';
      if (Directory.exists(pkgRoot)) Directory.delete(pkgRoot, true);
      const d2e = createEnvironment('D2E', join(root, 'packages', 'engine', 'data'), []);
      const mainIni = writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'buttons=1',
            'event1=sub1/quest.ini',
            '',
            '[QItemSword]',
            'traits=act1',
            '',
          ],
        },
        ['QItemSword.name,Sword'],
        ['type=D2E'],
        pkgRoot,
        'D2E',
      );
      const sub1Ini = writeQuestFiles(
        { 'events.ini': ['[EventStart]', 'trigger=EventStart', '', '[QItemShield]', 'traits=act1', ''] },
        ['EventStart.text,Hi'],
        ['type=D2E', 'defaultlanguage=Spanish'],
        pkgRoot + '/sub1',
        'D2E',
        { 'Localization.Spanish.txt': ['.,Spanish', 'EventStart.text,Hola', 'QItemShield.name,Escudo', ''] },
      );

      const probs = checkPackage(d2e.game, [
        { game: d2e.game, root: pkgRoot, ...readQuestForChecks(mainIni) },
        { game: d2e.game, root: pkgRoot, ...readQuestForChecks(sub1Ini) },
      ]);
      Directory.delete(pkgRoot, true);
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);

      expect(missingAndUnexpected(probs, ['package-english-missing', 'package-fame'])).toEqual({
        missing: [],
        unexpected: [],
      });
    });

    it('handles qd === null and emits package-english hint when main quest has no English', () => {
      const d2e = createEnvironment('D2E', join(root, 'packages', 'engine', 'data'), []);
      const pkgDir = '/AppData/Valkyrie/D2E/Editor/PkgExtra';
      const mIni = writeQuestFiles(
        { 'events.ini': ['[EventStart]', 'trigger=EventStart', 'buttons=1', 'event1=s1/quest.ini', '', '[QItem1]', 'traits=act1', ''] },
        [],
        ['defaultlanguage=Spanish'],
        pkgDir,
        'D2E',
        { 'Localization.Spanish.txt': ['.,Spanish', 'EventStart.text,Hola', ''] },
      );
      File.delete(pkgDir + '/Localization.English.txt');
      File.writeAllText(pkgDir + '/quest.ini', ['[Quest]', 'format=21', 'type=D2E', 'defaultlanguage=Spanish', '[QuestText]', 'Localization.Spanish.txt', '[QuestData]', 'events.ini', ''].join(NL));
      const s1Ini = writeQuestFiles(
        { 'events.ini': ['[EventStart]', 'trigger=EventStart', 'operations=$%famelegendary,=,1', '', '[QItem2]', 'traits=act1', ''] },
        [],
        ['defaultlanguage=Spanish'],
        pkgDir + '/s1',
        'D2E',
        { 'Localization.Spanish.txt': ['.,Spanish', 'EventStart.text,Hola', ''] },
      );
      File.delete(pkgDir + '/s1/Localization.English.txt');
      File.writeAllText(pkgDir + '/s1/quest.ini', ['[Quest]', 'format=21', 'type=D2E', 'defaultlanguage=Spanish', '[QuestText]', 'Localization.Spanish.txt', '[QuestData]', 'events.ini', ''].join(NL));

      const sfNull = ScenarioFiles.fromFiles(pkgDir, { localization: new Map(), data: new Map(), unreadable: [] });
      const probs = checkPackage(d2e.game, [
        { game: d2e.game, root: pkgDir, ...readQuestForChecks(mIni) },
        { game: d2e.game, root: pkgDir, ...readQuestForChecks(s1Ini) },
        { game: d2e.game, root: pkgDir, files: sfNull, qd: null },
      ]);
      Directory.delete(pkgDir, true);
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);

      expect(probs).toContainEqual(expect.objectContaining({ code: 'package-english', level: 'hint' }));
    });

    it('detects package-english-missing at level wrong when q.root is omitted and base language has blank values', () => {
      const d2e = createEnvironment('D2E', join(root, 'packages', 'engine', 'data'), []);
      const pDir = '/AppData/Valkyrie/D2E/Editor/PkgBranches';
      const pMain = writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', 'buttons=1', 'event1=s1/quest.ini s2/quest.ini', ''] }, [], [], pDir, 'D2E');
      const pS1 = writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, [], [], pDir + '/s1', 'D2E');
      const pS2 = writeQuestFiles(
        { 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] },
        [],
        ['defaultlanguage=Spanish'],
        pDir + '/s2',
        'D2E',
        { 'Localization.Spanish.txt': ['.,Spanish', 'EventStart.text,Hola', 'blankKey,   ', ''] },
      );
      const pProbs = checkPackage(d2e.game, [
        { game: d2e.game, ...readQuestForChecks(pMain) },
        { game: d2e.game, ...readQuestForChecks(pS1) },
        { game: d2e.game, ...readQuestForChecks(pS2) },
      ]);
      Directory.delete(pDir, true);
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);

      expect(pProbs).toContainEqual(expect.objectContaining({ code: 'package-english-missing', level: 'wrong' }));
    });
  });

  describe('ProblemFixes.ts', () => {
    function setupFixQuest() {
      writeQuestFiles(
        {
          'events.ini': [
            '[Tile0]',
            'side=TileSideAlley1',
            'customImage=img\\tile.png',
            '',
            '[Token0]',
            'type=TokenSearch',
            'customImage=img\\tok.png',
            '',
            '[CustomMonster0]',
            'imageplace=img\\mon.png',
            '',
            '[UI0]',
            'vposition=0.95',
            '',
          ],
        },
        [],
        ['hidden=true'],
      );
      openInEditor(QUEST_DIR);
      return Game.get().currentQuest!.qd;
    }

    it('applies slashes fix to Tile customImage and clears fix afterwards', () => {
      const qd = setupFixQuest();
      const problem: Problem = { level: 'wrong', code: 'custom-image-backslash-tile', where: 'Tile0' };
      const fix = ProblemFixes.fixOf(problem);
      fix!.apply();
      expect({
        kind: fix?.kind,
        customImage: (qd.components.get('Tile0') as QuestData.Tile).customImage,
        recheck: ProblemFixes.fixOf(problem),
      }).toEqual({ kind: 'slashes', customImage: 'img/tile.png', recheck: null });
    });

    it('applies slashes fix to Token customImage', () => {
      const qd = setupFixQuest();
      const fix = ProblemFixes.fixOf({ level: 'wrong', code: 'custom-image-backslash', where: 'Token0' });
      fix!.apply();
      expect({
        kind: fix?.kind,
        customImage: (qd.components.get('Token0') as QuestData.Token).customImage,
      }).toEqual({ kind: 'slashes', customImage: 'img/tok.png' });
    });

    it('applies slashes fix to CustomMonster imagePlace', () => {
      const qd = setupFixQuest();
      const fix = ProblemFixes.fixOf({ level: 'wrong', code: 'custom-image-backslash', where: 'CustomMonster0', key: 'imageplace' });
      fix!.apply();
      expect({
        kind: fix?.kind,
        imagePlace: (qd.components.get('CustomMonster0') as QuestData.CustomMonster).imagePlace,
      }).toEqual({ kind: 'slashes', imagePlace: 'img/mon.png' });
    });

    it('applies add-pack fix and clears fix afterwards', () => {
      const qd = setupFixQuest();
      const validPack = Game.get().cd.allPacks.find((p) => p.id !== null && !qd.quest.packs.includes(p.id))!.id!;
      const problem: Problem = { level: 'wrong', code: 'pack-undeclared', where: '[Quest]', params: { pack: validPack } };
      const fix = ProblemFixes.fixOf(problem);
      fix!.apply();
      expect({
        kind: fix?.kind,
        hasPack: qd.quest.packs.includes(validPack),
        recheck: ProblemFixes.fixOf(problem),
      }).toEqual({ kind: 'add-pack', hasPack: true, recheck: null });
    });

    it('applies unhide fix and clears fix afterwards', () => {
      const qd = setupFixQuest();
      const problem: Problem = { level: 'hint', code: 'hidden', where: '[Quest]' };
      const fix = ProblemFixes.fixOf(problem);
      fix!.apply();
      expect({
        kind: fix?.kind,
        hidden: qd.quest.hidden,
        recheck: ProblemFixes.fixOf(problem),
      }).toEqual({ kind: 'unhide', hidden: false, recheck: null });
    });

    it('applies raise fix to UI component location', () => {
      const qd = setupFixQuest();
      const fix = ProblemFixes.fixOf({ level: 'wrong', code: 'ui-over-phase-bar', where: 'UI0', params: { y: 0.75 } });
      fix!.apply();
      const ui = qd.components.get('UI0') as QuestData.UI;
      expect({ kind: fix?.kind, y: ui.location.y, specified: ui.locationSpecified }).toEqual({
        kind: 'raise',
        y: 0.75,
        specified: true,
      });
    });

    it.each<Problem>([
      { level: 'wrong', code: 'custom-image-backslash', where: 'CustomMonster0', key: 'other' },
      { level: 'wrong', code: 'pack-undeclared-content', where: '[Quest]', params: { pack: 'NONEXISTENT_PACK' } },
      { level: 'wrong', code: 'pack-undeclared', where: '[Quest]' },
      { level: 'wrong', code: 'ui-near-phase-bar', where: 'UI0', params: { y: 0.75 } },
      { level: 'wrong', code: 'ui-over-phase-bar', where: 'Tile0', params: { y: 0.75 } },
      { level: 'wrong', code: 'unknown-code', where: '[Quest]' },
    ])('returns null fix for $code ($where)', (problem) => {
      const qd = setupFixQuest();
      (qd.components.get('UI0') as QuestData.UI).location.y = 0.75;
      expect(ProblemFixes.fixOf(problem)).toBeNull();
    });
  });

  describe('QuestEditorData.ts', () => {
    function setupQed() {
      writeQuestFiles(
        {
          'events.ini': [
            '[EventStart]',
            'trigger=EventStart',
            'buttons=2',
            'event1=EventTarget EventTarget',
            'event2=EventOther',
            '',
            '[EventTarget]',
            'buttons=1',
            '',
            '[EventDefeated]',
            'trigger=DefeatedSpawn0',
            '',
            '[EventKeep]',
            'trigger=DefeatedSpawn0Extra',
            '',
            '[CustomMonster0]',
            'monster=MonsterCultist',
            '',
          ],
        },
        ['CustomMonster0.attack1,Claw'],
      );
      openInEditor(QUEST_DIR);
      return Game.get().qed!;
    }

    it('initializes selection to QUEST_SELECTION', () => {
      const qed = setupQed();
      expect(qed.selection).toBe(QUEST_SELECTION);
    });

    it.each([
      'Tile',
      'Door',
      'Token',
      'UI',
      'Spawn',
      'MPlace',
      'QItem',
      'CustomMonster',
      'Activation',
      'Event',
      'Puzzle',
    ])('creates and selects new %s component', (type) => {
      const qed = setupQed();
      QuestEditorData.selectComponent(`{NEW:${type}}`);
      expect(qed.selection?.startsWith(type)).toBe(true);
    });

    it('returns null from newComponent for invalid type', () => {
      const qed = setupQed();
      expect(qed.newComponent('Invalid')).toBeNull();
    });

    it('falls back to QUEST_SELECTION when selecting a non-existent component', () => {
      const qed = setupQed();
      QuestEditorData.selectComponent('NonExistent');
      expect(qed.selection).toBe(QUEST_SELECTION);
    });

    it('preserves selection when reconstructing QuestEditorData from previous instance', () => {
      const qed = setupQed();
      qed.newComponent('Tile');
      qed.selection = 'Tile0';
      const qed2 = new QuestEditorData(qed);
      expect(qed2.selection).toBe('Tile0');
    });

    it('deletes current component and removes button event references', () => {
      setupQed();
      QuestEditorData.selectComponent('EventTarget');
      QuestEditorData.deleteCurrentComponent();
      const qd = Game.get().currentQuest!.qd;
      expect({
        hasDeleted: qd.components.has('EventTarget'),
        button0Events: (qd.components.get('EventStart') as QuestData.Event).buttons[0]!.eventNames,
      }).toEqual({ hasDeleted: false, button0Events: [] });
    });

    it('updates CustomMonster investigatorAttacks keys on changeReference', () => {
      setupQed();
      const cm = Game.get().currentQuest!.qd.components.get('CustomMonster0') as QuestData.CustomMonster;
      cm.investigatorAttacks.set('default', [new StringKey('qst', 'CustomMonster0.attack1')]);
      changeReference(cm, 'CustomMonster0', 'CustomMonster99');
      expect(cm.investigatorAttacks.get('default')![0]!.key).toBe('CustomMonster99.attack1');
    });

    it('does not rename partial trigger prefix in changeReference', () => {
      setupQed();
      const evKeep = Game.get().currentQuest!.qd.components.get('EventKeep') as QuestData.Event;
      changeReference(evKeep, 'Spawn0', 'Spawn1');
      expect(evKeep.trigger).toBe('DefeatedSpawn0Extra');
    });

    it('ignores empty selection delete and falls back to QUEST_SELECTION when back() hits deleted item', () => {
      const qed = setupQed();
      qed.selection = '';
      QuestEditorData.deleteCurrentComponent();
      qed.selectionStack = ['DeletedItem'];
      QuestEditorData.back();
      expect(qed.selection).toBe(QUEST_SELECTION);
    });
  });

  describe('QuestEditorHistory.ts', () => {
    function setupHistory() {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, ['EventStart.text,One']);
      openInEditor(QUEST_DIR);
      return new QuestEditorHistory(2);
    }

    it('starts empty with undo/redo disabled', () => {
      const history = setupHistory();
      expect({
        canUndo: history.canUndo,
        canRedo: history.canRedo,
        undoLabel: history.undoLabel,
        redoLabel: history.redoLabel,
        undoResult: history.undo(),
        redoResult: history.redo(),
      }).toEqual({
        canUndo: false,
        canRedo: false,
        undoLabel: null,
        redoLabel: null,
        undoResult: false,
        redoResult: false,
      });
    });

    it('enforces history limit and returns undo labels in reverse chronological order', () => {
      const history = setupHistory();
      history.record('First');
      Game.get().qed!.newComponent('Event');
      history.record('Second');
      Game.get().qed!.newComponent('Tile');
      history.record('Third');
      expect({ undoLabels: history.undoLabels, undoLabel: history.undoLabel }).toEqual({
        undoLabels: ['Third', 'Second'],
        undoLabel: 'Third',
      });
    });

    it('undoes and redoes recorded steps', () => {
      const history = setupHistory();
      history.record('First');
      Game.get().qed!.newComponent('Event');
      history.record('Third');
      const undone = history.undo();
      const midState = { canRedo: history.canRedo, redoLabel: history.redoLabel, redoLabels: history.redoLabels };
      const redone = history.redo();
      expect({ undone, ...midState, redone }).toEqual({
        undone: true,
        canRedo: true,
        redoLabel: 'Third',
        redoLabels: ['Third'],
        redone: true,
      });
    });

    it('clears both undo and redo stacks on clear()', () => {
      const history = setupHistory();
      history.record('First');
      history.undo();
      history.clear();
      expect({ canUndo: history.canUndo, canRedo: history.canRedo }).toEqual({ canUndo: false, canRedo: false });
    });

    it('returns false from loadFiles when quest.ini is invalid', () => {
      setupHistory();
      expect(
        QuestEditorHistory.loadFiles({ localization: new Map(), data: new Map([['quest.ini', 'invalid']]), unreadable: [] }),
      ).toBe(false);
    });

    it('returns false from loadFiles when QuestData produces fatalErrors', () => {
      setupHistory();
      expect(
        QuestEditorHistory.loadFiles({
          localization: new Map([['Localization.English.txt', '.,English\n']]),
          data: new Map([
            ['quest.ini', '[Quest]\nformat=21\ntype=MoM\n[QuestText]\nLocalization.English.txt\n[QuestData]\nevents.ini\n'],
            ['events.ini', '[TileBad]\n'],
          ]),
          unreadable: [],
        }),
      ).toBe(false);
    });

    it('returns false from undo and redo when loadFiles fails', () => {
      const history = setupHistory();
      history.record('step1');
      Game.get().qed!.newComponent('Event');
      history.record('step2');

      vi.spyOn(QuestEditorHistory, 'loadFiles').mockReturnValueOnce(false);
      const undoFail = history.undo();
      const undoOk = history.undo();
      vi.spyOn(QuestEditorHistory, 'loadFiles').mockReturnValueOnce(false);
      const redoFail = history.redo();
      expect({ undoFail, undoOk, redoFail }).toEqual({ undoFail: false, undoOk: true, redoFail: false });
    });

    it('falls back to QUEST_SELECTION when deleted and handles qed === null', () => {
      const history = setupHistory();
      Game.get().qed!.selection = 'DoesNotExist';
      history.record('s1');
      Game.get().qed!.newComponent('Event');
      history.undo();
      const fallbackSel = Game.get().qed!.selection;

      Game.get().qed = null;
      history.record('s2');
      const undoWithNullQed = history.undo();
      expect({ fallbackSel, undoWithNullQed }).toEqual({ fallbackSel: QUEST_SELECTION, undoWithNullQed: true });
    });
  });

  describe('QuestEditorVersions.ts', () => {
    it('returns empty defaults and builds EditorVersions folder for external paths', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, ['EventStart.text,One']);
      expect({
        list: QuestEditorVersions.list(QUEST_DIR),
        draft: QuestEditorVersions.draft(QUEST_DIR),
        ignored: QuestEditorVersions.ignored(QUEST_DIR),
        externalFolder: QuestEditorVersions.folderOf('/Other/MyQuest').includes('EditorVersions'),
        nowPositive: QuestEditorVersions.now() > 0,
      }).toEqual({
        list: [],
        draft: null,
        ignored: [],
        externalFolder: true,
        nowPositive: true,
      });
    });

    it('returns null from beforeSave when files are unchanged', () => {
      const ini = writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, ['EventStart.text,One']);
      const sameTexts = new Map([
        ['quest.ini', File.readAllText(ini)],
        ['events.ini', File.readAllText(QUEST_DIR + '/events.ini')],
        ['Localization.English.txt', File.readAllText(QUEST_DIR + '/Localization.English.txt')],
      ]);
      expect(QuestEditorVersions.beforeSave(QUEST_DIR, sameTexts)).toBeNull();
    });

    it('returns null from beforeSave when quest folder has no quest.ini and no existing files', () => {
      const emptyDir = '/AppData/Valkyrie/MoM/Editor/EmptyVerDir';
      if (Directory.exists(emptyDir)) Directory.delete(emptyDir, true);
      Directory.createDirectory(emptyDir);
      const res = QuestEditorVersions.beforeSave(emptyDir, new Map([['new.ini', '[Event0]\n']]));
      Directory.delete(emptyDir, true);
      expect(res).toBeNull();
    });

    it('creates version zips, handles same-tick collisions, and enforces keep limit', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, ['EventStart.text,One']);
      let tick = 1000;
      QuestEditorVersions.now = () => tick;
      QuestEditorVersions.keep = 2;

      const v1 = QuestEditorVersions.beforeSave(QUEST_DIR, new Map([['events.ini', '[EventStart]\n']]));
      const v1HasEvents = v1 !== null && QuestEditorVersions.filesOf(v1).includes('events.ini');
      const v2 = QuestEditorVersions.beforeSave(QUEST_DIR, new Map([['events.ini', '[EventStart]\n']]));
      tick = 2000;
      const v3 = QuestEditorVersions.beforeSave(QUEST_DIR, new Map([['newfile.ini', '[EventNew]\n']]));

      expect({
        v1Created: v1 !== null,
        v1HasEvents,
        distinctCollision: v2 !== v1,
        v3Created: v3 !== null,
        keptCount: QuestEditorVersions.list(QUEST_DIR).length,
      }).toEqual({
        v1Created: true,
        v1HasEvents: true,
        distinctCollision: true,
        v3Created: true,
        keptCount: 2,
      });
    });

    it('detects changes when file length is equal but content differs', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      const origEvents = File.readAllText(QUEST_DIR + '/events.ini');
      const modifiedSameLen = origEvents.replace('EventStart', 'EventStort');
      expect(QuestEditorVersions.beforeSave(QUEST_DIR, new Map([['events.ini', modifiedSameLen]]))).not.toBeNull();
    });

    it('restores saved version contents to disk', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      const v1 = QuestEditorVersions.beforeSave(QUEST_DIR, new Map([['events.ini', '[EventChanged]\n']]));
      File.writeAllText(QUEST_DIR + '/events.ini', 'changed');
      QuestEditorVersions.restore(QUEST_DIR, v1!);
      expect(File.readAllText(QUEST_DIR + '/events.ini')).toContain('[EventStart]');
    });

    it('restores saved version into an empty folder with no existing files to back up', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      const v1 = QuestEditorVersions.beforeSave(QUEST_DIR, new Map([['events.ini', '[EventChanged]\n']]));
      File.delete(QUEST_DIR + '/events.ini');
      File.delete(QUEST_DIR + '/quest.ini');
      File.delete(QUEST_DIR + '/Localization.English.txt');
      QuestEditorVersions.restore(QUEST_DIR, v1!);
      expect(File.readAllText(QUEST_DIR + '/events.ini')).toContain('[EventStart]');
    });

    it('returns null from draft and leaves version zips intact in dropDraft when only non-draft zips exist', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      QuestEditorVersions.beforeSave(QUEST_DIR, new Map([['events.ini', '[EventChanged]\n']]));
      QuestEditorVersions.dropDraft(QUEST_DIR);
      expect({
        draft: QuestEditorVersions.draft(QUEST_DIR),
        versionsCount: QuestEditorVersions.list(QUEST_DIR).length,
      }).toEqual({ draft: null, versionsCount: 1 });
    });

    it('manages keepDraft, draft, draftFiles, and dropDraft', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      const qFiles: QuestFiles = {
        localization: new Map([['Localization.English.txt', '.,English\n']]),
        data: new Map([['events.ini', '[EventDraft]\n']]),
        unreadable: [],
      };
      QuestEditorVersions.keepDraft(QUEST_DIR, qFiles);
      const d = QuestEditorVersions.draft(QUEST_DIR);
      const loadedDraft = QuestEditorVersions.draftFiles(d!.path);
      QuestEditorVersions.dropDraft(QUEST_DIR);
      expect({
        hadDraft: d !== null,
        draftEvents: loadedDraft.data.get('events.ini'),
        afterDrop: QuestEditorVersions.draft(QUEST_DIR),
      }).toEqual({
        hadDraft: true,
        draftEvents: '[EventDraft]\n',
        afterDrop: null,
      });
    });

    it('ignores unknown zip entry prefixes in draftFiles', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      const customDraft = QUEST_DIR + '/custom-draft.zip';
      File.writeAllBytes(customDraft, zipSync({ 'other/file.txt': new TextEncoder().encode('x') }));
      const df = QuestEditorVersions.draftFiles(customDraft);
      expect({ dataSize: df.data.size, locSize: df.localization.size }).toEqual({ dataSize: 0, locSize: 0 });
    });

    it('persists and clears ignored problem signatures', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      QuestEditorVersions.setIgnored(QUEST_DIR, ['sig1', 'sig2']);
      const saved = QuestEditorVersions.ignored(QUEST_DIR);
      QuestEditorVersions.setIgnored(QUEST_DIR, []);
      expect({ saved, cleared: QuestEditorVersions.ignored(QUEST_DIR) }).toEqual({
        saved: ['sig1', 'sig2'],
        cleared: [],
      });
    });

    it('removes versions directory on forget and handles missing directories safely', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      QuestEditorVersions.setIgnored(QUEST_DIR, ['sig1']);
      QuestEditorVersions.forget(QUEST_DIR);
      QuestEditorVersions.forget(QUEST_DIR);
      QuestEditorVersions.dropDraft(QUEST_DIR);
      QuestEditorVersions.setIgnored(QUEST_DIR, []);
      expect(Directory.exists(VERSIONS_DIR)).toBe(false);
    });
  });

  describe('EditorTools.ts', () => {
    const desktop = '/AppData/DesktopCovTest';

    beforeEach(() => {
      if (Directory.exists(desktop)) Directory.delete(desktop, true);
      Directory.createDirectory(desktop);
    });

    afterEach(() => {
      if (Directory.exists(desktop)) Directory.delete(desktop, true);
    });

    it('creates .valkyrie archive, .ini, and cover image in destination folder', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      openInEditor(QUEST_DIR);
      const dest1 = EditorTools.createPackage(desktop);
      expect({
        dest1,
        hasPkg: File.exists(dest1 + '/CovTest.valkyrie'),
        hasIni: File.exists(dest1 + '/CovTest.ini'),
        hasCover: File.exists(dest1 + '/cover.jpg'),
      }).toEqual({
        dest1: desktop + '/CovTest',
        hasPkg: true,
        hasIni: true,
        hasCover: true,
      });
    });

    it('increments package folder suffix on name collisions and handles missing cover image', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      openInEditor(QUEST_DIR);
      EditorTools.createPackage(desktop);
      const dest2 = EditorTools.createPackage(desktop);
      Game.get().currentQuest!.qd.quest.image = '';
      const dest3 = EditorTools.createPackage(desktop);
      expect([dest2, dest3]).toEqual([desktop + '/CovTest2', desktop + '/CovTest3']);
    });

    it('catches IOException when copying cover image and returns null', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      openInEditor(QUEST_DIR);
      Game.get().currentQuest!.qd.quest.image = 'cover.jpg';
      const spy = vi.spyOn(File, 'exists').mockImplementation((p) => Boolean(p && p.endsWith('cover.jpg')));
      const res = EditorTools.createPackage(desktop);
      spy.mockRestore();
      expect(res).toBeNull();
    });

    it('rethrows non-IOException errors from ZipManager.zipDirectory', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      openInEditor(QUEST_DIR);
      const zipSpy = vi.spyOn(ZipManager, 'zipDirectory').mockImplementation(() => {
        throw new Error('boom');
      });
      expect(() => EditorTools.createPackage(desktop)).toThrow('boom');
      zipSpy.mockRestore();
    });
  });

  describe('ToolsButton.ts', () => {
    it.each([
      [undefined, 2],
      ['1', 2],
      ['9', 4],
      ['3', 3],
    ] as const)('clamps ToolsButton.test() hero count for config=%s to %i', (cfgVal, expected) => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, [], ['minhero=2', 'maxhero=4']);
      openInEditor(QUEST_DIR);
      const game = Game.get();
      game.config.data.remove('Valkyrie');
      if (cfgVal !== undefined) game.config.data.add('Valkyrie', 'QuestEditorHeroCount', cfgVal);
      expect(ToolsButton.test()).toBe(expected);
    });

    it('starts test mode with campaign root and sets #heroes', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, [], ['minhero=2', 'maxhero=4']);
      openInEditor(QUEST_DIR);
      const game = Game.get();
      game.config.data.add('MoMPacks', 'MoMBase', 'true');
      ToolsButton.startTest(2, { root: '/AppData/CampaignRoot' });
      expect({
        testMode: game.testMode,
        originalPath: game.currentQuest!.originalPath,
        heroesVar: game.currentQuest!.vars.getValue('#heroes'),
      }).toEqual({
        testMode: true,
        originalPath: '/AppData/CampaignRoot',
        heroesVar: 2,
      });
    });

    it('supports custom heroes selector in MoM startTest', () => {
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, []);
      openInEditor(QUEST_DIR);
      ToolsButton.startTest(1, { heroes: (g) => [...g.cd.keys(HeroData)].slice(0, 1) });
      expect(Game.get().testMode).toBe(true);
    });

    it('starts test mode in D2E when displayHeroes is false', () => {
      const d2e = createEnvironment('D2E', join(root, 'packages', 'engine', 'data'), []);
      const d2eDir = '/AppData/Valkyrie/D2E/Editor/ToolsD2E';
      writeQuestFiles({ 'events.ini': ['[EventStart]', 'trigger=EventStart', ''] }, [], [], d2eDir, 'D2E');
      openInEditor(d2eDir);
      d2e.game.gameType.displayHeroes = () => false;
      ToolsButton.startTest(1);
      const testMode = d2e.game.testMode;
      Directory.delete(d2eDir, true);
      env = createEnvironment('MoM', join(root, 'packages', 'engine', 'data'), []);
      expect(testMode).toBe(true);
    });
  });
});
