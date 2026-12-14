/** UTF-8 decode that works without TextDecoder (not available on every Hermes version); strips a BOM. */
export function decodeUtf8(bytes: Uint8Array): string {
  const TD = (globalThis as { TextDecoder?: new (label?: string) => { decode(b: Uint8Array): string } }).TextDecoder;
  let s: string;
  if (TD) {
    s = new TD('utf-8').decode(bytes);
  } else {
    const parts: string[] = [];
    let chunk: number[] = [];
    for (let i = 0; i < bytes.length; ) {
      const b = bytes[i];
      let cp: number;
      if (b < 0x80) {
        cp = b;
        i += 1;
      } else if (b >> 5 === 0x6 && i + 1 < bytes.length) {
        cp = ((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f);
        i += 2;
      } else if (b >> 4 === 0xe && i + 2 < bytes.length) {
        cp = ((b & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f);
        i += 3;
      } else if (b >> 3 === 0x1e && i + 3 < bytes.length) {
        cp = ((b & 0x07) << 18) | ((bytes[i + 1] & 0x3f) << 12) | ((bytes[i + 2] & 0x3f) << 6) | (bytes[i + 3] & 0x3f);
        i += 4;
      } else {
        // Not UTF-8 (e.g. a Windows-1252 CSV from old Excel): keep the byte as Latin-1.
        cp = b;
        i += 1;
      }
      if (cp > 0xffff) {
        cp -= 0x10000;
        chunk.push(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      } else chunk.push(cp);
      if (chunk.length >= 8192) {
        parts.push(String.fromCharCode(...chunk));
        chunk = [];
      }
    }
    parts.push(String.fromCharCode(...chunk));
    s = parts.join('');
  }
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}
