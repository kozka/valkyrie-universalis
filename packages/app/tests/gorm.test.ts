// Gorm's choices, by Descent's rules (GORM_RULES in src/igor/recommend.ts), over its real guide (src/guide/D2E.json),
// and his lines: each with a picture he has, in the languages written so far.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import guide from '../src/guide/D2E.json';
import type { GuideScenario, GuideTag } from '../src/guide/guide.ts';
import { English } from '../src/igor/gorm/English.ts';
import { gormLines, spoken } from '../src/igor/gorm/lines.ts';
import { Spanish } from '../src/igor/gorm/Spanish.ts';
import { candidates, GORM_RULES, MOST_QUESTIONS, nextQuestion, recommend, type Answers, type Player, type QuestionId } from '../src/igor/recommend.ts';

const all: GuideScenario[] = Object.entries(guide.scenarios as unknown as Record<string, Omit<GuideScenario, 'key' | 'tags'>>).map(([key, raw]) => {
  const tags = new Set<GuideTag>([...raw.computed, ...raw.judged.tags]);
  for (const t of raw.judged.remove ?? []) tags.delete(t);
  return { ...raw, key, tags };
});
const base = new Set(['D2EBase']);
const everything = new Set(['D2EBase', 'MoB', 'TCTR', ...all.flatMap((s) => s.store.packs)]);
const player = (packs: Set<string> = everything, lang = 'Spanish'): Player => ({ played: () => false, packs, lang });
const fixed = () => 0.5;

/** Every conversation that Gorm can have with a player. */
function conversations(who: Player, answers: Answers = {}): Answers[] {
  const q = nextQuestion(all, answers, who, fixed, GORM_RULES);
  if (q === null) return [answers];
  return GORM_RULES.options[q].flatMap((option) => conversations(who, { ...answers, [q]: option }));
}

describe('Gorm', () => {
  it('asks how many, then one night or a campaign, and never more than three questions', () => {
    for (const answers of conversations(player())) {
      expect(Object.keys(answers).slice(0, 2)).toEqual(['players', 'format']);
      expect(Object.keys(answers).length).toBeLessThanOrEqual(MOST_QUESTIONS);
      if (answers.format === 'saga') expect(answers.time).toBeUndefined();
    }
  });

  it('always has something to offer with the base box alone, and never a campaign for one night', () => {
    for (const answers of conversations(player(base))) {
      const picks = recommend(all, answers, player(base), 3, fixed, GORM_RULES);
      expect(picks.length, JSON.stringify(answers)).toBe(3);
      for (const s of picks) {
        expect(s.store.packs, s.key).toEqual([]);
        if (answers.format === 'oneNight') expect(s.tags.has('campaign'), s.key).toBe(false);
        if (answers.format === 'saga') expect(s.tags.has('campaign') || s.tags.has('twoParts'), s.key).toBe(true);
      }
    }
  });

  it('offers the quest for one hero only to one player, who can also lead two', () => {
    const solo = 'HeroesDeTerrinothJain';
    const keys = (players: string) => candidates(all, { players }, player(), GORM_RULES).map((s) => s.key);
    expect(keys('1')).toContain(solo);
    expect(keys('1').length).toBeGreaterThan(30);
    expect(keys('1')).not.toContain('The_Lost_Treasure_pt1');
    expect(keys('2')).not.toContain(solo);
    expect(keys('4')).toContain('The_Lost_Treasure_pt1');
  });

  it('offers the campaign that needs one of two boxes only to who has one', () => {
    const has = (packs: string[]) => candidates(all, {}, player(new Set(['D2EBase', ...packs])), GORM_RULES).some((s) => s.key === 'ChainsOfBilehall');
    expect(has([])).toBe(false);
    expect(has(['MoB'])).toBe(true);
    expect(has(['TCTR'])).toBe(true);
  });

  it('has read every quest: a place and his own words, in Spanish and English', () => {
    for (const s of all) {
      expect(s.judged.setting, s.key).toBeTruthy();
      expect(s.judged.pitch?.Spanish, s.key).toBeTruthy();
      expect(s.judged.pitch?.English, s.key).toBeTruthy();
    }
  });

  it('begins each line with one of his pictures, the same in both languages', () => {
    const faces = new Set(readdirSync(join(import.meta.dirname, '../src/assets/gorm')).map((f) => /^gorm-(\w+)\.webp$/.exec(f)![1]!));
    const spokenKinds = ['greetings', 'halloween', 'smallTalk', 'rare', 'offer', 'newsIntro', 'noNews', 'beforeQuestions', 'results', 'resultsFew', 'resultsNone', 'farewell', 'jug', 'jugEmpty', 'asleep', 'awake'] as const;
    const used = new Set<string>();
    const same = (es: string[], en: string[], what: string) => {
      const pictures = (lines: string[]) => lines.map((l) => spoken(l).face);
      expect(pictures(es), what).toEqual(pictures(en));
      for (const face of pictures(es)) {
        expect(faces.has(face!), `${what}: ${face}`).toBe(true);
        used.add(face!);
      }
    };
    for (const kind of spokenKinds) same(Spanish[kind]!, English[kind]!, kind);
    for (const [id, lines] of Object.entries(Spanish.acks)) same(lines, English.acks[id]!, id);
    for (const q of Object.keys(GORM_RULES.options) as QuestionId[]) {
      same(Spanish.questions[q].ask, English.questions[q].ask, q);
      for (const option of GORM_RULES.options[q]) for (const lines of [Spanish, English]) expect(lines.questions[q].options[option], `${q}:${option}`).toBeTruthy();
    }
    faces.delete('button');
    expect([...used].sort()).toEqual([...faces].sort());
    expect(gormLines('German')).toBe(English);
  });
});
