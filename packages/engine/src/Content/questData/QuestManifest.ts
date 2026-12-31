// Split from QuestData.ts (Apache-2.0)
import { Game } from '../../Game.ts';
import { Application } from '../../platform/Application.ts';
import { NewLine, boolToString, boolTryParse, dictAdd, floatToString, floatTryParse, intTryParse, isNullOrEmpty, split } from '../../platform/CSharp.ts';
import { Path } from '../../platform/SystemIO.ts';
import { ValkyrieConstants } from '../../ValkyrieConstants.ts';
import { IniRead, type IniData } from '../../ValkyrieTools/IniRead.ts';
import { ValkyrieDebug } from '../../ValkyrieTools/ValkyrieDebug.ts';
import { DictionaryI18n } from '../DictionaryI18n.ts';
import { QuestFormat } from '../FormatVersions.ts';
import { LocalizationRead } from '../LocalizationRead.ts';
import { QuestListMode } from '../QuestsManager.ts';
import { StringKey } from '../StringKey.ts';
import { DOT } from './QuestComponent.ts';

// Valkyrie: QuestData.cs QuestData.QuestLoaderContext
export class QuestLoaderContext {
  gameType = '';
  maxHeroes = 0;
  defaultHeroes = 0;
  currentLang = '';
  isMoM = false;
  questListMode: QuestListMode = QuestListMode.ONLINE;
}

/** DateTime.MinValue, what `new DateTime(0)` gives and a failed DateTime.TryParse leaves. */
const DATETIME_MIN = new Date(-62135596800000);

/** SortedSet<string> order: the invariant culture, where letter case only breaks ties (a < B < b). */
const invariantCollator = new Intl.Collator('en-US', { usage: 'sort', sensitivity: 'variant', caseFirst: 'lower' });

// Quest ini component has special data
// Valkyrie: QuestData.cs QuestData.Quest
export class QuestData_Quest {
  static minumumFormat = 4;
  // Increment during changes, and again at release
  static currentFormat: number = QuestFormat.CURRENT_VERSION;
  format = 0;
  hidden = false;
  valid = false;
  path = '';
  identifier = '';
  // quest type (MoM, D2E)
  type = '';
  // Content packs required for quest
  packs: string[] = [];
  // Default language for the text
  defaultLanguage: string = ValkyrieConstants.DefaultLanguage;
  //Default music will be played when starting the quest
  defaultMusicOn = false;
  // raw localization dictionary
  localizationDict: DictionaryI18n | null = null;

  image = '';

  minHero = 2;
  maxHero = 5;
  difficulty = 0;
  lengthMin = 0;
  lengthMax = 0;

  // -- data for initial scenario listing
  // CRC32 of valkyrie package
  version = '';
  // languages availables with scenario name <"English", "The Fall of House Lynch">
  languages_name: Map<string, string> | null = null;
  // languages availables with synopsys name <"English", "This is the synopsys">
  languages_synopsys: Map<string, string> | null = null;
  // languages availables with synopsys name <"English", "Authors in one line">
  languages_authors_short: Map<string, string> | null = null;
  // URL of the package
  package_url = '';
  // latest_update date if file is stored on Github
  latest_update: Date = DATETIME_MIN;
  // is package available locally
  downloaded = false;
  update_available = false;

  // -- data inside translation file (for unzipped quest)
  get name_key(): string {
    return 'quest.name';
  }
  get description_key(): string {
    return 'quest.description';
  }
  get synopsys_key(): string {
    return 'quest.synopsys';
  }
  get authors_key(): string {
    return 'quest.authors';
  }
  get authors_short_key(): string {
    return 'quest.authors_short';
  }

  get name(): StringKey {
    return new StringKey('qst', this.name_key);
  }
  get description(): StringKey {
    return new StringKey('qst', this.description_key);
  }
  get synopsys(): StringKey {
    return new StringKey('qst', this.synopsys_key);
  }
  get authors(): StringKey {
    return new StringKey('qst', this.authors_key);
  }
  get authors_short(): StringKey {
    return new StringKey('qst', this.authors_short_key);
  }

