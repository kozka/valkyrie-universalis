// The code that joins a television with the device (tv/pairing.ts).
import { expect, test } from 'vitest';
import { newCode, peerIdOf, readCode, showCode, tvAddress } from '../src/tv/pairing.ts';

test('a code is read as it is shown, and however it is typed', () => {
  for (let i = 0; i < 200; i++) {
    const code = newCode();
    expect(code).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
    expect(readCode(showCode(code))).toBe(code);
    expect(readCode(` ${code.toLowerCase().slice(0, 3)}-${code.slice(3)} `)).toBe(code);
    // What PeerJS takes as an id
    expect(peerIdOf(code)).toMatch(/^[A-Za-z0-9]+(?:[ _-][A-Za-z0-9]+)*$/);
  }
  for (const wrong of ['', 'ABC', 'ABCDEFG', 'ABC DE0', 'ABCDEÑ']) expect(readCode(wrong)).toBeNull();
});

test('the address to open on the television', () => {
  expect(tvAddress({ host: 'kozka.github.io', hostname: 'kozka.github.io' }, '/valkyrie-universalis/')).toBe('kozka.github.io/valkyrie-universalis/tv');
  expect(tvAddress({ host: 'valkyrie-universalis.vercel.app', hostname: 'valkyrie-universalis.vercel.app' }, '/')).toBe('valkyrie-universalis.vercel.app/tv.html');
  expect(tvAddress({ host: 'localhost:5173', hostname: 'localhost' }, '/')).toBe('kozka.github.io/valkyrie-universalis/tv');
});
