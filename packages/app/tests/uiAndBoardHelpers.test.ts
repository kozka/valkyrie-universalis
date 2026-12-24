import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { DictionaryI18n, Game, LocalizationRead } from '@universalis/engine';
import { schematicTile, tilePictureSize } from '../src/board/schematicTiles.ts';
import { languageCode, languageInSentence, languageName } from '../src/ui/languages.ts';
import { spokenSymbols } from '../src/ui/symbolNames.ts';
import { parseTmp, tmpPlainText, tmpReplaceInline } from '../src/ui/tmpParse.ts';

beforeAll(() => {
  const uniDict = new DictionaryI18n();
  uniDict.addData(
    readFileSync(path.join(import.meta.dirname, '..', 'src', 'i18n', 'Localization.English.txt'), 'utf8').split('\n'),
  );
  uniDict.addData(
    readFileSync(path.join(import.meta.dirname, '..', 'src', 'editor', 'i18n', 'Localization.English.txt'), 'utf8').split('\n'),
  );
  LocalizationRead.removeDictionary('uni');
  LocalizationRead.addDictionary('uni', uniDict);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('board/schematicTiles', () => {
  it.each([
    'img/Tile_Alley_1_MAD20.dds',
    'C:\\tiles\\Tile_Alley_1_MAD20',
  ])('schematicTile resolves %s', (tilePath) => {
    expect(schematicTile(tilePath)).toBeDefined();
  });

  it('schematicTile returns undefined for unknown tiles', () => {
    expect(schematicTile('not_a_tile.png')).toBeUndefined();
  });

  it('tilePictureSize returns positive dimensions for a known tile', () => {
    expect(tilePictureSize('Tile_Alley_1_MAD20.png')?.width).toBeGreaterThan(0);
  });

  it('tilePictureSize returns null for a missing tile', () => {
    expect(tilePictureSize('missing_tile.png')).toBeNull();
  });
});

describe('ui/languages & ui/symbolNames', () => {
  it('languageCode defaults unknown language to en', () => {
    expect(languageCode('Unknown')).toBe('en');
  });

  it('languageInSentence formats Spanish in English', () => {
    expect(languageInSentence('Spanish', 'English')).toMatch(/spanish/i);
  });

  it('languageName formats Spanish in English', () => {
    expect(languageName('Spanish', 'English')).toMatch(/^Spanish/i);
  });

  it.each([
    ['languageInSentence', () => languageInSentence('Spanish', 'English')],
    ['languageName', () => languageName('Spanish', 'English')],
  ])('%s falls back to raw language name when Intl.DisplayNames throws', (_name, fn) => {
    vi.stubGlobal('Intl', {
      DisplayNames: function () {
        throw new Error('no Intl');
      },
    });
    expect(fn()).toBe('Spanish');
  });

  it.each([
    ['MoM', 'Test \uf200 and \uf206 and \uf20a', 'Strength'],
    ['D2E', 'Test \u2265 and \ue800', 'health'],
  ])('spokenSymbols translates %s glyph codes', (gameTypeName, text, expectedWord) => {
    const prevGame = Game.game;
    try {
      (Game as unknown as { game: unknown }).game = { gameType: { typeName: () => gameTypeName } };
      expect(spokenSymbols(text)).toContain(expectedWord);
    } finally {
      (Game as unknown as { game: unknown }).game = prevGame;
    }
  });
});

describe('ui/tmpParse', () => {
  it('tmpReplaceInline converts inline tags such as <br> and <style>', () => {
    expect(tmpReplaceInline('a<br>b<nbsp>c<zwsp>d<style="H1">Hi</style><style="NONE"></style>')).toContain('\n');
  });

  it('parseTmp parses rich TMP markup into multiple lines', () => {
    const rich = [
      '<noparse><b>literal</b></noparse>',
      '<b><i><s><u><mark=#11223344><mark color=#abc><sub><sup>text</sup></sub></mark></mark></u></s></i></b>',
      '<i angle=15>slanted</i><i angle=999>bad</i>',
      '<font-weight=700>bold</font-weight><font-weight=bad>no</font-weight>',
      '<pos=10>x</pos><space=5px> <space=1em><voffset=2px>up</voffset><page><nobr>nb</nobr>',
      '<size=+2>big</size><size=150%>pct</size><size=1.5em>em</size><size=bad>x</size>',
      '<font="LiberationSans SDF">f</font><font="Unknown">u</font>',
      '<material="LiberationSans SDF - Outline">m</material><alpha=#80>',
      '<a href=x>a</a><link="1">L</link><action>A</action><sprite=0>',
      '<align=left>left</align><align=justified>j</align><align=bad>b</align>',
      '<width=50%>w</width><width=1em>badw</width>',
      '<color=#ff00ff>hex</color><color=#1234>hex4</color><color=#zzzzzz>bad</color><color=red>r</color><color=unknown>u</color>',
      '<#0f0>short</#0f0><#12>badhex',
      '<gradient=x>g</gradient><cspace=1px>cs</cspace><mspace=1px>ms</mspace><class=x>c</class>',
      '<indent=10px>in</indent><line-indent=5px>li</line-indent>',
      '<lowercase>A</lowercase><allcaps>b</allcaps><uppercase>c</uppercase><smallcaps>d</smallcaps>',
      '<margin=10%>m</margin><margin left=5px right=1em>m2</margin><margin-left=2px>ml</margin-left><margin-right=2px>mr</margin-right>',
      '<line-height=140%>lh</line-height><line-height=20px>lh2</line-height>',
      '<scale=2>s</scale><rotate=45>r</rotate><table><tr><th><td></td></th></tr></table>',
      '<MixedCase>kept</MixedCase><unknown>kept2</unknown><unclosed',
      '<b  >two spaces</b><b   >three</b><averylongtagnamethatexceedssixteen>long</><size=-5.25,1>neg</size>',
      '<i angle=10>a</i><font-weight=500>w</font-weight><color=#11223344>c</color><size=20px>s</size>',
      '<style=H1>s</style><font=default>f</font><material=default>m</material>',
      '<margin=10px>m</margin><voffset=1em>v</voffset><cspace=1em>c</cspace></margin></indent></line-indent></width></line-height></cspace></voffset></nobr>',
    ].join('\n');

    expect(parseTmp(rich).length).toBeGreaterThan(10);
  });

  it('tmpPlainText strips tags and preserves line breaks', () => {
    expect(tmpPlainText('<b>Hello</b><br><i>World</i>')).toBe('Hello\nWorld');
  });
});
