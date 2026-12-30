// What the device and the television say to each other goes whole through a link that takes short texts (tv/messages.ts).
import { expect, test } from 'vitest';
import { Joiner, split } from '../src/tv/messages.ts';

const big = { type: 'layer', text: 'Ñandú «日本» "comillas" \\ '.repeat(8000) };

test('a short message goes as it is', () => {
  const parts = split({ a: 'ñ' });
  expect(parts).toHaveLength(1);
  expect(new Joiner().add(parts[0]!)).toEqual({ a: 'ñ' });
});

test('a long one is parted under the 64 KB of Cast, in ASCII', () => {
  const parts = split(big);
  expect(parts.length).toBeGreaterThan(1);
  for (const part of parts) {
    expect(new TextEncoder().encode(part).length).toBeLessThan(60_000);
    expect(new TextEncoder().encode(part).length).toBe(part.length);
  }
});

test('its parts are put together with others between them, repeated or out of order', () => {
  const joiner = new Joiner();
  const [first, ...rest] = split(big);
  expect(joiner.add(first!)).toBeUndefined();
  expect(joiner.add(first!)).toBeUndefined();
  expect(joiner.add(split({ a: 1 })[0]!)).toEqual({ a: 1 });
  const results = rest.reverse().map((part) => joiner.add(part));
  expect(results.filter((r) => r !== undefined)).toEqual([big]);
});

test('what is not a message is left alone', () => {
  expect(new Joiner().add('no')).toBeUndefined();
  expect(new Joiner().add('null')).toBeUndefined();
});