  // Context for async loading
  private context: QuestLoaderContext | null = null;

  /**
   * Quest(pathIn) and Quest(pathIn, ctx) load a quest folder; Quest(identifier, iniData) builds it from ini data.
   */
  // Valkyrie: QuestData.cs Quest.Quest
  constructor(pathOrIdentifier: string, ctxOrIniData?: QuestLoaderContext | Map<string, string>) {
    if (ctxOrIniData instanceof Map) {
      this.createDefaultContext();
      this.identifier = pathOrIdentifier.toLowerCase();
      const qst = LocalizationRead.dicts.get('qst');
      if (LocalizationRead.dicts.has('qst')) {
        this.localizationDict = qst ?? null;
      } else {
        this.localizationDict = new DictionaryI18n(['.,' + this.context!.currentLang], this.defaultLanguage);
      }
      this.valid = this.populate(ctxOrIniData);
      return;
    }
    if (ctxOrIniData === undefined) {
      // Default context from Game.Get() for main thread usage
      this.createDefaultContext();
    } else {
      this.context = ctxOrIniData;
    }
    this.load(pathOrIdentifier);
  }

  // Valkyrie: QuestData.cs Quest.CreateDefaultContext
  private createDefaultContext(): void {
    if (Game.game === null) return; // Should not happen in main thread usage
    this.context = new QuestLoaderContext();
    this.context.gameType = Game.get().gameType.typeName();
    this.context.maxHeroes = Game.get().gameType.maxHeroes();
    this.context.defaultHeroes = Game.get().gameType.defaultHeroes();
    this.context.currentLang = Game.get().currentLang;
    // Valkyrie: Game.Get().gameType is MoMGameType
    this.context.isMoM = Game.get().gameType.typeName() === ValkyrieConstants.typeMom;
    this.context.questListMode = Game.get().questsList.quest_list_mode;
  }

  // Valkyrie: QuestData.cs Quest.Load
  private load(pathIn: string): void {
    this.path = pathIn;
    if (this.path.endsWith('\\') || this.path.endsWith('/')) {
      this.path = this.path.substring(0, this.path.length - 1);
    }

    this.identifier = Path.getFileNameWithoutExtension(this.path).toLowerCase();

    const iniData = IniRead.readFromIniSection(this.path + Path.DirectorySeparatorChar + 'quest.ini', 'Quest');
    if (iniData === null) {
      ValkyrieDebug.log('Could not load the quest.ini file in ' + this.path + Path.DirectorySeparatorChar + 'quest.ini');
      this.valid = false;
      return;
    }

    // do not parse the content of a quest from another game type
    if (iniData.has('type') && iniData.get('type') !== this.context!.gameType) {
      ValkyrieDebug.log(
        'Quest ' + this.identifier + ' is not compatible with the current game type: ' + this.context!.gameType + ', it is for ' + iniData.get('type'),
      );
      this.valid = false;
      return;
    }

    //Read the localization data
    const localizationData = IniRead.readFromIniSection(this.path + Path.DirectorySeparatorChar + 'quest.ini', 'QuestText')!;

    this.localizationDict = new DictionaryI18n(this.defaultLanguage);
    for (const file of localizationData.keys()) {
      this.localizationDict.addDataFromFile(this.path + '/' + file);
    }

    this.valid = this.populate(iniData);
  }

