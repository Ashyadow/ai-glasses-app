// Minimal base64 helpers that work on Uint8Array (React Native has no Buffer).
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Uint8Array(256);
for (let i = 0; i < A.length; i++) LOOKUP[A.charCodeAt(i)] = i;

export function bytesToB64(bytes: Uint8Array): string {
  let out = '';
  const n = bytes.length;
  for (let i = 0; i < n; i += 3) {
    const b0 = bytes[i], b1 = i + 1 < n ? bytes[i + 1] : 0, b2 = i + 2 < n ? bytes[i + 2] : 0;
    out += A[b0 >> 2] + A[((b0 & 3) << 4) | (b1 >> 4)] +
      (i + 1 < n ? A[((b1 & 15) << 2) | (b2 >> 6)] : '=') +
      (i + 2 < n ? A[b2 & 63] : '=');
  }
  return out;
}

export function b64ToBytes(s: string): Uint8Array {
  s = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((s.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < s.length; i += 4) {
    const c0 = LOOKUP[s.charCodeAt(i)], c1 = LOOKUP[s.charCodeAt(i + 1)];
    const c2 = i + 2 < s.length ? LOOKUP[s.charCodeAt(i + 2)] : 0;
    const c3 = i + 3 < s.length ? LOOKUP[s.charCodeAt(i + 3)] : 0;
    out[o++] = (c0 << 2) | (c1 >> 4);
    if (i + 2 < s.length) out[o++] = ((c1 & 15) << 4) | (c2 >> 2);
    if (i + 3 < s.length) out[o++] = ((c2 & 3) << 6) | c3;
  }
  return out.subarray(0, o);
}

export const strToB64 = (s: string) => bytesToB64(new Uint8Array([...s].map((c) => c.charCodeAt(0) & 255)));
export const b64ToStr = (s: string) => String.fromCharCode(...b64ToBytes(s));
