// The player's own translation of a scenario (host/customTranslation.ts): what its check finds, and how it goes into the
// scenario's extracted copy. Not ported from Valkyrie.
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { File, Game, Path, VirtualFileSystem, setFileSystem, type QuestData } from '@universalis/engine';
import { MoMGameType } from '@universalis/module-mom';
import {
  addPlayersTranslation,
  applyTranslation,
  checkTranslation,
  localizationKeys,
  removeTranslation,
  savedTranslations,
  saveTranslation,
  scenarioTextsFromFolder,
  scenarioTextsFromPackage,
} from '../src/host/customTranslation.ts';

const QUEST = '[Quest]\nformat=21\ntype=MoM\ndefaultlanguage=English\n\n[QuestText]\nLocalization.English.txt\nLocalization.Spanish.txt\n';
const ENGLISH = '.,English\nquest.name,The House\nEventStart.text,"A long text,\nover two lines"\nEventEnd.text,The end\n';
const SPANISH = '.,Spanish\nquest.name,La casa\n';

function zip(files: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
}

const scenario = scenarioTextsFromPackage(
  zip({ 'quest.ini': QUEST, 'Localization.English.txt': ENGLISH, 'Localization.Spanish.txt': SPANISH, 'img/hall.png': 'x', 'audio/door.ogg': 'x' }),
);

describe('a translation of a scenario', () => {
  it('reads a Localization file as Valkyrie does, an entry over two lines as one', () => {
    expect([...localizationKeys(ENGLISH).keys]).toEqual(['quest.name', 'EventStart.text', 'EventEnd.text']);
    expect(localizationKeys('quest.name,x\n').language).toBeNull();
  });

  it('knows the scenario: its texts in its own language, its languages and its files', () => {
    expect(scenario.keys.size).toBe(3);
    expect(scenario.languages).toEqual(['English', 'Spanish']);
    expect(scenario.files).toContain('img/hall.png');
  });

  it('says what it translates and what it replaces, warning of what will not be used', () => {
    const check = checkTranslation(
      zip({
        'MyTranslation/Localization.French.txt': '.,French\nquest.name,La maison\nEventEnd.text,La fin\nOld.text,Vieux\n',
        'MyTranslation/img/hall.png': 'y',
        'MyTranslation/French/audio/door.ogg': 'y',
        'MyTranslation/img/garden.png': 'y',
        '__MACOSX/MyTranslation/._img': 'x',
      }),
      scenario,
      'Spanish',
    );
    expect(check.errors).toEqual([]);
    expect(check.language).toBe('French');
    expect([check.translated, check.total]).toEqual([2, 3]);
    expect(check.media).toEqual([
      { path: 'img/hall.png', kind: 'image', replaces: true },
      { path: 'audio/door.ogg', kind: 'sound', replaces: true },
      { path: 'img/garden.png', kind: 'image', replaces: false },
    ]);
    expect(check.warnings.map((w) => w.key)).toEqual(['TRANSLATION_UNKNOWN_TEXTS', 'TRANSLATION_UNUSED_FILES', 'TRANSLATION_OTHER_LANGUAGE']);
    expect(check.warnings[0]!.params).toEqual(['1', 'Old.text']);
  });

  it('says when it replaces the scenario’s own language, and refuses what cannot be used', () => {
    const own = checkTranslation(zip({ 'Localization.Spanish.txt': '.,Spanish\nquest.name,La mansión\n' }), scenario, 'Spanish');
    expect(own.warnings.map((w) => w.key)).toEqual(['TRANSLATION_REPLACES_OWN']);
    expect(checkTranslation(strToU8('not a zip'), scenario, 'Spanish').errors[0]!.key).toBe('TRANSLATION_NOT_ZIP');
    expect(checkTranslation(zip({ 'img/hall.png': 'y' }), scenario, 'Spanish').errors[0]!.key).toBe('TRANSLATION_NO_TEXTS_FILE');
    expect(checkTranslation(zip({ 'Localization.Klingon.txt': '.,Klingon\nquest.name,x\n' }), scenario, 'Spanish').errors[0]!.key).toBe('TRANSLATION_UNKNOWN_LANGUAGE');
    expect(checkTranslation(zip({ 'Localization.French.txt': 'quest.name,x\n' }), scenario, 'Spanish').errors[0]!.key).toBe('CHECK_LOCALIZATION_HEADER');
    const several = zip({ 'Localization.French.txt': '.,French\na,b\n', 'Localization.German.txt': '.,German\na,b\n' });
    expect(checkTranslation(several, scenario, 'Spanish').errors[0]!.key).toBe('TRANSLATION_SEVERAL_LANGUAGES');
  });

  it('goes into the extracted copy: in place of the scenario’s own texts, or listed as a new file, its media in the language’s folder', () => {
    const folder = '/temp/Valkyrie/House.valkyrie';
    const extract = () => {
      File.writeAllText(Path.combine(folder, 'quest.ini'), QUEST);
      File.writeAllText(Path.combine(folder, 'Localization.English.txt'), ENGLISH);
      File.writeAllText(Path.combine(folder, 'Localization.Spanish.txt'), SPANISH);
    };
    extract();
    applyTranslation(folder, zip({ 'Localization.Spanish.txt': '.,Spanish\nquest.name,La mansión\n', 'img/hall.png': 'y' }), 'Spanish');
    expect(File.readAllText(Path.combine(folder, 'Localization.Spanish.txt'))).toContain('La mansión');
    expect(File.readAllText(Path.combine(folder, 'Spanish/img/hall.png'))).toBe('y');
    expect(File.readAllText(Path.combine(folder, 'quest.ini'))).toBe(QUEST);

    extract();
    applyTranslation(folder, zip({ 'Localization.French.txt': '.,French\nquest.name,La maison\n' }), 'French');
    expect(File.readAllText(Path.combine(folder, 'quest.ini'))).toContain('[QuestText]\nLocalization.French.txt\nLocalization.English.txt');
    expect(scenarioTextsFromFolder(folder).languages).toEqual(['French', 'English', 'Spanish']);
  });
});

