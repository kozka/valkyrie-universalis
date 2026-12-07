// The formats of a scenario's texts (src/editor/textStyles.ts), as the skill mansiones-valkyrie sets them out in
// references/formato-textos.md: what each one writes in the editor's language, with its tags closed as the checks
// want them, and the free move after exploring as the check of explorations looks for it. Not ported from Valkyrie.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { DictionaryI18n, LocalizationRead, richTagProblems } from '@universalis/engine';
import { TEXT_STYLES } from '../src/editor/textStyles.ts';

const folder = path.join(import.meta.dirname, '..', 'src', 'editor', 'i18n');
const style = (id: string) => TEXT_STYLES.find((s) => s.id === id)!;

describe('the formats of the texts', () => {
  beforeAll(() => {
    // The dictionary as the app's editor/text.ts loads it; the tests read it in English
    const dictionary = new DictionaryI18n();
    for (const language of ['English', 'Spanish']) dictionary.addData(readFileSync(path.join(folder, `Localization.${language}.txt`), 'utf8').split('\n'));
    LocalizationRead.removeDictionary('edi');
    LocalizationRead.addDictionary('edi', dictionary);
  });

  it('write the palette of the skill', () => {
    expect(style('TEST').write()).toEqual(['Make a <color=#00BFFF><b>', '{observation}', '</b></color> test (2).']);
    expect(style('TEST').wrap()).toEqual(['<color=#00BFFF><b>', '</b></color>']);
    expect(style('GAIN').write().join('')).toBe('<color=#7CFC00>«You gain 1{clue}»</color>');
    expect(style('LOSS').write().join('')).toBe('<color=#DC143C>«⚠ You suffer 1 Horror»</color>');
    expect(style('CLUES').write().join('')).toBe('<color=#7CFC00>«Each investigator starts with 2{clue}»</color>');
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
    for (const s of TEXT_STYLES) {
      expect(richTagProblems(s.write().join('')), s.id).toEqual([]);
      expect(richTagProblems(s.wrap().join('<b>chosen</b>')), s.id).toEqual([]);
    }
  });

  it('say the free move as the check of explorations looks for it, in each language', () => {
    // QuestChecks.checkExploreMove, as the skill's validator
    const said = /mover(se|te|os)|entrar? en la (zona|sala|habitación)|may move|move into/i;
    expect(style('MOVE').write().join('')).toBe('<color=#7CFC00>«The investigator who explored may move 1 space into the revealed area for free»</color>');
    expect(style('MOVE').write().join('')).toMatch(said);
    const dictionary = LocalizationRead.selectDictionary('edi')!;
    const before = dictionary.currentLanguage;
    dictionary.currentLanguage = 'Spanish';
    try {
      expect(style('MOVE').write().join('')).toBe('<color=#7CFC00>«Quien ha explorado puede moverse gratis 1 espacio a la zona que acaba de revelar»</color>');
      expect(style('MOVE').write().join('')).toMatch(said);
      expect(style('CLUES').write().join('')).toBe('<color=#7CFC00>«Cada investigador empieza con 2{clue}»</color>');
      expect(style('TEST').write()).toEqual(['Realiza una tirada de <color=#00BFFF><b>', '{observation}', '</b></color> (2).']);
      expect(style('NOTE').wrap()).toEqual(['<color=#7D90A6>Nota: ', '</color>']);
    } finally {
      dictionary.currentLanguage = before;
    }
  });
});
