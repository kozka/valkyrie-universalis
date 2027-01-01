// Not in Valkyrie: what a pack of the collection holds, read from its own files whether the player has it or not
// (Valkyrie loads only the chosen packs): who comes in it, with their pictures, and how much of the rest. The pictures
// are the player's own import's or the pack's; the texts of a community pack come from its own dictionary.
import { ContentPack, DictionaryI18n, Game, GenericData, IniRead, Path, StringKey, ValkyrieDebug } from '@universalis/engine';
import { nameOf } from '../ui/text.ts';

/** Someone or something in a pack, drawn as a portrait. */
export interface Portrait {
  key: string;
  name: string;
  image: string;
}

export interface PackContents {
  /** Its name, where the pack's own texts give it. */
  title: string | null;
  heroes: Portrait[];
  monsters: Portrait[];
  lieutenants: Portrait[];
  classes: string[];
  tileSides: number;
  items: number;
  tokens: number;
  /** The pack's own description, or '' when it only repeats its name. */
  description: string;
}

/** A pack's texts by dictionary, as ContentLoader.loadContentPack reads them, without touching the game's. */
function dictionaries(packs: ContentPack[]): Map<string, DictionaryI18n> {
  const found = new Map<string, DictionaryI18n>();
  for (const pack of packs)
    for (const [name, files] of pack.localizationFiles ?? []) {
      const dictionary = found.get(name) ?? new DictionaryI18n();
      found.set(name, dictionary);
      for (const file of files) {
        try {
          dictionary.addDataFromFile(file);
        } catch (e) {
          ValkyrieDebug.log(`Warning: Skipping localization file of pack ${pack.id}: ${file}\nException: ${String(e)}`);
        }
      }
    }
  return found;
}

/** The pack and the ones it turns on with it (Recurring Nightmares' are the first edition's). */
function withClones(pack: ContentPack): ContentPack[] {
  const ids = new Set(pack.clone ?? []);
  return [pack, ...Game.get().cd.allPacks.filter((p) => ids.has(p.id ?? ''))];
}

export function packContents(pack: ContentPack): PackContents {
  const packs = withClones(pack);
  const own = dictionaries(packs);
  /** A {pck:KEY} in the pack's own texts: the game does not know the dictionary until the pack is loaded. */
  const ownText = (raw: string): string | null => {
    const match = /^\{(\w+):([^:}]+)\}$/.exec(raw);
    const dictionary = match === null ? undefined : own.get(match[1]!);
    return dictionary?.keyExists(match![2]!) ? dictionary.getValue(match![2]!) : null;
  };
  const contents: PackContents = { title: ownText(pack.name ?? ''), heroes: [], monsters: [], lieutenants: [], classes: [], tileSides: 0, items: 0, tokens: 0, description: '' };
  const seen = new Set<string>();
  for (const { id, iniFiles } of packs)
    for (const file of iniFiles ?? []) {
      const folder = Path.getDirectoryName(file) ?? '';
      for (const [section, values] of IniRead.readFromIni(file)?.data ?? []) {
        if (seen.has(section)) continue;
        seen.add(section);
        const portrait = (type: string): Portrait => {
          const data = new GenericData(section, values, folder, type, [id ?? '']);
          return { key: section, name: ownText(values.get('name') ?? '') ?? nameOf(data.name), image: data.image };
        };
        if (section.startsWith('Hero')) contents.heroes.push(portrait('Hero'));
        else if (section.startsWith('MonsterActivation')) continue;
        else if (section.startsWith('Monster')) {
          const traits = (values.get('traits') ?? '').split(' ');
          (traits.includes('lieutenant') || traits.includes('agent') ? contents.lieutenants : contents.monsters).push(portrait('Monster'));
        } else if (section.startsWith('Class')) {
          // Without the import, the key reads CLASS_HEXER_NAME: the section says it better
          const { name } = portrait('Class');
          contents.classes.push(/^Class .+ Name$/.test(name) ? section.substring(5).replace(/(?<=[a-z])(?=[A-Z])/g, ' ') : name);
        }
        else if (section.startsWith('TileSide')) contents.tileSides++;
        else if (section.startsWith('Item')) contents.items++;
        else if (section.startsWith('Token')) contents.tokens++;
      }
    }
  const description = (pack.description ?? '').trim();
  if (description !== '' && description !== pack.name) {
    const key = new StringKey(description);
    // A key with no text says nothing
    contents.description = ownText(description) ?? (/^\{\w+:/.test(description) && !key.keyExists() ? '' : key.translate());
  }
  return contents;
}
