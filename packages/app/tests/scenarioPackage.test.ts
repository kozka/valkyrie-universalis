// What the app checks in a scenario the player adds (host/scenarioPackage.ts). Not ported from Valkyrie.
import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { checkScenarioPackage, type PackageCheck } from '../src/host/scenarioPackage.ts';

const QUEST = '[Quest]\nformat=21\ntype=MoM\ndefaultlanguage=English\n\n[QuestText]\nLocalization.English.txt\n\n[QuestData]\nevents.ini\n';
const TEXT = '.,English\nquest.name,Made here\n';
const EVENTS = '[EventStart]\ntrigger=EventStart\nbuttons=1\nevent1=EventNext\n\n[EventNext]\nbuttons=1\n';

function zip(files: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
}

function scenario(check: PackageCheck): Extract<PackageCheck, { kind: 'scenario' }> {
  if (check.kind !== 'scenario') throw new Error(`Not a scenario: ${check.kind}`);
  return check;
}

describe('a scenario the player adds', () => {
  it('is kept as it is when it is right', () => {
    const bytes = zip({ 'quest.ini': QUEST, 'Localization.English.txt': TEXT, 'events.ini': EVENTS });
    const check = scenario(checkScenarioPackage(bytes));
    expect(check.bytes).toBe(bytes);
    expect(check.fixedFrom).toBeNull();
    expect(check.quest.get('type')).toBe('MoM');
    expect(check.errors).toEqual([]);
    expect(check.warnings).toEqual([]);
  });

  it('is not a zip, or has no quest.ini', () => {
    expect(checkScenarioPackage(strToU8('Rar!')).kind).toBe('not-zip');
    expect(checkScenarioPackage(zip({ 'readme.txt': 'x' })).kind).toBe('no-quest-ini');
  });

  it('is taken out of the one folder a player zipped, leaving out what a Mac adds', () => {
    const bytes = zip({
      'MyScenario/quest.ini': QUEST,
      'MyScenario/Localization.English.txt': TEXT,
      'MyScenario/events.ini': EVENTS,
      '__MACOSX/MyScenario/._quest.ini': 'x',
    });
    const check = scenario(checkScenarioPackage(bytes));
    expect(check.fixedFrom).toBe('MyScenario');
    expect(Object.keys(unzipSync(check.bytes)).sort()).toEqual(['Localization.English.txt', 'events.ini', 'quest.ini']);
    expect(check.errors).toEqual([]);
  });

  it('tells what stops Valkyrie from opening it', () => {
    const blank = scenario(checkScenarioPackage(zip({ 'quest.ini': QUEST, 'Localization.English.txt': TEXT, 'events.ini': '[EventStart]\n  \nbuttons=1\n' })));
    expect(blank.errors).toEqual([{ key: 'CHECK_BLANK_LINE', params: ['events.ini', '2'] }]);
    const header = scenario(checkScenarioPackage(zip({ 'quest.ini': QUEST, 'Localization.English.txt': '\nquest.name,x\n', 'events.ini': EVENTS })));
    expect(header.errors).toEqual([{ key: 'CHECK_LOCALIZATION_HEADER', params: ['Localization.English.txt'] }]);
    const format = scenario(checkScenarioPackage(zip({ 'quest.ini': QUEST.replace('format=21', 'format=99'), 'Localization.English.txt': TEXT, 'events.ini': EVENTS })));
    expect(format.errors.map((e) => e.key)).toEqual(['CHECK_FORMAT']);
    const noText = scenario(checkScenarioPackage(zip({ 'quest.ini': '[Quest]\nformat=21\ntype=MoM\n' })));
    expect(noText.errors.map((e) => e.key)).toEqual(['CHECK_NO_QUESTTEXT']);
  });

  it('warns of files that are missing and of buttons to events that do not exist', () => {
    const check = scenario(checkScenarioPackage(zip({ 'quest.ini': QUEST, 'events.ini': EVENTS.replace('event1=EventNext', 'event1=EventNxt') })));
    expect(check.errors).toEqual([]);
    expect(check.warnings).toEqual([
      { key: 'CHECK_MISSING_FILE', params: ['Localization.English.txt'] },
      { key: 'CHECK_MISSING_EVENT', params: ['EventStart', 'EventNxt'] },
    ]);
  });
});

