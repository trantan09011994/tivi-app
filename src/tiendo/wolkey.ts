// 4.7.4: Bật PC từ xa. iPhone này (máy bấm) → ntfy.sh → iPhone 6s ở nhà (máy chờ) → gói Wake-on-LAN → PC.
// Giao thức: E:\5 Github\bat-pc\GIAO-THUC.md (bản 1). Khóa K do máy này tự tạo, chỉ nằm trong SecureStore và mã QR ghép.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const KK = 'batpc:k';
const MAC = 'batpc:mac';
const NTFY = 'https://ntfy.sh/';
const enc = new TextEncoder();
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const H = (k: Uint8Array, s: string) => hmac(sha256, k, enc.encode(s));

export type Keys = { ky: Uint8Array; lenh: string; bao: string };
export const derive = (kHex: string): Keys => {
  const k = unhex(kHex);
  return { ky: H(k, 'batpc1/ky'), lenh: 'x' + hex(H(k, 'batpc1/lenh')).slice(0, 40), bao: 'x' + hex(H(k, 'batpc1/bao')).slice(0, 40) };
};
export type Msg = { v: 1; t: string; id: string; ts: number; x: string; sig: string };
export const sign = (ky: Uint8Array, t: string, id: string, ts: number, x = ''): Msg => ({ v: 1, t, id, ts, x, sig: hex(H(ky, `1|${t}|${id}|${ts}|${x}`)) });
// So chữ ký thời gian cố định.
const same = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
// Tin báo lại từ 6s (kênh bao): pong, sent, err. Sai điều nào thì bỏ qua.
export function check(ky: Uint8Array, raw: string): Msg | null {
  let m: Msg;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || m.v !== 1 || !['pong', 'sent', 'err'].includes(m.t) || typeof m.id !== 'string' || !/^[0-9a-f]{16}$/.test(m.id)) return null;
  if (typeof m.ts !== 'number' || !Number.isInteger(m.ts) || typeof m.x !== 'string' || m.x.length > 200 || typeof m.sig !== 'string') return null;
  const now = Date.now() / 1000;
  if (m.ts < now - 300 || m.ts > now + 60) return null;
  return same(sign(ky, m.t, m.id, m.ts, m.x).sig, m.sig) ? m : null;
}
export const newId = () => hex(getRandomBytes(8));
export const nowS = () => Math.floor(Date.now() / 1000);

export const getK = () => SecureStore.getItemAsync(KK).catch(() => null);
// Khóa mới chỉ lưu khi người dùng báo đã quét xong, để lỡ bỏ ngang thì khóa cũ vẫn dùng được.
export const newK = () => hex(getRandomBytes(32));
export const saveK = (k: string) => SecureStore.setItemAsync(KK, k);
export const getMac = () => AsyncStorage.getItem(MAC).catch(() => null);
// PC đang nối được thì nhớ MAC card dây (tiendo trả trong /status qua đường hầm) để dùng lúc PC tắt.
export function keepMac(mac?: string) {
  if (mac && /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(mac)) AsyncStorage.setItem(MAC, mac.toUpperCase()).catch(() => {});
}
export const qrLink = (k: string, mac: string) => `xemtivi://batpc?v=1&k=${k}&mac=${mac.replace(/:/g, '').toUpperCase()}`;

export class NtfyBusy extends Error {}
export async function post(topic: string, m: Msg) {
  const r = await fetch(NTFY + topic, { method: 'POST', body: JSON.stringify(m) });
  if (r.status === 429) throw new NtfyBusy(r.headers.get('Retry-After') ?? '60');
  if (!r.ok) throw new Error(String(r.status));
}
// Nghe kênh bao từ bây giờ. Gọi onOpen khi đã nối (rồi mới gửi ping), trả hàm đóng.
export function listen(topic: string, ky: Uint8Array, onMsg: (m: Msg) => void, onOpen: () => void, onDown: () => void) {
  const ws = new WebSocket(`wss://ntfy.sh/${topic}/ws?since=${nowS()}`);
  ws.onmessage = (e) => {
    try {
      const ev = JSON.parse(String(e.data));
      if (ev.event === 'open') onOpen();
      else if (ev.event === 'message' && typeof ev.message === 'string') {
        const m = check(ky, ev.message);
        if (m) onMsg(m);
      }
    } catch {}
  };
  ws.onerror = () => onDown();
  ws.onclose = () => onDown();
  return () => {
    ws.onclose = null;
    ws.onerror = null;
    ws.close();
  };
}
