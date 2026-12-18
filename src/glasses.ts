// glasses.ts — talk to the XIAO ESP32S3 glasses over Wi-Fi HTTP (same as pc_host camera.py / stt.py).
import * as Network from 'expo-network';
import { bytesToB64 } from './b64';

async function get(url: string, timeoutMs: number): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  } finally {
    clearTimeout(t);
  }
}

const base = (host: string) => 'http://' + host.replace(/^https?:\/\//, '').replace(/\/.*$/, '');

export async function ping(host: string, timeoutMs = 2500): Promise<boolean> {
  try {
    await get(base(host) + '/status', timeoutMs);
    return true;
  } catch {
    return false;
  }
}

export type GlassesStatus = { ip: string; rssi: number; uptime_s: number; captures: number; psram: boolean; mic: boolean };

/** The glasses' /status JSON (IP, Wi-Fi signal, uptime, photo count, mic, PSRAM), or null. */
export async function status(host: string): Promise<GlassesStatus | null> {
  try {
    return await (await get(base(host) + '/status?t=' + Date.now(), 2500)).json();
  } catch {
    return null;
  }
}

/** Take a photo; returns the JPEG bytes and base64. */
export async function capture(host: string): Promise<{ bytes: Uint8Array; b64: string }> {
  let r: Response;
  try {
    r = await get(base(host) + '/capture?t=' + Date.now(), 6000);
  } catch (e: any) {
    throw new Error(`glasses: ${e?.message ?? e}`);
  }
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length < 1000) throw new Error('glasses: photo too small');
  return { bytes, b64: bytesToB64(bytes) };
}

export async function audioStart(host: string) {
  try {
    await get(base(host) + '/audio/start', 3000);
  } catch (e: any) {
    throw new Error(`glasses: ${e?.message ?? e}`);
  }
}

/** Stop recording; returns WAV bytes (16 kHz mono 16-bit). */
export async function audioStop(host: string): Promise<Uint8Array> {
  try {
    const r = await get(base(host) + '/audio/stop', 15000);
    return new Uint8Array(await r.arrayBuffer());
  } catch (e: any) {
    throw new Error(`glasses: ${e?.message ?? e}`);
  }
}

function firstReachable(hosts: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    let left = hosts.length;
    if (!left) resolve(null);
    hosts.forEach((h) =>
      ping(h, 1200).then((ok) => {
        if (ok) resolve(h);
        if (--left === 0) resolve(null);
      }),
    );
  });
}

/** Find glasses: try saved host, mDNS name, AP address, then scan likely hotspot subnets. */
export async function findGlasses(saved: string): Promise<string | null> {
  const first = [saved, 'ai-glasses.local', '192.168.4.1'].filter(Boolean);
  for (const h of first) if (await ping(h, 2000)) return h;

  const prefixes = new Set<string>();
  const ipRe = /^(\d+\.\d+\.\d+)\.\d+$/;
  // the glasses usually get a new address in the same subnet as last time
  const m = saved.trim().match(ipRe);
  if (m) prefixes.add(m[1]);
  try {
    const ip = await Network.getIpAddressAsync();
    if (/^\d+\.\d+\.\d+\.\d+$/.test(ip) && ip !== '0.0.0.0') prefixes.add(ip.split('.').slice(0, 3).join('.'));
  } catch {}
  prefixes.add('10.41.197');   // Ethan's Android hotspot (seen 2026-12-15)
  prefixes.add('172.20.10');   // iPhone hotspot
  prefixes.add('192.168.43');  // classic Android hotspot
  for (const p of prefixes) {
    const hosts: string[] = [];
    const max = p === '172.20.10' ? 15 : 254;
    for (let i = 1; i <= max; i++) hosts.push(`${p}.${i}`);
    // probe in batches of 40 so we don't flood the phone
    for (let i = 0; i < hosts.length; i += 40) {
      const batch = hosts.slice(i, i + 40);
      const found = await firstReachable(batch);
      if (found) return found;
    }
  }
  return null;
}

/** Remove DC offset and boost quiet PDM mic audio (like pc_host stt._normalize). Returns a new WAV. */
export function normalizeWav(wav: Uint8Array): { wav: Uint8Array; seconds: number } {
  const dv = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  // locate "data" chunk
  let pos = 12, dataStart = 44, dataLen = wav.length - 44, rate = 16000;
  while (pos + 8 <= wav.length) {
    const id = String.fromCharCode(wav[pos], wav[pos + 1], wav[pos + 2], wav[pos + 3]);
    const size = dv.getUint32(pos + 4, true);
    if (id === 'fmt ') rate = dv.getUint32(pos + 12, true);
    if (id === 'data') {
      dataStart = pos + 8;
      dataLen = Math.min(size, wav.length - dataStart);
      break;
    }
    pos += 8 + size + (size & 1);
  }
  const n = Math.floor(dataLen / 2);
  const samples = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    samples[i] = dv.getInt16(dataStart + i * 2, true) / 32768;
    mean += samples[i];
  }
  mean = n ? mean / n : 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    samples[i] -= mean;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const gain = peak > 1e-4 ? Math.min(0.9 / peak, 20) : 1;
  const out = new Uint8Array(44 + n * 2);
  const o = new DataView(out.buffer);
  const w = (p: number, s: string) => [...s].forEach((c, i) => (out[p + i] = c.charCodeAt(0)));
  w(0, 'RIFF'); o.setUint32(4, 36 + n * 2, true); w(8, 'WAVE');
  w(12, 'fmt '); o.setUint32(16, 16, true); o.setUint16(20, 1, true); o.setUint16(22, 1, true);
  o.setUint32(24, rate, true); o.setUint32(28, rate * 2, true); o.setUint16(32, 2, true); o.setUint16(34, 16, true);
  w(36, 'data'); o.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] * gain));
    o.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  return { wav: out, seconds: n / rate };
}
