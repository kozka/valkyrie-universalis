// Split from QuestSelectionScreen.tsx (Apache-2.0)
import { Game, Path, StringKey } from '@universalis/engine';
import { guideOf, hasGuide } from '../../guide/guide.ts';
import { newScreens } from '../../themes/themes.ts';
import { MarkBadges } from '../../ui/MarkButtons.tsx';
import { Picture, RemotePicture } from '../../ui/Picture.tsx';
import { RichText, plainText } from '../../ui/RichText.tsx';
import { uni, val } from '../../ui/text.ts';
import { Difficulty } from '../Difficulty.tsx';
import { openQuestDetails } from '../QuestDetailsScreen.tsx';
import { LANGUAGE_CODES, online, type ListedQuest, type QuestAction } from './questSelectionModel.ts';

export function QuestCardWrap({ listed, highlighted = false, onSelect }: { listed: ListedQuest; highlighted?: boolean; onSelect: (key: string) => void }) {
  return <QuestCard listed={listed} highlighted={highlighted} onSelect={onSelect} />;
}

function Rating({ value }: { value: number }) {
  const lit = Math.max(0, Math.min(1, value));
  return (
    <span className="rating" role="img" aria-label={uni('RATING', (lit * 10).toFixed(1))}>
      <span className="marks">★★★★★</span>
      <span className="marks lit" style={{ width: `${lit * 100}%` }}>
        ★★★★★
      </span>
    </span>
  );
}

const ACTION_TEXT: Record<QuestAction, () => string> = {
  'no-entry': () => val('MISSING_EXPANSIONS').replace(/:$/, ''),
  play: () => uni('PLAY_SCENARIO'),
  update: () => val('UPDATE'),
  download: () => val('DOWNLOAD'),
};

export function QuestCard({ listed, highlighted = false, onSelect }: { listed: ListedQuest; highlighted?: boolean; onSelect: (key: string) => void }) {
  const game = Game.get();
  const { key, quest, synopsys, packs, languages, stats, action } = listed;
  const heroes = game.gameType.heroesName().translate();
  // QuestRenderName and QuestRenderShortDescription
  // Not in Valkyrie: cut without the rich text tags, so that none is left half-written
  const plainName = plainText(listed.name);
  const plainSynopsys = plainText(synopsys);
  const name = plainName.length >= 70 ? plainName.substring(0, 65) + '(...)' : listed.name;
  const shortSynopsys = plainSynopsys.length >= 105 ? plainSynopsys.substring(0, 100) + '(...)' : synopsys;
  // QuestRenderImage: offline the picture in the quest folder, online the cover in its repository
  const cover =
    quest.image.length === 0 ? null : online() ? (
      <RemotePicture url={quest.package_url + quest.image} name={plainName} decorative />
    ) : (
      <Picture file={Path.combine(quest.path, quest.image)} name={plainName} decorative />
    );
  // Not in Valkyrie (17 October 2026): Universalis' list for Mansions shows the cover again behind the card, faded
  // Not in Valkyrie: Universalis' list (Mansions, Descent and DooM) shows the cover again behind the card (themes/universalis/scenarios.css)
  const backdrop = newScreens() && cover !== null;
  return (
    // QuestRenderActionButton: a quest whose expansions are missing cannot be chosen
    <button
      type="button"
      className={`quest card action-${action}`}
      disabled={action === 'no-entry'}
      data-key={key}
      data-highlight={highlighted ? '' : undefined}
      onClick={() => void onSelect(key)}
    >
      <span className="photo">{cover ?? <Picture file="" name={plainName} decorative />}</span>
      <span className="quest-text">
        <span className="quest-head">
          <span className="quest-name">
            <RichText text={name} />
          </span>
          <MarkBadges identifier={quest.identifier} />
          {/* Not in Valkyrie: the scenario guide says it is for adults (guide/guide.ts) */}
          {guideOf(quest.identifier)?.tags.has('adult') && (
            <span className="adult-badge" role="img" aria-label={uni('ADULT_CONTENT')} title={uni('ADULT_CONTENT')}>
              +18
            </span>
          )}
          {languages.length > 0 && (
            <span className="quest-languages" role="img" aria-label={uni('LANGUAGES', languages.join(', '))}>
              {languages.map((lang) => (
                <span key={lang} className="quest-language" title={lang}>
                  {LANGUAGE_CODES[lang] ?? lang.substring(0, 2).toUpperCase()}
                </span>
              ))}
            </span>
          )}
        </span>
        {shortSynopsys !== '' && (
          <span className="synopsys">
            <RichText text={shortSynopsys} />
          </span>
        )}
        <span className="facts">
          <span className="fact" data-fact="heroes">
            <span className="fact-value">{`${quest.minHero}–${quest.maxHero}`}</span> <span className="fact-label">{heroes}</span>
          </span>
          {quest.lengthMax !== 0 && (
            <span className="fact" data-fact="duration">
              <span className="fact-label">{val('DURATION').replace(/:$/, '')}</span> <span className="fact-value">{`${quest.lengthMin}–${quest.lengthMax}`}</span>
            </span>
          )}
          {quest.difficulty !== 0 && (
            <span className="fact" data-fact="difficulty">
              <span className="fact-label">{val('DIFFICULTY').replace(/:$/, '')}</span> <Difficulty value={quest.difficulty} />
            </span>
          )}
          {packs.length > 0 && (
            <span className="fact" data-fact="packs">
              <span className="fact-label">{val('REQUIRED_EXPANSIONS').replace(/:$/, '')}</span>{' '}
              {packs.map((p) => (
                <span key={p.id} className={p.missing ? 'pack missing' : 'pack'}>
                  {game.cd.getContentAcronym(p.id).trim() || p.id}
                </span>
              ))}
            </span>
          )}
        </span>
        {stats !== null && (
          <span className="facts stats">
            <span className="fact" data-fact="average-duration">
              {stats.avgDuration > 0 ? val('STATS_AVERAGE_DURATION', stats.avgDuration) : val('STATS_NO_AVERAGE_DURATION')}
            </span>
            <span className="fact" data-fact="win-ratio">
              {stats.winRatio >= 0 ? val('STATS_AVERAGE_WIN_RATIO', stats.winRatio) : val('STATS_NO_AVERAGE_WIN_RATIO')}
            </span>
            <span className="fact" data-fact="rating">
              <Rating value={stats.rating} /> <span className="reviews">{val('STATS_NB_USER_REVIEWS', stats.playCount)}</span>
            </span>
          </span>
        )}
      </span>
      <span className="quest-action">{ACTION_TEXT[action]()}</span>
      {backdrop && <span className="quest-backdrop">{cover}</span>}
    </button>
  );
}

/** The guide's categories as the filter window names them. */
