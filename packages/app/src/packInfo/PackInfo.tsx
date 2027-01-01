// Not in Valkyrie (1 January 2027): what an expansion of the collection brings, as a shop's page would tell it: what it
// is about, what is new in it, its components, who comes in it and its official rulebooks. Opened by the (i) of each
// pack (ContentSelectScreen). No picture is the app's: the box and the portraits are drawn from the player's own import
// or from the pack. A community pack has no texts here: it shows its own description and what its files hold.
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { CommonStringKeys, Game, RemoteContentPackManager, type ContentPack } from '@universalis/engine';
import { Picture } from '../ui/Picture.tsx';
import { RichText, plainText } from '../ui/RichText.tsx';
import { uni } from '../ui/text.ts';
import { packContents, type Portrait } from './contents.ts';
import { texts as English } from './English.ts';
import { FACTS, PRODUCT_PAGE } from './facts.ts';
import { texts as Spanish } from './Spanish.ts';
import type { PackTexts, PartKind } from './types.ts';
import './PackInfo.css';

/** The texts so far: a language without its own reads the English ones. */
const byLanguage: Record<string, PackTexts> = { English, Spanish };

/** The drawings of the components list, the app's own, one for each family of pieces. */
const ICONS = {
  figure: 'M12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm-4 15 1.4-7.2h5.2L16 18ZM5 18h14v3H5Z',
  tile: 'M4 4h16v16H4ZM12 4v6m0 4v6M4 12h5m6 0h5',
  card: 'M6 3h12v18H6ZM9 7h6M9 11h6M9 15h3',
  token: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 4.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z',
  dice: 'M5 5h14v14H5ZM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01',
  book: 'M12 6C10 4.5 7 4 4 4v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2Zm0 0v14',
};

function iconOf(kind: PartKind): keyof typeof ICONS {
  if (/Figures|Groups|^investigators$|^monsters$/.test(kind)) return 'figure';
  if (/tile/i.test(kind)) return 'tile';
  if (/tokens$/i.test(kind)) return 'token';
  if (kind === 'dice') return 'dice';
  return kind === 'booklets' ? 'book' : 'card';
}

function Part({ kind, count, names }: { kind: PartKind; count: number; names: PackTexts['parts'] }) {
  const name = names[kind];
  return (
    <li>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={ICONS[iconOf(kind)]} />
      </svg>
      <strong>{count}</strong> <span>{typeof name === 'string' ? name : name[count === 1 ? 0 : 1]}</span>
    </li>
  );
}

