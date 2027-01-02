// What Gorm says: the same kinds of line as Igor's (../lines.ts), each beginning with its picture ("laugh|…", the names
// in ../hosts.ts). In Spanish and English until kozka approves the Spanish; the other languages read the English.
import type { IgorLines } from '../lines.ts';
import { English } from './English.ts';
import { Spanish } from './Spanish.ts';

const LINES: Record<string, IgorLines> = { Spanish, English };

/** Gorm's lines in the player's language, or in English. */
export function gormLines(lang: string): IgorLines {
  return LINES[lang] ?? English;
}

/** A line apart from the picture it begins with, if it begins with one. */
export function spoken(line: string): { face?: string; text: string } {
  const m = /^([a-z]+)\|/.exec(line);
  return m === null ? { text: line } : { face: m[1]!, text: line.slice(m[0].length) };
}