  /** Create from ini data; returns true if the quest is valid */
  // Valkyrie: QuestData.cs Quest.Populate
  populate(iniData: Map<string, string>): boolean {
    if (iniData.has('format')) {
      this.format = intTryParse(iniData.get('format')).value;
    }

    if (this.format > QuestData_Quest.currentFormat || this.format < QuestData_Quest.minumumFormat) {
      ValkyrieDebug.log(
        'Quest ' + this.identifier + ' has an unknown format: ' + this.format + ', expected between ' + QuestData_Quest.minumumFormat + ' and ' + QuestData_Quest.currentFormat,
      );
      return false;
    }

    this.type = '';
    if (iniData.has('type')) {
      this.type = iniData.get('type')!;
    }

    const requiredPacks = new Set<string>();
    if (
      this.context!.isMoM &&
      this.format < QuestFormat.Versions.SPLIT_BASE_MOM_AND_CONVERSION_KIT &&
      QuestFormat.SCENARIOS_THAT_REQUIRE_CONVERSION_KIT.has(this.identifier)
    ) {
      requiredPacks.add('MoM1CK');
    }
    if (iniData.has('packs')) {
      this.packs = split(iniData.get('packs')!, [' '], undefined, true);
      // Depreciated Format 5
      for (const s of this.packs) {
        if (s === 'MoM1E') {
          requiredPacks.add('MoM1ET');
          requiredPacks.add('MoM1EI');
          requiredPacks.add('MoM1EM');
        } else if (s === 'FA') {
          requiredPacks.add('FAT');
          requiredPacks.add('FAI');
          requiredPacks.add('FAM');
        } else if (s === 'CotW') {
          requiredPacks.add('CotWT');
          requiredPacks.add('CotWI');
          requiredPacks.add('CotWM');
        } else {
          requiredPacks.add(s);
        }
      }
    }

    this.packs = [...requiredPacks].sort(invariantCollator.compare);

    if (iniData.has('defaultlanguage')) {
      this.defaultLanguage = iniData.get('defaultlanguage')!;
      this.localizationDict!.defaultLanguage = this.defaultLanguage;
    }

    if (iniData.has('defaultmusicon')) {
      this.defaultMusicOn = boolTryParse(iniData.get('defaultmusicon')).value;
    } else {
      this.defaultMusicOn = true;
    }

    if (iniData.has('hidden')) {
      this.hidden = boolTryParse(iniData.get('hidden')).value;
    }

    if (iniData.has('minhero')) {
      this.minHero = intTryParse(iniData.get('minhero')).value;
    }
    if (this.minHero < 1) this.minHero = 1;

    this.maxHero = this.context!.defaultHeroes;
    if (iniData.has('maxhero')) {
      this.maxHero = intTryParse(iniData.get('maxhero')).value;
    }
    if (this.maxHero > this.context!.maxHeroes) {
      this.maxHero = this.context!.maxHeroes;
    }

    if (iniData.has('difficulty')) {
      // float.TryParse(string) uses the current culture (invariant in Valkyrie) and also allows thousands separators
      this.difficulty = floatTryParse(iniData.get('difficulty'), true).value;
    }

    if (iniData.has('lengthmin')) {
      this.lengthMin = intTryParse(iniData.get('lengthmin')).value;
    }
    if (iniData.has('lengthmax')) {
      this.lengthMax = intTryParse(iniData.get('lengthmax')).value;
    }

    if (iniData.has('image')) {
      const value = iniData.get('image');
      this.image = value !== undefined && value !== null ? value.replace(/\\/g, '/') : (value as unknown as string);
    }

    // parse data for scenario explorer
    this.version = '';
    if (iniData.has('version')) {
      this.version = iniData.get('version')!;
    }

    this.languages_name = new Map();
    if (iniData.has('name.' + this.defaultLanguage)) {
      for (const [key, value] of iniData) {
        if (key.includes('name.')) {
          dictAdd(this.languages_name, key.substring(5), value);
        }
      }
    }

    this.languages_synopsys = new Map();
    if (iniData.has('synopsys.' + this.defaultLanguage)) {
      for (const [key, value] of iniData) {
        if (key.includes('synopsys.')) {
          dictAdd(this.languages_synopsys, key.substring(9), value);
        }
      }
    }

    this.languages_authors_short = new Map();
    if (iniData.has('authors_short.' + this.defaultLanguage)) {
      for (const [key, value] of iniData) {
        if (key.includes('authors_short.')) {
          dictAdd(this.languages_authors_short, key.substring(14), value);
        }
      }
    }

    this.package_url = '';
    if (iniData.has('url')) {
      this.package_url = iniData.get('url')!;
    }

    this.latest_update = DATETIME_MIN;
    if (iniData.has('latest_update')) {
      const parsed = Date.parse(iniData.get('latest_update')!);
      this.latest_update = Number.isNaN(parsed) ? DATETIME_MIN : new Date(parsed);
    }

    return true;
  }