function Section({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={className}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function Gallery({ title, portraits, round = false }: { title: string; portraits: Portrait[]; round?: boolean }) {
  if (portraits.length === 0) return null;
  return (
    <Section title={title}>
      <ul className={round ? 'pack-portraits round' : 'pack-portraits'}>
        {portraits.map((p) => (
          <li key={p.key}>
            <Picture file={p.image} name={p.name} decorative />
            <span>{p.name}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function PackInfo({ pack, chosen, required, choose, close }: { pack: ContentPack; chosen: boolean; required: boolean; choose: () => void; close: () => void }) {
  const game = Game.get();
  const id = pack.id!;
  const typeName = game.gameType.typeName();
  const mansions = typeName === 'MoM';
  const community = pack.type === RemoteContentPackManager.getCustomCategory();
  const language = byLanguage[game.currentLang] ?? English;
  // Only an official pack is told here: a community one could carry any id
  const text = community ? undefined : language.packs[id];
  const facts = community ? undefined : FACTS[id];
  const contents = useMemo(() => packContents(pack), [pack]);
  const title = contents.title ?? game.cd.getContentName(id);
  // Without the import, an official product has no name but its acronym
  const plain = plainText(title);
  const acronym = game.cd.getContentAcronym(id);
  const unnamed = /^PRODUCT_/.test(plain) || plain === CommonStringKeys.BASE.translate() || plain === acronym.replace(/[\uE000-\uF8FF]/g, '').trim();
  const name = text !== undefined && unnamed ? text.title : plain;
  const parts = Object.entries(facts?.parts ?? {}) as [PartKind, number][];
  const held = ([['tileSides', contents.tileSides], ['dataItems', contents.items], ['dataTokens', contents.tokens]] as [PartKind, number][]).filter(([, count]) => count > 0);
  const page = facts === undefined ? undefined : PRODUCT_PAGE[typeName];

  // The keyboard stays in the window while it is open, and goes back to the (i) afterwards
  const box = useRef<HTMLElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus({ preventScroll: true });
    return () => before?.focus({ preventScroll: true });
  }, []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') close();
    if (e.key !== 'Tab') return;
    const stops = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')];
    const from = stops.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey ? from <= 0 : from === stops.length - 1) {
      e.preventDefault();
      stops.at(e.shiftKey ? -1 : 0)?.focus();
    }
  };

  return (
    <div className="window-layer pack-info-layer" onKeyDown={onKeyDown} onClick={(e) => e.target === e.currentTarget && close()}>
      <section ref={box} className="window panel pack-info" role="dialog" aria-modal="true" aria-labelledby="pack-info-title">
        <button ref={first} type="button" className="pack-info-close" aria-label={CommonStringKeys.CLOSE.translate()} onClick={close}>
          ×
        </button>
        <header className="pack-info-head">
          <span className="pack-info-glow" aria-hidden="true">
            <Picture file={pack.image ?? ''} name="" decorative />
          </span>
          <span className="pack-info-box">
            <Picture file={pack.image ?? ''} name={name} decorative />
          </span>
          <div className="pack-info-lead">
            {(community || facts !== undefined) && (
              <p className="pack-info-facts">{community ? uni('PACK_COMMUNITY') : [facts?.code, facts?.year].filter((fact) => fact !== undefined).join(' · ')}</p>
            )}
            <h2 id="pack-info-title">{name === plain ? <RichText text={title} /> : name}</h2>
            {text !== undefined && <p className="pack-info-hook">{text.hook}</p>}
            {required ? (
              <p className="pack-info-required">✓ {uni('PACK_HAVE')}</p>
            ) : (
              <button type="button" className={chosen ? 'button pack-info-choose' : 'button primary pack-info-choose'} aria-pressed={chosen} onClick={choose}>
                {chosen ? `✓ ${uni('PACK_HAVE')}` : uni('PACK_ADD')}
              </button>
            )}
          </div>
        </header>

        {text !== undefined ? (
          <p className="pack-info-story">{text.story}</p>
        ) : (
          contents.description !== '' && (
            <p className="pack-info-story">
              <RichText text={contents.description} links />
            </p>
          )
        )}

        <div className="pack-info-columns">
          {parts.length > 0 ? (
            <Section title={uni('PACK_BOX')}>
              <ul className="pack-parts">
                {parts.map(([kind, count]) => (
                  <Part key={kind} kind={kind} count={count} names={language.parts} />
                ))}
              </ul>
            </Section>
          ) : (
            held.length > 0 && (
              <Section title={uni('PACK_INSIDE')}>
                <ul className="pack-parts">
                  {held.map(([kind, count]) => (
                    <Part key={kind} kind={kind} count={count} names={language.parts} />
                  ))}
                </ul>
              </Section>
            )
          )}
          {text?.news !== undefined && (
            <Section title={uni('PACK_NEWS')} className="pack-info-news">
              <ul>
                {text.news.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </Section>
          )}
        </div>

        {text?.tales !== undefined && (
          <Section title={uni('PACK_TALES')}>
            <ul className="pack-tales">
              {text.tales.map(([tale, about]) => (
                <li key={tale} className="card">
                  <strong>{tale}</strong>
                  <span>{about}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Gallery title={uni(mansions ? 'PACK_INVESTIGATORS' : 'PACK_HEROES')} portraits={contents.heroes} round={mansions} />
        <Gallery title={uni('PACK_MONSTERS')} portraits={contents.monsters} />
        <Gallery title={uni('PACK_LIEUTENANTS')} portraits={contents.lieutenants} />
        {contents.classes.length > 0 && (
          <Section title={uni('PACK_CLASSES')}>
            <ul className="pack-classes">
              {contents.classes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </Section>
        )}

        {page !== undefined && (
          <Section title={uni('PACK_LINKS')}>
            <ul className="pack-links">
              {facts?.rules?.map(([label, url]) => (
                <li key={url}>
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    {uni(label)} <small>{uni('PACK_ENGLISH')}</small>
                  </a>
                </li>
              ))}
              <li>
                <a href={page} target="_blank" rel="noopener noreferrer">
                  {uni('PACK_PAGE')} <small>fantasyflightgames.com</small>
                </a>
              </li>
            </ul>
          </Section>
        )}
        {text !== undefined && <p className="pack-info-note">{uni('PACK_NOTE')}</p>}
      </section>
    </div>
  );
}
