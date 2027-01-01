// Not in Valkyrie (1 January 2027): what the last versions brought, in a few words for players (news.json). It opens by
// itself once on the main menu, never in a game nor to who starts the app for the first time, and from the menu's button.
import { useEffect, useRef } from 'react';
import { Game } from '@universalis/engine';
import { seenNews, setSeenNews } from '../ui/preferences.ts';
import { uni } from '../ui/text.ts';
import news from './news.json';
import './WhatsNew.css';

export function newsSeen(): boolean {
  return seenNews() === news.id;
}

export function markNewsSeen(): void {
  if (!newsSeen()) setSeenNews(news.id);
}

export function WhatsNew({ close }: { close: () => void }) {
  const language = Game.get().currentLang;
  const ok = useRef<HTMLButtonElement>(null);
  // Into the window without scrolling it, so that a short screen shows its title first
  useEffect(() => ok.current?.focus({ preventScroll: true }), []);
  const done = () => {
    markNewsSeen();
    close();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') done();
    // Its only button keeps the keyboard
    if (e.key === 'Tab') e.preventDefault();
  };
  return (
    <div className="window-layer whats-new-layer" onKeyDown={onKeyDown}>
      <section className="window panel whats-new" role="dialog" aria-modal="true" aria-labelledby="whats-new-title">
        <h2 id="whats-new-title">{uni('WHATS_NEW')}</h2>
        <ul>
          {news.lines.map(({ icon, text }) => {
            const [title, body] = (text as Record<string, string[]>)[language] ?? text.English;
            return (
              <li key={title}>
                <span className="whats-new-icon" aria-hidden="true">
                  {icon}
                </span>
                <p>
                  <strong>{title}</strong> {body}
                </p>
              </li>
            );
          })}
        </ul>
        <button type="button" className="button primary" ref={ok} onClick={done}>
          {uni('WHATS_NEW_OK')}
        </button>
      </section>
    </div>
  );
}
