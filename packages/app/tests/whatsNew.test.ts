// The news of the last versions (src/whatsNew/news.json): short, and in each of Valkyrie's languages. Not in Valkyrie.
import { expect, it } from 'vitest';
import { LANGUAGE_CODES } from '../src/ui/languages.ts';
import news from '../src/whatsNew/news.json';

it('tells three to five things, each with its title and its text in every language', () => {
  expect(news.id).not.toBe('');
  expect(news.lines.length).toBeGreaterThanOrEqual(3);
  expect(news.lines.length).toBeLessThanOrEqual(5);
  for (const { text } of news.lines) {
    expect(Object.keys(text).sort()).toEqual(Object.keys(LANGUAGE_CODES).sort());
    for (const words of Object.values(text)) {
      expect(words).toHaveLength(2);
      for (const part of words) expect(part.trim()).not.toBe('');
    }
  }
});
