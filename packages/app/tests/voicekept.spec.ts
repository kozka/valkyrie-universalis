// An online voice's reading kept while the app is open (ui/keptReadings.ts): the same text is asked for once, again when
// the voice changes, and one cut short is not kept. Gemini's answer is made up; the app's own modules are the page's.
import { expect, test } from '@playwright/test';

test('asks for the same reading once, and again with another voice', async ({ page }) => {
  let asked = 0;
  await page.route('https://raw.githubusercontent.com/**', (route) => route.abort());
  await page.route('https://generativelanguage.googleapis.com/**', (route) => {
    asked++;
    // A tenth of a second of silence
    const data = Buffer.alloc(4800).toString('base64');
    return route.fulfill({ contentType: 'text/event-stream', body: `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data } }] } }] })}\n\n` });
  });
  await page.goto('/?schematic');
  await page.locator('nav.games button').first().click();
  await expect(page.locator('.main-menu')).toBeVisible();
  await page.evaluate(`(async () => {
    const gemini = await import('/src/ui/geminiSpeech.ts');
    const preferences = await import('/src/ui/preferences.ts');
    globalThis.speech = await import('/src/ui/speech.ts');
    globalThis.gemini = gemini;
    gemini.setGeminiKey('a key');
    preferences.setVoiceEngine('gemini');
  })()`);
  const read = (id: string) => page.evaluate(`speech.speak('${id}', 'The door creaks open.')`);
  await read('one');
  await expect.poll(() => asked).toBe(1);
  await page.waitForTimeout(500);
  await read('one');
  await page.waitForTimeout(500);
  expect(asked).toBe(1);
  await page.evaluate(`gemini.setGeminiVoice('Puck')`);
  await read('one');
  await expect.poll(() => asked).toBe(2);
  // Options' sample tries the key every time
  await read('voice-test');
  await expect.poll(() => asked).toBe(3);
  await page.waitForTimeout(500);
  await read('voice-test');
  await expect.poll(() => asked).toBe(4);
});