  // Save to string (editor)
  // Valkyrie: QuestData.cs Quest.ToString
  toString(): string {
    const nl = NewLine;
    let r = '[Quest]' + nl;
    r += 'format=' + QuestData_Quest.currentFormat + nl;
    r += 'hidden=' + boolToString(this.hidden) + nl;
    // This is mostly editor side, so Game.Get() is fine, or we use context if available
    const typeName = this.context !== null ? this.context.gameType : Game.get().gameType.typeName();
    r += 'type=' + typeName + nl;
    r += 'defaultlanguage=' + this.defaultLanguage + nl;
    r += 'defaultmusicon=' + boolToString(this.defaultMusicOn) + nl;
    if (this.packs.length > 0) {
      r += 'packs=' + this.packs.join(' ') + nl;
    }

    if (this.minHero !== 2) {
      r += 'minhero=' + this.minHero + nl;
    }
    const defaultHeroes = this.context !== null ? this.context.defaultHeroes : Game.get().gameType.defaultHeroes();
    if (this.maxHero !== defaultHeroes) {
      r += 'maxhero=' + this.maxHero + nl;
    }

    if (this.difficulty !== 0) {
      r += 'difficulty=' + floatToString(this.difficulty) + nl;
    }

    if (this.lengthMin !== 0) {
      r += 'lengthmin=' + this.lengthMin + nl;
    }
    if (this.lengthMax !== 0) {
      r += 'lengthmax=' + this.lengthMax + nl;
    }
    if (this.image.length > 0) {
      r += 'image=' + this.image + nl;
    }

    if (this.version !== '') {
      r += 'version=' + this.version + nl;
    }

    if (this.package_url !== '') {
      r += 'url=' + this.package_url + nl;
    }

    for (const [key, value] of this.languages_name!) {
      r += 'name.' + key + '=' + value + nl;
    }

    for (const [key, value] of this.languages_synopsys!) {
      r += 'synopsys.' + key + '=' + value + nl;
    }

    for (const [key, value] of this.languages_authors_short!) {
      r += 'authors_short.' + key + '=' + value + nl;
    }

    return r;
  }

  // Valkyrie: QuestData.cs Quest.GetMissingPacks
  getMissingPacks(selected: readonly string[]): string[] {
    const r: string[] = [];
    for (const s of this.packs) {
      if (!selected.includes(s)) {
        r.push(s);
      }
    }
    return r;
  }

  // Valkyrie: QuestData.cs Quest.GetShortAuthor
  getShortAuthor(): string {
    let authors_short_translation = '';

    const qlm = this.context !== null ? this.context.questListMode : Game.get().questsList.quest_list_mode;
    const clang = this.context !== null ? this.context.currentLang : Game.get().currentLang;

    // if languages_authors_short is available, we are online in scenarios explorer and don't have access to .txt files yet
    if (qlm === QuestListMode.ONLINE) {
      if (this.languages_authors_short!.size !== 0) {
        // Try to get current language
        const current = this.languages_authors_short!.get(clang);
        if (current !== undefined) {
          authors_short_translation = current;
        } else {
          // Try to get default language
          const fallback = this.languages_authors_short!.get(this.defaultLanguage);
          // if not translated, returns unknown
          authors_short_translation = fallback ?? new StringKey('val', 'AUTHORS_UNKNOWN').translate();
        }
      }
    } else {
      authors_short_translation = this.authors_short.translate(true);
    }

    if (authors_short_translation === '') {
      authors_short_translation = new StringKey('val', 'AUTHORS_UNKNOWN').translate();
    }

    if (authors_short_translation.length > 80) authors_short_translation = authors_short_translation.substring(0, 75) + '(...)';

    return authors_short_translation;
  }
}
