// Tests for the .NET semantics helpers (not ported from Valkyrie). Expected values are what .NET Framework returns.
import { describe, expect, it } from 'vitest';
import {
  NewLine,
  boolToString,
  boolTryParse,
  charAt,
  dateTimeToString,
  dictAdd,
  dictGet,
  enumToString,
  enumTryParse,
  floatToString,
  floatTryParse,
  indexOf,
  intTryParse,
  isNullOrEmpty,
  isNullOrWhiteSpace,
  isNumber,
  isWhiteSpace,
  listGet,
  parseFloatOrZero,
  parseIntOrZero,
  remove,
  replace,
  split,
  substring,
  trim,
  trimEnd,
  trimStart,
} from '../../src/platform/CSharp.ts';

describe('CSharp', () => {
  it('split keeps the rest of the string in the last part', () => {
    expect(split('a,b,c,d', [','], 2)).toEqual(['a', 'b,c,d']);
    expect(split('a,,b', [','])).toEqual(['a', '', 'b']);
    expect(split('', [','])).toEqual(['']);
  });

  it('split with RemoveEmptyEntries skips empty parts, also before the count is reached', () => {
    expect(split('  a  b ', [' '], undefined, true)).toEqual(['a', 'b']);
    expect(split('', [' '], undefined, true)).toEqual([]);
    expect(split('{tst::KEY:p1:p2}'.slice(1, -1), [':'], 3, true)).toEqual(['tst', 'KEY', 'p1:p2']);
    expect(split('a\r\n\r\nb', ['\r', '\n'], undefined, true)).toEqual(['a', 'b']);
  });

  it('trim uses .NET white space, which does not include the BOM', () => {
    expect(trim('﻿ key \u0085')).toBe('﻿ key');
    expect(trim('""quoted""', '"')).toBe('quoted');
  });

  it('int.TryParse accepts white space and a sign, and fails on decimals', () => {
    expect(intTryParse(' -12 ')).toEqual({ ok: true, value: -12 });
    expect(intTryParse('1.5')).toEqual({ ok: false, value: 0 });
    expect(intTryParse('2147483648')).toEqual({ ok: false, value: 0 });
    expect(intTryParse('')).toEqual({ ok: false, value: 0 });
  });

  it('float.TryParse rounds to 32 bits and rejects overflow', () => {
    expect(floatTryParse('0.1').value).toBe(Math.fround(0.1));
    expect(floatTryParse('5.').value).toBe(5);
    expect(floatTryParse('.5').value).toBe(0.5);
    expect(floatTryParse('1e40')).toEqual({ ok: false, value: 0 });
    expect(floatTryParse('1,5')).toEqual({ ok: false, value: 0 });
    expect(floatTryParse('1,5', true).value).toBe(15);
  });

  it('bool.TryParse ignores case and surrounding white space', () => {
    expect(boolTryParse('True')).toEqual({ ok: true, value: true });
    expect(boolTryParse(' false\0')).toEqual({ ok: true, value: false });
    expect(boolTryParse('1')).toEqual({ ok: false, value: false });
  });

  it('float.ToString writes up to 7 significant digits', () => {
    expect(floatToString(Math.fround(10.5))).toBe('10.5');
    expect(floatToString(Math.fround(-5.5))).toBe('-5.5');
    expect(floatToString(Math.fround(1 / 3))).toBe('0.3333333');
    expect(floatToString(Math.fround(1024 / 3.5))).toBe('292.5714');
    expect(floatToString(1e7)).toBe('1E+07');
    expect(floatToString(Math.fround(0.0001))).toBe('0.0001');
    expect(floatToString(Math.fround(0.00001))).toBe('1E-05');
    expect(floatToString(100)).toBe('100');
  });

  it('Enum.TryParse accepts names in any case and numbers', () => {
    const E = { NONE: 0, DISABLE: 1, HIDE: 2 };
    expect(enumTryParse(E, 'hide', true)).toEqual({ ok: true, value: 2 });
    expect(enumTryParse(E, ' 1 ', true)).toEqual({ ok: true, value: 1 });
    expect(enumTryParse(E, '7', true)).toEqual({ ok: true, value: 7 });
    expect(enumTryParse(E, 'hidden', true).ok).toBe(false);
  });

  it('exposes CRLF NewLine', () => {
    expect(NewLine).toBe('\r\n');
  });

  it.each([
    [true, 'True'],
    [false, 'False'],
  ])('boolToString(%s) -> %s', (input, expected) => {
    expect(boolToString(input)).toBe(expected);
  });

  it.each([
    [Number.NaN, 'NaN'],
    [Number.POSITIVE_INFINITY, 'Infinity'],
    [Number.NEGATIVE_INFINITY, '-Infinity'],
    [0, '0'],
    [-0, '0'],
    [42, '42'],
    [-3.5, '-3.5'],
    [0.00125, '0.00125'],
    [1e7, '1E+07'],
    [1.23e10, '1.23E+10'],
    [1e-5, '1E-05'],
    [-2.5e-12, '-2.5E-12'],
  ] as const)('floatToString(%s) -> %s', (input, expected) => {
    expect(floatToString(input)).toBe(expected);
  });

  it('formats DateTime in invariant culture', () => {
    expect(dateTimeToString(new Date(2024, 0, 5, 3, 4, 9))).toBe('01/05/2024 03:04:09');
  });

  it.each([
    [undefined, false],
    ['a', false],
    ['7', true],
    ['Ⅳ', true],
  ] as const)('isNumber(%j) -> %s', (input, expected) => {
    expect(isNumber(input)).toBe(expected);
  });

  const Flags = { None: 0, Read: 1, Write: 2, Exec: 4 };

  it.each([
    [null, true, { ok: false, value: 0 }],
    [undefined, true, { ok: false, value: 0 }],
    ['   ', true, { ok: false, value: 0 }],
    ['3', false, { ok: true, value: 3 }],
    ['999999999999', false, { ok: false, value: 0 }],
    ['read', false, { ok: false, value: 0 }],
    ['read, Write', true, { ok: true, value: 3 }],
    ['Read, Unknown', true, { ok: false, value: 0 }],
  ] as const)('enumTryParse(%j, %s) -> %j', (input, ignoreCase, expected) => {
    expect(enumTryParse(Flags, input, ignoreCase)).toEqual(expected);
  });

  it.each([
    [2, 'Write'],
    [99, '99'],
  ])('enumToString(%i) -> %s', (val, expected) => {
    expect(enumToString(Flags, val)).toBe(expected);
  });

  it.each([' ', '\t', '\u0085', '\u00a0', '\u1680', '\u2003', '\u2028', '\u2029', '\u202f', '\u205f', '\u3000'])(
    'treats %j as whitespace',
    (ch) => {
      expect(isWhiteSpace(ch)).toBe(true);
    },
  );

  it.each(['a', '\ufeff', '中'])('treats %j as non-whitespace', (ch) => {
    expect(isWhiteSpace(ch)).toBe(false);
  });

  it.each([
    ['trim', trim(' \u3000abc\t\n '), 'abc'],
    ['trimStart', trimStart('__abc__', '_'), 'abc__'],
    ['trimEnd', trimEnd('__abc__', '_'), '__abc'],
  ])('%s trims characters', (_name, actual, expected) => {
    expect(actual).toBe(expected);
  });

  it.each([
    [null, true],
    [undefined, true],
    ['', true],
    ['x', false],
  ] as const)('isNullOrEmpty(%j) -> %s', (input, expected) => {
    expect(isNullOrEmpty(input)).toBe(expected);
  });

  it.each([
    [null, true],
    [undefined, true],
    [' \t\u3000', true],
    [' x ', false],
  ] as const)('isNullOrWhiteSpace(%j) -> %s', (input, expected) => {
    expect(isNullOrWhiteSpace(input)).toBe(expected);
  });

  it('throws RangeError when split count is negative', () => {
    expect(() => split('a,b', ',', -1)).toThrow(RangeError);
  });

  it.each([
    [['a,b', ',', 0], []],
    [['', ',', 10, true], []],
    [['a,b', ',', 1], ['a,b']],
    [['abc', ','], ['abc']],
    [['a b\tc', null], ['a', 'b', 'c']],
    [['a,,b,', [',', ''], 10, false], ['a', '', 'b', '']],
    [['a::b::c', ['::'], 2, false], ['a', 'b::c']],
    [[',a,,b,,', ',', 10, true], ['a', 'b']],
    [[',a,,b,,c', ',', 2, true], ['a', 'b,,c']],
    [['a,,', ',', 2, true], ['a']],
  ] as const)('split(%j) -> %j', (args, expected) => {
    const [s, separators, count, removeEmptyEntries] = args;
    expect(split(s, separators, count, removeEmptyEntries)).toEqual(expected);
  });

  it('throws RangeError when replace oldValue is empty', () => {
    expect(() => replace('abc', '', 'x')).toThrow(RangeError);
  });

  it('replaces all occurrences in replace', () => {
    expect(replace('a.b.c', '.', '-')).toBe('a-b-c');
  });

  it.each([
    ['hello', 1, undefined, 'ello'],
    ['hello', 1, 3, 'ell'],
  ] as const)('substring(%j, %i, %j) -> %j', (s, start, len, expected) => {
    expect(len === undefined ? substring(s, start) : substring(s, start, len)).toBe(expected);
  });

  it.each([
    ['hello', -1, 2],
    ['hello', 3, 5],
  ])('substring(%j, %i, %i) throws RangeError', (s, start, len) => {
    expect(() => substring(s, start, len)).toThrow(RangeError);
  });

  it('finds indexOf starting from index', () => {
    expect(indexOf('hello', 'l', 3)).toBe(3);
  });

  it.each([-1, 6])('indexOf throws RangeError for startIndex=%i', (start) => {
    expect(() => indexOf('hello', 'l', start)).toThrow(RangeError);
  });

  it.each([
    ['hello', 2, undefined, 'he'],
    ['hello', 1, 3, 'ho'],
  ] as const)('remove(%j, %i, %j) -> %j', (s, start, count, expected) => {
    expect(count === undefined ? remove(s, start) : remove(s, start, count)).toBe(expected);
  });

  it.each([
    [null, { ok: false, value: 0 }],
    [undefined, { ok: false, value: 0 }],
    ['   ', { ok: false, value: 0 }],
    [' -42 ', { ok: true, value: -42 }],
    [' -42\0', { ok: true, value: -42 }],
    ['-0', { ok: true, value: 0 }],
    ['2147483648', { ok: false, value: 0 }],
    ['abc', { ok: false, value: 0 }],
  ] as const)('intTryParse(%j) -> %j', (input, expected) => {
    expect(intTryParse(input)).toEqual(expected);
  });

  it.each([
    ['123', 123],
    ['bad', 0],
  ])('parseIntOrZero(%j) -> %i', (input, expected) => {
    expect(parseIntOrZero(input)).toBe(expected);
  });

  it.each([
    [null, false, { ok: false, value: 0 }],
    [undefined, false, { ok: false, value: 0 }],
    ['1.5', false, { ok: true, value: 1.5 }],
    ['1,234.5', true, { ok: true, value: Math.fround(1234.5) }],
    ['1e40', false, { ok: false, value: 0 }],
    [' Infinity ', false, { ok: true, value: Number.POSITIVE_INFINITY }],
    ['-Infinity', false, { ok: true, value: Number.NEGATIVE_INFINITY }],
    ['nope', false, { ok: false, value: 0 }],
  ] as const)('floatTryParse(%j, %s) -> %j', (input, allowThousands, expected) => {
    expect(floatTryParse(input, allowThousands)).toEqual(expected);
  });

  it('parses NaN in floatTryParse', () => {
    expect(floatTryParse('NaN')).toEqual({ ok: true, value: Number.NaN });
  });

  it.each([
    ['2.5', 2.5],
    ['nope', 0],
  ])('parseFloatOrZero(%j) -> %d', (input, expected) => {
    expect(parseFloatOrZero(input)).toBe(expected);
  });

  it.each([
    [null, { ok: false, value: false }],
    [undefined, { ok: false, value: false }],
    ['True', { ok: true, value: true }],
    [' \0FALSE\0 ', { ok: true, value: false }],
    ['maybe', { ok: false, value: false }],
  ] as const)('boolTryParse(%j) -> %j', (input, expected) => {
    expect(boolTryParse(input)).toEqual(expected);
  });

  it('adds and retrieves dictionary entries', () => {
    const map = new Map<string, number>();
    dictAdd(map, 'a', 1);
    expect(dictGet(map, 'a')).toBe(1);
  });

  it('throws on duplicate key in dictAdd', () => {
    const map = new Map<string, number>([['a', 1]]);
    expect(() => dictAdd(map, 'a', 2)).toThrow(/already been added/);
  });

  it('throws on missing key in dictGet', () => {
    expect(() => dictGet(new Map(), 'b')).toThrow(/not present/);
  });

  it('returns character at index in charAt', () => {
    expect(charAt('abc', 1)).toBe('b');
  });

  it.each([-1, 3])('charAt throws RangeError for index %i', (idx) => {
    expect(() => charAt('abc', idx)).toThrow(RangeError);
  });

  it('returns element at index in listGet', () => {
    expect(listGet([10, 20], 1)).toBe(20);
  });

  it.each([-1, 1, 0.5])('listGet throws RangeError for index %s', (idx) => {
    expect(() => listGet([10], idx)).toThrow(RangeError);
  });
});
