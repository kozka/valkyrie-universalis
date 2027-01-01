// Not in Valkyrie: what the collection's (i) tells of an expansion (PackInfo.tsx).

/** A kind of component a box brings, in the order the window lists them. */
export type PartKind =
  | 'investigators'
  | 'heroFigures'
  | 'monsters'
  | 'monsterFigures'
  | 'monsterGroups'
  | 'lieutenantFigures'
  | 'investigatorFigures'
  | 'tiles'
  | 'secretRoomTiles'
  | 'dice'
  | 'heroSheets'
  | 'investigatorCards'
  | 'monsterTokens'
  | 'classCards'
  | 'shopCards'
  | 'relicCards'
  | 'commonItems'
  | 'uniqueItems'
  | 'spells'
  | 'elixirs'
  | 'agendas'
  | 'conditionCards'
  | 'damageCards'
  | 'horrorCards'
  | 'overlordCards'
  | 'monsterCards'
  | 'lieutenantCards'
  | 'servantCards'
  | 'plotCards'
  | 'agentCards'
  | 'travelCards'
  | 'cityCards'
  | 'searchCards'
  | 'secretRoomCards'
  | 'rumorCards'
  | 'questCards'
  | 'allyCards'
  | 'taintedCards'
  | 'citizenCards'
  | 'referenceCards'
  | 'personTokens'
  | 'clueTokens'
  | 'keyTokens'
  | 'improvementTokens'
  | 'restraintTokens'
  | 'riftTokens'
  | 'overgrowthTokens'
  | 'fireTokens'
  | 'wallTokens'
  | 'threatTokens'
  | 'tokens'
  | 'booklets'
  // What Valkyrie's data of a pack holds, for the packs without a box list
  | 'tileSides'
  | 'dataItems'
  | 'dataTokens';

/** What is known of an official product, the same in every language. */
export interface PackFacts {
  /** The publisher's reference, such as DJ03. */
  code?: string;
  /** The year it came out in English. */
  year?: number;
  parts?: Partial<Record<PartKind, number>>;
  /** Its rulebooks on the publisher's own site, by the key of their name in the app's texts. */
  rules?: [label: 'PACK_RULES' | 'PACK_LEARN' | 'PACK_REFERENCE' | 'PACK_FAQ' | 'PACK_RULES_FIRST' | 'PACK_KIT', url: string][];
}

export interface PackText {
  /** Its name, for when the player's import, which brings the official one, is not here. */
  title: string;
  /** What it is about, in one line. */
  hook: string;
  story: string;
  /** What it adds to the rules. */
  news?: string[];
  /** The stories it brings: their name and what they are about. */
  tales?: [name: string, about: string][];
}

export interface PackTexts {
  /** What each kind is called, or for one and for several where a box brings a single one. */
  parts: Record<PartKind, string | [one: string, several: string]>;
  packs: Record<string, PackText>;
}
