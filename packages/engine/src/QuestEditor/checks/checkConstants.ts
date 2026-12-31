// Split from QuestChecks.ts (Apache-2.0)

export const LANGUAGES = ['English', 'Spanish', 'German', 'French', 'Italian', 'Polish', 'Portuguese', 'Russian', 'Chinese', 'Czech', 'Japanese', 'Korean', 'Ukrainian'];

// The keys each type reads (QuestData.cs); any other is ignored by Valkyrie and dropped by its editor on save
export const QC_KEYS = ['xposition', 'yposition', 'comment', 'operations', 'vartests', 'conditions'];
export const EVENT_KEYS = [...QC_KEYS, 'display', 'highlight', 'buttons', 'hero', 'quota', 'minhero', 'maxhero', 'add', 'remove', 'trigger', 'randomevents', 'mincam', 'maxcam', 'audio', 'music'];
export const TYPE_KEYS: Record<string, readonly string[]> = {
  Event: EVENT_KEYS,
  Tile: [...QC_KEYS, 'side', 'rotation', 'customImage', 'top', 'left'],
  Door: [...EVENT_KEYS, 'rotation', 'color'],
  Token: [...EVENT_KEYS, 'type', 'rotation', 'tokensize', 'clickeffect', 'customImage'],
  UI: [...EVENT_KEYS, 'image', 'fadespeed', 'vunits', 'size', 'textsize', 'textaspect', 'textcolor', 'textbackgroundcolor', 'halign', 'valign', 'textAlignment', 'richText', 'border', 'clickeffect'],
  Spawn: [...EVENT_KEYS, 'monster', 'traits', 'traitpool', 'unique', 'activated', 'uniquehealth', 'uniquehealthhero'],
  MPlace: [...QC_KEYS, 'master', 'rotate', 'tokensize'],
  Puzzle: [...EVENT_KEYS, 'class', 'image', 'fadespeed', 'skill', 'puzzlelevel', 'puzzlealtlevel', 'puzzlesolution'],
  CustomMonster: [...QC_KEYS, 'base', 'traits', 'image', 'imageplace', 'activation', 'health', 'healthperhero', 'evadeevent', 'horrorevent', 'horror', 'awareness', 'attacks'],
  Activation: [...QC_KEYS, 'minionfirst', 'masterfirst'],
  QItem: [...QC_KEYS, 'itemname', 'starting', 'traits', 'traitpool', 'inspect'],
};
export const EVENT_PATTERNS = [/^event\d+$/, /^event\d+Condition$/, /^event\d+ConditionAction$/, /^buttoncolor\d+$/, /^button\d+$/];
export const KEY_FIXES: Record<string, string> = {
  tokenSize: 'tokensize',
  TokenSize: 'tokensize',
  customimage: 'customImage',
  CustomImage: 'customImage',
  textalignment: 'textAlignment',
  richtext: 'richText',
  RichText: 'richText',
  clickEffect: 'clickeffect',
  fadeSpeed: 'fadespeed',
  puzzleLevel: 'puzzlelevel',
  puzzleAltLevel: 'puzzlealtlevel',
  varTests: 'vartests',
  Operations: 'operations',
  Trigger: 'trigger',
  Display: 'display',
  Buttons: 'buttons',
  imagePlace: 'imageplace',
  evadeEvent: 'evadeevent',
  horrorEvent: 'horrorevent',
  healthPerHero: 'healthperhero',
  uniqueHealth: 'uniquehealth',
  uniqueHealthHero: 'uniquehealthhero',
  randomEvents: 'randomevents',
  minHero: 'minhero',
  maxHero: 'maxhero',
  xPosition: 'xposition',
  yPosition: 'yposition',
  Rotation: 'rotation',
  Type: 'type',
  Color: 'color',
  colour: 'color',
  Master: 'master',
  Rotate: 'rotate',
  minionFirst: 'minionfirst',
  masterFirst: 'masterfirst',
  Placement2: 'placement2',
};
export const SPECIAL_REMOVE = new Set(['#monsters', '#boardcomponents', '#shop', '#uicomponents', '#doors', '#tiles', '#tokens', '#qitems']);
export const MOM_TRIGGERS = new Set(['EventStart', 'StartRound', 'EndRound', 'EndInvestigatorTurn', 'Mythos', 'BeforeMonsterActivation', 'StartFinalRound', 'Eliminated', 'NoMorale']);
export const D2E_TRIGGERS = new Set(['EventStart', 'StartRound', 'EndRound', 'NoMorale']);
export const COLOR_NAMES = new Set([
  'black',
  'white',
  'red',
  'lime',
  'blue',
  'yellow',
  'aqua',
  'cyan',
  'magenta',
  'fuchsia',
  'silver',
  'gray',
  'grey',
  'maroon',
  'olive',
  'green',
  'purple',
  'teal',
  'navy',
  'transparent',
]);
export const TOKEN_SIZES = new Set(['small', 'medium', 'huge', 'massive', 'Original']);
export const ATTACK_TYPES = new Set(['heavy', 'bladed', 'firearm', 'spell', 'unarmed']);
export const MONSTER_CATEGORIES = new Set(['humanoid', 'beast', 'spirit', 'fleshless', 'snakeperson', 'horror']);
export const MOM_SYMBOLS = new Set(['will', 'strength', 'agility', 'lore', 'influence', 'observation', 'success', 'clue', 'action']);
export const MOM_PACK_SYMBOLS = new Set(['MAD01', 'MAD06', 'MAD09', 'MAD20', 'MAD21', 'MAD22', 'MAD23', 'MAD25', 'MAD26', 'MAD27', 'MAD28']);
export const D2E_WRITTEN = new Set([
  '$end',
  '$restock',
  '$perilMinor',
  '$perilMajor',
  '$perilDeadly',
  '$%morale',
  '$%xp',
  '$%gold',
  '$%sellratio',
  '$%fame',
  '$%famenoteworthy',
  '$%fameimpressive',
  '$%famecelebrated',
  '$%fameheroic',
  '$%famelegendary',
  '$@travelevent',
]);
export const D2E_READ = new Set(['#round', '#heroes', '#monsters']);
export const NUMBER = /^-?\d+(\.\d+)?$/;
/** Monsters of each kind in their box (the skill's expansiones.md §14): more spawns than figures need care. */
export const FIGURES: Record<string, number> = {
  MonsterCultist: 6,
  MonsterDeepOne: 4,
  MonsterDeepOneHybrid: 4,
  MonsterGhost: 2,
  MonsterHuntingHorror: 2,
  MonsterRiot: 2,
  MonsterStarSpawn: 2,
  MonsterChildOfDagon: 1,
  MonsterPriestOfDagon: 1,
  MonsterZombie: 4,
  MonsterCthonian: 2,
  MonsterHoundOfTindalos: 2,
  MonsterManiac: 2,
  MonsterMiGo: 2,
  MonsterShoggoth: 2,
  MonsterWitch: 2,
  MonsterCultLeader: 2,
  MonsterByakhee: 2,
  MonsterCrawlingOne: 2,
  MonsterChildOfTheGoat: 2,
  MonsterDarkDruid: 2,
  MonsterDarkYoung: 1,
  MonsterGoatSpawn: 2,
  MonsterNightgaunt: 2,
  MonsterDunwichHorror: 1,
  MonsterWizard: 1,
  MonsterThrall: 4,
  MonsterSkeleton: 2,
  MonsterHiredGun: 2,
  MonsterLloigor: 1,
  MonsterStarVampire: 2,
  MonsterWraith: 2,
  MonsterWarlock: 2,
  MonsterDimensionalShambler: 2,
  MonsterHuntingDeepOne: 2,
  MonsterFormlessSpawn: 1,
  MonsterFeatheredSerpent: 2,
  MonsterTempleGuardian: 2,
  MonsterSerpentPerson: 3,
  MonsterAncientBasilisk: 1,
};

export function isColor(value: string): boolean {
  const v = value.trim().replace(/^"+|"+$/g, '');
  return COLOR_NAMES.has(v.toLowerCase()) || /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(v);
}

export const isTrue = (value: string | undefined) => (value ?? '').trim().toLowerCase() === 'true';
export const words = (value: string | undefined) => (value ?? '').split(' ').filter((w) => w !== '');

/**
 * The lookups of a text as LocalizationRead.DictLookup finds them: "{dict:" for any dictionary loaded, then on to the
 * bracket that closes it. The key is all of it, or what comes before the first ':' outside brackets when it holds
 * brackets (DictQuery). A key of null is a lookup that is never closed, where DictLookup reads past the end and throws.
 */
