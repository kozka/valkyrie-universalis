// What the collection's (i) tells (packInfo/), not in Valkyrie: every official pack of Valkyrie's data told in each
// language with the same stories, every component named, and links only to the publisher.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { texts as English } from '../src/packInfo/English.ts';
import { FACTS, PRODUCT_PAGE } from '../src/packInfo/facts.ts';
import { texts as Spanish } from '../src/packInfo/Spanish.ts';

const content = path.join(import.meta.dirname, '..', '..', 'engine', 'data', 'content');
const official = readdirSync(content, { recursive: true, encoding: 'utf8' })
  .filter((file) => path.basename(file) === 'content_pack.ini')
  .map((file) => /^id=(\S+)/m.exec(readFileSync(path.join(content, file), 'utf8'))![1]!)
  .sort();

describe("the collection's pages", () => {
  it('tell every official pack, in each language', () => {
    expect(official.length).toBeGreaterThan(50);
    expect(Object.keys(FACTS).sort()).toEqual(official);
    for (const texts of [English, Spanish]) expect(Object.keys(texts.packs).sort()).toEqual(official);
  });

  it('tell the same in each language', () => {
    for (const id of official) {
      expect(Spanish.packs[id]!.news?.length, id).toBe(English.packs[id]!.news?.length);
      expect(Spanish.packs[id]!.tales?.length, id).toBe(English.packs[id]!.tales?.length);
    }
  });

  it('say one in the singular', () => {
    // The kinds that only ever come alone have one name
    const alone = new Set(['secretRoomTiles', 'servantCards']);
    for (const texts of [English, Spanish])
      for (const [id, facts] of Object.entries(FACTS))
        for (const [kind, count] of Object.entries(facts.parts ?? {})) {
          const name = texts.parts[kind as keyof typeof texts.parts];
          expect(name, `${id} ${kind}`).toBeTruthy();
          if (count === 1 && !alone.has(kind)) expect(Array.isArray(name), `${id} ${kind}`).toBe(true);
          if (alone.has(kind)) expect(count, `${id} ${kind}`).toBe(1);
        }
  });

  it("link only to the publisher's own sites", () => {
    const links = [...Object.values(PRODUCT_PAGE), ...Object.values(FACTS).flatMap((facts) => facts.rules?.map(([, url]) => url) ?? [])];
    for (const url of links) expect(url).toMatch(/^https:\/\/(www\.fantasyflightgames\.com|images-cdn\.fantasyflightgames\.com|cdn\.svc\.asmodee\.net\/production-fantasyflightgames)\//);
  });
});
