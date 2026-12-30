// Whether downloaded bytes are a whole zip, before they replace a package that works. Not ported from Valkyrie.
import { findEndOfCentralDirectory } from '@universalis/engine';

/** Whether the bytes end as a zip does: the end of its central directory within its last 64 KB and 22 bytes. */
export function endsAsZip(bytes: Uint8Array): boolean {
  try {
    findEndOfCentralDirectory(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    return true;
  } catch {
    return false;
  }
}
