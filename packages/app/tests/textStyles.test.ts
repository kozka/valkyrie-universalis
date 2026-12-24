// The formats of a scenario's texts (src/editor/textStyles.ts), as the skill mansiones-valkyrie sets them out in
// references/formato-textos.md: what each one writes in the editor's language, with its tags closed as the checks
// want them, the move into the explored area as the check of explorations looks for it, and the sentence that places
// an event's tiles by their official names. Not ported from Valkyrie.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { DictionaryI18n, LocalizationRead, richTagProblems } from '@universalis/engine';
import { stylesFor, TEXT_STYLES, tileStyle } from '../src/editor/textStyles.ts';

const folder = path.join(import.meta.dirname, '..', 'src', 'editor', 'i18n');
const style = (id: string) => TEXT_STYLES.find((s) => s.id === id)!;

/** Runs what is given with the editor's texts in Spanish. */
function inSpanish(run: () => void): void {
  const dictionary = LocalizationRead.selectDictionary('edi')!;
  const before = dictionary.currentLanguage;
  dictionary.currentLanguage = 'Spanish';
  try {
    run();
  } finally {
    dictionary.currentLanguage = before;
  }
}

describe('the formats of the texts', () => {
  beforeAll(() => {
    // The dictionary as the app's editor/text.ts loads it; the tests read it in English
    const dictionary = new DictionaryI18n();
    for (const language of ['English', 'Spanish']) dictionary.addData(readFileSync(path.join(folder, `Localization.${language}.txt`), 'utf8').split('\n'));
    LocalizationRead.removeDictionary('edi');
    LocalizationRead.addDictionary('edi', dictionary);
  });

  it('write the palette of the skill', () => {
    // A test as La bruma maldita 2 writes it: the skill in blue, the successes it needs after a colon
    expect(style('TEST').write()).toEqual(['<color=#00BFFF><b>', '{observation}', '</b></color>:2']);
    expect(style('TEST').wrap()).toEqual(['<color=#00BFFF><b>', '</b></color>']);
    expect(style('GAIN').write().join('')).toBe('<color=#7CFC00>«You gain 1{clue}»</color>');
    expect(style('LOSS').write().join('')).toBe('<color=#DC143C>«⚠ You suffer 1 Horror»</color>');
    expect(style('CLUES').write().join('')).toBe('<color=#7CFC00>«Each investigator starts with 2{clue}»</color>');
    expect(style('PLACE').write().join('')).toBe('<color=#FFD700>⪻Place a Cultist as indicated⪼</color>');
    expect(style('PLACE').wrap()).toEqual(['<color=#FFD700>⪻', '⪼</color>']);
    expect(style('NOTE').write()).toEqual(['<color=#7D90A6>Note: ', 'explain the rule here.', '</color>']);
    expect(style('WARNING').write().join('')).toBe('<color=#FF8C00>⚠ Very little time is left ⚠</color>');
    expect(style('RULES').write().join('')).toBe('<color=#FFEBCD>Rules:\n▪ one rule on each line</color>');
    expect(style('MYTHOS').write()).toEqual(['<color=#800080><b>✦</b></color> ', '', '']);
    expect(style('DIVIDER').write().join('')).toBe('<color=#BDB76B>━━━━⊱⋆⊰━━━━</color>');
    expect(style('HERO').write()).toEqual(['<color=#00FFFF>', '{rnd:hero}', '</color>']);
    expect(style('ACTION').write()).toEqual(['<color=#7B68EE>{action}</color> ', '', '']);
    // Only the dialogs take those of a line of their own
    expect(TEXT_STYLES.filter((s) => s.block === true).map((s) => s.id)).toEqual(['RULES', 'DIVIDER']);
  });

  it('close every tag they open, around what is selected too', () => {
    for (const s of stylesFor(['TileHall', 'TileStudy'])) {
      expect(richTagProblems(s.write().join('')), s.id).toEqual([]);
      expect(richTagProblems(s.wrap().join('<b>chosen</b>')), s.id).toEqual([]);
    }
  });

  it('say what is always said with the words of the store, in each language', () => {
    // QuestChecks.checkExploreMove, as the skill's validator
    const said = /mover(se|te|os)|entrar? en la (zona|sala|habitación)|may move|move into/i;
    expect(style('MOVE').write().join('')).toBe('<color=#7CFC00>«You may move 1 space into the explored area»</color>');
    expect(style('MOVE').write().join('')).toMatch(said);
    inSpanish(() => {
      expect(style('MOVE').write().join('')).toBe('<color=#7CFC00>«Tienes la oportunidad de moverte 1 espacio hacia la zona explorada»</color>');
      expect(style('MOVE').write().join('')).toMatch(said);
      expect(style('CLUES').write().join('')).toBe('<color=#7CFC00>«Cada investigador comienza con 2{clue}»</color>');
      expect(style('PLACE').write().join('')).toBe('<color=#FFD700>⪻Coloca un Sectario en el lugar señalado⪼</color>');
      expect(style('TEST').write()).toEqual(['<color=#00BFFF><b>', '{observation}', '</b></color>:2']);
      expect(style('NOTE').wrap()).toEqual(['<color=#7D90A6>Nota: ', '</color>']);
    });
  });

  it("place an event's tiles by their official names, in the text of an event that adds them", () => {
    // Valkyrie's {c:…} gives each tile's name in the player's language: the piece the table looks for
    expect(tileStyle(['TileHall']).write()).toEqual(['<color=#FFD700>⪻Place the {c:TileHall} tile⪼</color>', '', '']);
    expect(tileStyle(['TileHall', 'TileStudy', 'TileAttic']).write().join('')).toBe('<color=#FFD700>⪻Place the {c:TileHall}, {c:TileStudy} and {c:TileAttic} tiles⪼</color>');
    inSpanish(() => {
      expect(tileStyle(['TileHall']).write().join('')).toBe('<color=#FFD700>⪻Coloca el módulo {c:TileHall}⪼</color>');
      expect(tileStyle(['TileHall', 'TileStudy']).write().join('')).toBe('<color=#FFD700>⪻Coloca los módulos {c:TileHall} y {c:TileStudy}⪼</color>');
    });
    // It takes the place of what is selected (a room named by the story, where it goes), and only where tiles are added
    expect(tileStyle(['TileHall']).replaces).toBe(true);
    expect(stylesFor([])).toBe(TEXT_STYLES);
    expect(stylesFor(['TileHall']).map((s) => s.id)).toEqual(['TEST', 'GAIN', 'LOSS', 'MOVE', 'CLUES', 'PLACE', 'TILE', 'NOTE', 'WARNING', 'RULES', 'MYTHOS', 'DIVIDER', 'HERO', 'ACTION']);
  });

  it('around() falls back when {0} placeholder is absent in edi dictionary', () => {
    const prev = LocalizationRead.selectDictionary('edi')!;
    const temp = new DictionaryI18n();
    temp.addData(['.,English', 'EDITOR_STYLE_TEST_TEXT,noplaceholder']);
    LocalizationRead.removeDictionary('edi');
    LocalizationRead.addDictionary('edi', temp);
    try {
      const testStyle = TEXT_STYLES.find((s) => s.id === 'TEST')!;
      expect(testStyle.write()).toHaveLength(3);
    } finally {
      LocalizationRead.removeDictionary('edi');
      LocalizationRead.addDictionary('edi', prev);
    }
  });

  it('stylesFor returns all TEXT_STYLES for empty selection', () => {
    expect(stylesFor([])).toHaveLength(TEXT_STYLES.length);
  });
});
