// SHA-256 via Web Crypto API (Chrome >= 37, Node >= 19).

interface SubtleCryptoLike {
  digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer>;
}

/** The SHA-256 digest of the bytes (32 bytes). */
export async function sha256(data: Uint8Array): Promise<Uint8Array> {
  const subtle = (globalThis as unknown as { crypto: { subtle: SubtleCryptoLike } }).crypto.subtle;
  return new Uint8Array(await subtle.digest('SHA-256', new Uint8Array(data)));
}

/** System.BitConverter.ToString(bytes): upper-case hex pairs joined by '-'. */
export function bitConverterToString(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join('-');
}