describe('host/scenarioPackage', () => {
  function scenarioSummary(files: Record<string, string>) {
    const res = checkScenarioPackage(zip(files));
    if (res.kind !== 'scenario') return { kind: res.kind };
    return {
      kind: res.kind,
      fixedFrom: res.fixedFrom,
      errors: res.errors.map((e) => e.key),
      warnings: res.warnings.map((w) => w.key),
    };
  }

  it('checkScenarioPackage warns on missing QuestData files and overflows >6 missing events', () => {
    const events = Array.from({ length: 7 }, (_, i) => `event${i + 1}=Missing${i + 1}`).join('\n');
    expect(
      scenarioSummary({
        'quest.ini': '[Quest]\nformat=21\ntype=MoM\n[QuestText]\nLocalization.English.txt\n[QuestData]\nevents.ini\nmissing.ini\n',
        'Localization.English.txt': '.,English\nquest.name,Test\n',
        'events.ini': `[EventStart]\n${events}\n`,
      }),
    ).toMatchObject({
      kind: 'scenario',
      warnings: expect.arrayContaining(['CHECK_MORE', 'CHECK_MISSING_FILE']),
    });
  });

  it('checkScenarioPackage unwraps single subfolder and reports format, header, blank line, and missing file issues', () => {
    expect(
      scenarioSummary({
        'MyFolder/quest.ini': '[Quest]\nformat=999\n[QuestText]\nLocalization.English.txt\nLocalization.Spanish.txt\n[QuestData]\nevents.ini\n',
        'MyFolder/Localization.Spanish.txt': 'no_comma\n',
        'MyFolder/events.ini': '[Event1]\n   \n',
      }),
    ).toMatchObject({
      kind: 'scenario',
      fixedFrom: 'MyFolder',
      errors: expect.arrayContaining(['CHECK_FORMAT', 'CHECK_LOCALIZATION_HEADER', 'CHECK_BLANK_LINE']),
      warnings: expect.arrayContaining(['CHECK_MISSING_FILE']),
    });
  });

  it('checkScenarioPackage reports blank lines in root quest.ini', () => {
    expect(scenarioSummary({ 'quest.ini': '[Quest]\n   \nformat=21\n' })).toMatchObject({
      kind: 'scenario',
      errors: expect.arrayContaining(['CHECK_BLANK_LINE']),
    });
  });

  it('checkScenarioPackage reports missing [QuestText] section', () => {
    expect(scenarioSummary({ 'quest.ini': '[Quest]\nformat=21\n' })).toMatchObject({
      kind: 'scenario',
      errors: expect.arrayContaining(['CHECK_NO_QUESTTEXT']),
    });
  });

  it('checkScenarioPackage ignores __MACOSX and .DS_Store when unwrapping folder', () => {
    expect(
      scenarioSummary({
        '__MACOSX/._MyFolder': 'x',
        'MyFolder/.DS_Store': 'x',
        'MyFolder/quest.ini': '[Quest]\nformat=21\n[QuestText]\nLocalization.English.txt\n[QuestData]\nevents.ini\n',
        'MyFolder/Localization.English.txt': '.,English\nquest.name,Test\n',
        'MyFolder/events.ini': '[Event1]\nevent1=\nevent2=Sub/quest.ini\n[Event2]\n   \n',
      }),
    ).toMatchObject({
      kind: 'scenario',
      fixedFrom: 'MyFolder',
      errors: expect.arrayContaining(['CHECK_BLANK_LINE']),
    });
  });

  it('checkScenarioPackage reports blank lines in wrapped quest.ini', () => {
    expect(scenarioSummary({ 'MyFolder/quest.ini': '[Quest]\n   \nformat=21\n' })).toMatchObject({
      kind: 'scenario',
      errors: expect.arrayContaining(['CHECK_BLANK_LINE']),
    });
  });

  it('checkScenarioPackage returns no-quest-ini when archive has multiple top-level folders', () => {
    expect(checkScenarioPackage(zip({ 'A/x.txt': '1', 'B/y.txt': '2' })).kind).toBe('no-quest-ini');
  });

  it('checkScenarioPackage handles CR-only localization and duplicate sections', () => {
    expect(
      scenarioSummary({
        'quest.ini': '[Quest]\n[QuestText]\nLocalization.English.txt\n[QuestData]\na.ini\nb.ini\n',
        'Localization.English.txt': '.,English\rquest.name,Test\r',
        'a.ini': '[Event1]\nbuttons=1\nevent1=Event2\n[Event2]\n',
        'b.ini': '[Event1]\n',
      }),
    ).toMatchObject({
      kind: 'scenario',
      errors: expect.arrayContaining(['CHECK_FORMAT']),
    });
  });
});
