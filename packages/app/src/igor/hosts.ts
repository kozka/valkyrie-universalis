// Who talks at the bottom right of a game's main menu: Igor for Mansions and, since January 2027, Gorm Medio Barril, a
// dwarf with a mug, for Descent. Both share the window (Igor.tsx) and the way of choosing (recommend.ts); here is what
// differs. A line of Gorm's may begin with the picture it goes with ("laugh|…"); Igor's picture goes with the moment of
// the conversation. Not in Valkyrie.
import { Game, ValkyrieConstants } from '@universalis/engine';
import asleepUrl from '../assets/gorm/gorm-asleep.webp';
import barrelUrl from '../assets/gorm/gorm-barrel.webp';
import gormButtonUrl from '../assets/gorm/gorm-button.webp';
import drinkUrl from '../assets/gorm/gorm-drink.webp';
import emptyUrl from '../assets/gorm/gorm-empty.webp';
import laughUrl from '../assets/gorm/gorm-laugh.webp';
import mapUrl from '../assets/gorm/gorm-map.webp';
import statueUrl from '../assets/gorm/gorm-statue.webp';
import gormSternUrl from '../assets/gorm/gorm-stern.webp';
import toastUrl from '../assets/gorm/gorm-toast.webp';
import whisperUrl from '../assets/gorm/gorm-whisper.webp';
import butlerUrl from '../assets/igor/igor-butler.webp';
import buttonUrl from '../assets/igor/igor-button.webp';
import grinUrl from '../assets/igor/igor-grin.webp';
import smileUrl from '../assets/igor/igor-smile.webp';
import sternUrl from '../assets/igor/igor-stern.webp';
import { gormLines } from './gorm/lines.ts';
import gormNews from './gorm/news.json';
import { igorLines, type IgorLines } from './lines.ts';
import igorNews from './news.json';
import { GORM_RULES, IGOR_RULES, type Rules } from './recommend.ts';

export interface NewsItem {
  id: string;
  scenario?: string;
  from: string;
  until: string;
  text: Record<string, string>;
}

/** The moments of the conversation that have a picture of their own. */
export type Moment = 'greet' | 'news' | 'ask' | 'results' | 'bye';

export interface Host {
  id: 'igor' | 'gorm';
  name: string;
  /** The app's text of his button. */
  open: string;
  button: string;
  faces: Record<string, string>;
  moments: Record<Moment, string>;
  lines: (lang: string) => IgorLines;
  news: NewsItem[];
  /** Where config.ini keeps the news already seen. */
  seenKey: string;
  rules: Rules;
  /** The game's own box, which everyone has. */
  basePack: string;
  /** His lines come one after another, each with its picture; he dozes off, and his mug can be pressed. */
  lively: boolean;
}

const IGOR: Host = {
  id: 'igor',
  name: 'Igor',
  open: 'IGOR_OPEN',
  button: buttonUrl,
  faces: { grin: grinUrl, stern: sternUrl, smile: smileUrl, butler: butlerUrl },
  moments: { greet: 'grin', news: 'butler', ask: 'stern', results: 'smile', bye: 'grin' },
  lines: igorLines,
  news: igorNews.news as NewsItem[],
  seenKey: 'igorSeen',
  rules: IGOR_RULES,
  basePack: 'MoMBase',
  lively: false,
};

const GORM: Host = {
  id: 'gorm',
  name: 'Gorm',
  open: 'GORM_OPEN',
  button: gormButtonUrl,
  faces: {
    barrel: barrelUrl,
    stern: gormSternUrl,
    laugh: laughUrl,
    toast: toastUrl,
    drink: drinkUrl,
    whisper: whisperUrl,
    asleep: asleepUrl,
    empty: emptyUrl,
    map: mapUrl,
    statue: statueUrl,
  },
  moments: { greet: 'barrel', news: 'whisper', ask: 'stern', results: 'laugh', bye: 'toast' },
  lines: gormLines,
  news: gormNews.news as NewsItem[],
  seenKey: 'gormSeen',
  rules: GORM_RULES,
  basePack: 'D2EBase',
  lively: true,
};

/** Who attends the game being played. */
export function hostOfGame(): Host {
  return Game.get().gameType.typeName() === ValkyrieConstants.typeDescent ? GORM : IGOR;
}