describe('customTranslation', () => {
  let prevGame: Game | null;
  let scenarioData: ReturnType<typeof scenarioTextsFromPackage>;

  beforeEach(() => {
    setFileSystem(new VirtualFileSystem());
    prevGame = Game.game;
    Game.game = { currentLang: 'English', gameType: new MoMGameType(), questsList: {} } as unknown as Game;
    scenarioData = scenarioTextsFromPackage(
      zip({
        'quest.ini': '[Quest]\nformat=21\ntype=MoM\ndefaultlanguage=English\n[QuestText]\nLocalization.English.txt\n',
        'Localization.English.txt': '.,English\nquest.name,House\n',
      }),
    );
  });

  afterEach(() => {
    Game.game = prevGame;
  });

  it('savedTranslations returns empty list when no translations exist', () => {
    expect(savedTranslations('MyScenario')).toEqual([]);
  });

  it('saveTranslation returns false on initial save and true on overwrite', () => {
    const trZip = zip({ 'Localization.Spanish.txt': '.,Spanish\nquest.name,Casa\n' });
    const check = checkTranslation(trZip, scenarioData, 'Spanish');
    const first = saveTranslation('MyScenario', trZip, 'es.zip', check);
    const second = saveTranslation('MyScenario', trZip, 'es.zip', check);
    expect({ first, second }).toEqual({ first: false, second: true });
  });

  it('savedTranslations ignores corrupt JSON and mismatched-language manifests', () => {
    const trZip = zip({ 'Localization.Spanish.txt': '.,Spanish\nquest.name,Casa\n' });
    saveTranslation('MyScenario', trZip, 'es.zip', checkTranslation(trZip, scenarioData, 'Spanish'));
    File.writeAllText('/AppData/Valkyrie/MoM/Translations/myscenario/French.json', '{bad json');
    File.writeAllText('/AppData/Valkyrie/MoM/Translations/myscenario/Italian.json', JSON.stringify({ language: 'Italian' }));
    expect(savedTranslations('MyScenario')).toHaveLength(1);
  });

  it('addPlayersTranslation clears existing matching-language localization files to header only', () => {
    const trZip = zip({ 'Localization.Spanish.txt': '.,Spanish\nquest.name,Casa\n' });
    saveTranslation('MyScenario', trZip, 'es.zip', checkTranslation(trZip, scenarioData, 'Spanish'));
    const questPath = '/Work/MyScenario';
    File.writeAllText(`${questPath}/quest.ini`, '[Quest]\nformat=21\n[QuestText]\nLocalization.English.txt\nLocalization.Spanish.txt\nLocalization.Spanish2.txt\n');
    File.writeAllText(`${questPath}/Localization.English.txt`, '.,English\nquest.name,House\n');
    File.writeAllText(`${questPath}/Localization.Spanish.txt`, '.,Spanish\nquest.name,Casa1\n');
    File.writeAllText(`${questPath}/Localization.Spanish2.txt`, '.,Spanish\nquest.name,Casa2\n');
    addPlayersTranslation({ identifier: 'MyScenario', path: questPath } as unknown as QuestData.Quest, 'Spanish');
    expect(File.readAllText(`${questPath}/Localization.Spanish2.txt`)).toBe('.,Spanish\n');
  });

  it('addPlayersTranslation handles missing quest.ini without throwing', () => {
    expect(() =>
      addPlayersTranslation({ identifier: 'MyScenario', path: '/MissingQuest' } as unknown as QuestData.Quest, 'Spanish'),
    ).not.toThrow();
  });

  it('saveTranslation handles sound media replacement', () => {
    const trSound = zip({ 'Localization.Spanish.txt': '.,Spanish\nquest.name,Casa\n', 'audio/door.ogg': 's' });
    const scenWithSound = scenarioTextsFromPackage(
      zip({
        'quest.ini': '[Quest]\nformat=21\ntype=MoM\ndefaultlanguage=English\n[QuestText]\nLocalization.English.txt\n',
        'Localization.English.txt': '.,English\nquest.name,House\n',
        'audio/door.ogg': 's',
      }),
    );
    const checkSound = checkTranslation(trSound, scenWithSound, 'Spanish');
    expect(saveTranslation('MyScenarioSound', trSound, 'sound.zip', checkSound)).toBe(false);
  });

  it('applyTranslation adds [QuestText] when absent and avoids overwriting existing localization file', () => {
    const noQt = '/Work/NoQuestText';
    File.writeAllText(`${noQt}/quest.ini`, '[Quest]\nformat=21\n');
    File.writeAllText(`${noQt}/Localization.French.txt`, '.,French\nold,old\n');
    applyTranslation(noQt, zip({ 'Localization.French.txt': '.,French\na,b\n', 'misc/readme.txt': 'hi' }), 'French');
    expect({
      hasQuestText: File.readAllText(`${noQt}/quest.ini`).includes('[QuestText]'),
      numberedExists: File.exists(`${noQt}/Localization.French.2.txt`),
    }).toEqual({ hasQuestText: true, numberedExists: true });
  });

  it('checkTranslation classifies non-localization, non-audio, non-image files as other media', () => {
    const checkOther = checkTranslation(
      zip({ 'Localization.French.txt': '.,French\nquest.name,X\n', 'misc/readme.txt': 'hi' }),
      scenarioData,
      'French',
    );
    expect(checkOther.media).toContainEqual(expect.objectContaining({ kind: 'other' }));
  });

  it('scenarioTextsFromPackage throws on invalid zip bytes', () => {
    expect(() => scenarioTextsFromPackage(strToU8('bad'))).toThrow();
  });

  it.each([
    ['missing quest.ini', { 'other.txt': 'x' }],
    ['missing [QuestText] file', { 'quest.ini': '[Quest]\nformat=21\ndefaultlanguage=English\n[QuestText]\nMissing.txt\n' }],
  ])('scenarioTextsFromPackage returns empty keys when %s', (_label, files) => {
    expect(scenarioTextsFromPackage(zip(files)).keys.size).toBe(0);
  });

  it('scenarioTextsFromPackage parses quoted multiline CSV values', () => {
    const quoted = scenarioTextsFromPackage(
      zip({
        'quest.ini': '[Quest]\nformat=21\ndefaultlanguage=English\n[QuestText]\nLocalization.English.txt\n',
        'Localization.English.txt': '.,English\r\nquest.name,"A ""quoted""\r\nvalue"\r\n',
      }),
    );
    expect(quoted.keys.has('quest.name')).toBe(true);
  });

  it('checkTranslation reports TRANSLATION_UNKNOWN_LANGUAGE for unknown language', () => {
    const res = checkTranslation(zip({ 'Localization.Klingon.txt': '.,Klingon\na,b\n' }), scenarioData, 'English');
    expect(res.errors).toContainEqual(expect.objectContaining({ key: 'TRANSLATION_UNKNOWN_LANGUAGE' }));
  });

  it('checkTranslation reports TRANSLATION_NOTHING_TRANSLATED when no keys match', () => {
    const res = checkTranslation(zip({ 'Localization.French.txt': '.,Spanish\nother,x\n' }), scenarioData, 'Spanish');
    expect(res.warnings).toContainEqual(expect.objectContaining({ key: 'TRANSLATION_NOTHING_TRANSLATED' }));
  });

  it('applyTranslation ignores non-zip input and zips without localization files', () => {
    const questPath = '/Work/SkipApply';
    File.writeAllText(`${questPath}/quest.ini`, '[Quest]\nformat=21\n');
    applyTranslation(questPath, strToU8('not a zip'), 'Spanish');
    applyTranslation(questPath, zip({ 'img/a.png': 'x' }), 'Spanish');
    expect(File.readAllText(`${questPath}/quest.ini`)).toBe('[Quest]\nformat=21\n');
  });

  it('removeTranslation deletes a previously saved translation', () => {
    const trZip = zip({ 'Localization.Spanish.txt': '.,Spanish\nquest.name,Casa\n' });
    saveTranslation('MyScenario', trZip, 'es.zip', checkTranslation(trZip, scenarioData, 'Spanish'));
    removeTranslation('MyScenario', 'Spanish');
    expect(savedTranslations('MyScenario')).toEqual([]);
  });
});
