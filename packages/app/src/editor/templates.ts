// The editor's templates: things most scenarios have (counted in the store's: a start, a door, a search, a person to
// talk to, an ending), made whole at a press or dropped on the map, with every event linked and sample texts to
// write over. What they make is ordinary components, as an author would by hand, so Valkyrie reads them as any other.
// The texts are the scenario's, not the editor's: they go in Spanish and in English into the languages it has. Each
// game's are in templates/. Not in Valkyrie.
import { Game, LocalizationRead, MonsterData, QuestData, QuestEditorMedia, QuestEditorTexts } from '@universalis/engine';
import { putMedia } from './addMedia.ts';
import { redrawOnBoard } from './EditorMap.tsx';
import { change } from './session.ts';
import * as descent from './templates/descent.ts';
import * as doom from './templates/doom.ts';
import * as mansions from './templates/mansions.ts';
import { templateGame, type Placeholder, type Template } from './templates/parts.ts';
import * as screens from './templates/screens.ts';
import { edi } from './text.ts';

/** A picture to be going on with: a colour, with its size written so that the author's own is made to fit. */
function draw({ width, height, colour, says }: Placeholder): Uint8Array {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.fillStyle = colour;
  context.fillRect(0, 0, width, height);
  if (says) {
    context.strokeStyle = context.fillStyle = 'rgba(127, 127, 127, 0.9)';
    context.lineWidth = 6;
    context.strokeRect(12, 12, width - 24, height - 24);
    context.font = `${Math.round(width / 14)}px sans-serif`;
    context.textAlign = 'center';
    // At the top, clear of a text drawn over it
    context.fillText(`${width} × ${height}`, width / 2, height * 0.12);
  }
  return Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]!), (c) => c.charCodeAt(0));
}

export const TEMPLATES: readonly Template[] = [
  mansions.START, mansions.EXPLORE, mansions.SEARCH, mansions.PERSON, mansions.PUZZLE, mansions.MYTHOS, mansions.LAST_BOSS, mansions.ENDINGS,
  descent.START, doom.START, descent.DOOR, descent.LOCKED_DOOR, doom.CARD_DOOR, descent.LOOT, descent.VILLAGER, descent.GROUP,
  doom.PORTAL, doom.CONSOLE, doom.TELEPORTER, doom.WEAPON, doom.MEDKIT, descent.BOSS, descent.SHOP, descent.ENDINGS,
  screens.COVER, screens.PROLOGUE, screens.CUTSCENE, screens.LETTER, screens.EXAMINE, screens.DIARY,
];

/** The name as every name of a component goes, without spaces or accents: Cripta vieja, CriptaVieja. */
export function stemOf(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9_]+(.)?/g, (_, next: string | undefined) => (next ?? '').toUpperCase())
    .replace(/^[a-z]/, (c) => c.toUpperCase());
}

/** The name, or with a number after it when the scenario has something of that name. */
function freeStem(stem: string): string {
  const quest = Game.get().currentQuest!;
  const qst = LocalizationRead.selectDictionary('qst')!;
  const taken = (s: string) => {
    const one = new RegExp(`^(Tile|Door|Token|UI|Spawn|QItem|Event|MPlace|Puzzle|CustomMonster)${s}(_|$)`, 'i');
    return [...quest.qd.components.keys()].some((name) => one.test(name)) || ['Event', 'Token', 'Door', 'UI', 'Spawn'].some((type) => qst.hasKeyWithPrefix(type + s + '.') || qst.hasKeyWithPrefix(type + s + '_'));
  };
  let free = stem;
  for (let i = 2; taken(free); i++) free = stem + i;
  return free;
}

/** Makes a template, as one change that Undo takes back whole. Returns how many components it made. */
export function makeTemplate(template: Template, name: string, opt: Record<string, string>, reveals: string[], at: { x: number; y: number }): number {
  const game = Game.get();
  const quest = game.currentQuest!;
  const spanish = game.currentLang === 'Spanish';
  const n = (es: string, en: string) => (spanish ? es : en);
  const stem = freeStem(stemOf(name) || n(...template.stem));
  const made = template.make({ stem, said: name.trim() || n(...template.stem), at, opt, reveals, n });
  // The languages the scenario has, of the two there are; and always the one written in
  const languages = new Set<string>(
    QuestEditorTexts.languages(LocalizationRead.selectDictionary('qst')!.allEntries(), quest.qd.quest.defaultLanguage).filter((l) => l === 'Spanish' || l === 'English'),
  );
  languages.add(game.currentLang);
  change(edi('EDITOR_TEMPLATE_STEP', edi('EDITOR_TEMPLATE_' + template.id)), () => {
    for (const picture of made.pictures ?? []) {
      const folder = quest.qd.quest.path;
      if (!QuestEditorMedia.files(folder).some((f) => f.name === picture.file)) putMedia(picture.file, draw(picture));
    }
    for (const [key, [es, en]] of Object.entries(made.texts)) for (const language of languages) QuestEditorTexts.setText(key, language, language === 'Spanish' ? es : en);
    game.qed!.addSections(made.sections, made.select);
    made.after?.();
    const showing = quest.qd.components.get(opt['appears'] ?? '');
    if (made.pieces !== undefined && showing instanceof QuestData.Event) showing.addComponents = [...showing.addComponents, ...made.pieces];
    const before = quest.qd.components.get(opt['follows'] ?? '');
    if (made.entry !== undefined && before instanceof QuestData.Event) before.buttons.find((b) => b.eventNames.length === 0)?.eventNames.push(made.entry);
    for (const [name] of made.sections) if (quest.boardItems.has(name)) redrawOnBoard(name);
  });
  return made.sections.length;
}

/** The monsters to choose from: DooM's demons in its missions, and first those every player of the scenario has; `used`, by a group of it, which another of its kind would join in Descent. */
export function monsterTypes(): { id: string; name: string; used: boolean }[] {
  const game = Game.get();
  const cd = game.cd;
  const packs = new Set([game.gameType.baseContentPackId(), '', ...game.currentQuest!.qd.quest.packs]);
  const taken = new Set([...game.currentQuest!.qd.components.values()].flatMap((c) => (c instanceof QuestData.Spawn ? c.mTypes : [])));
  const doom = templateGame() === 'DooM';
  return cd
    .keys(MonsterData)
    .filter((id) => !doom || cd.get(MonsterData, id).sets.includes('DooM'))
    .map((id) => ({ id, name: cd.get(MonsterData, id).name.translate(), used: taken.has(id), asked: cd.get(MonsterData, id).sets.some((s) => packs.has(s)) }))
    .sort((a, b) => Number(b.asked) - Number(a.asked) || a.name.localeCompare(b.name));
}
