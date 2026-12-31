// Tests of URL scheme validation in host/network.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadBytes, postForm, readableUrl, sendText } from '../src/host/network.ts';

vi.mock('../src/host/devLog.ts', () => ({
  devLog: vi.fn(),
}));

describe('network readableUrl', () => {
  it('allows https URLs and rewrites GitLab raw URLs', () => {
    const github = 'https://raw.githubusercontent.com/NPBruce/valkyrie-questdata/master/manifest.ini';
    expect(readableUrl(github)).toBe(github);

    expect(readableUrl('https://gitlab.com/scrubbless/strainonreality/-/raw/main/StrainOnReality.valkyrie')).toBe(
      'https://gitlab.com/api/v4/projects/scrubbless%2Fstrainonreality/repository/files/StrainOnReality.valkyrie/raw?ref=main',
    );
  });

  it('allows http URLs only for localhost and 127.0.0.1', () => {
    expect(readableUrl('http://localhost/manifest.ini')).toBe('http://localhost/manifest.ini');
    expect(readableUrl('http://localhost:3000/api/data')).toBe('http://localhost:3000/api/data');
    expect(readableUrl('http://LOCALHOST:8080/test')).toBe('http://LOCALHOST:8080/test');
    expect(readableUrl('http://127.0.0.1/manifest.ini')).toBe('http://127.0.0.1/manifest.ini');
    expect(readableUrl('http://127.0.0.1:5173/pack.zip')).toBe('http://127.0.0.1:5173/pack.zip');
  });

  it('rejects http URLs for non-local hosts', () => {
    expect(() => readableUrl('http://example.com/file.txt')).toThrow(Error);
    expect(() => readableUrl('http://localhost.evil.com/file.txt')).toThrow(Error);
    expect(() => readableUrl('http://127.0.0.1.evil.com/file.txt')).toThrow(Error);
  });

  it('rejects javascript:, data:, file:, and other disallowed schemes', () => {
    expect(() => readableUrl('javascript:alert(1)')).toThrow(Error);
    expect(() => readableUrl('data:text/plain,hello')).toThrow(Error);
    expect(() => readableUrl('file:///etc/passwd')).toThrow(Error);
    expect(() => readableUrl('ftp://example.com/file.zip')).toThrow(Error);
    expect(() => readableUrl('blob:https://example.com/1234')).toThrow(Error);
    expect(() => readableUrl('/relative/path.json')).toThrow(Error);
    expect(() => readableUrl('')).toThrow(Error);
  });
});

describe('network functions reject disallowed URLs before fetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sendText, postForm, and downloadBytes do not call fetch for disallowed schemes', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(sendText('javascript:alert(1)')).resolves.toBeNull();
    await expect(postForm('data:text/html,<script>1</script>', [['a', 'b']])).resolves.toBeNull();
    await expect(downloadBytes('file:///etc/passwd', () => {})).resolves.toBeNull();
    await expect(sendText('http://example.com/test')).resolves.toBeNull();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
