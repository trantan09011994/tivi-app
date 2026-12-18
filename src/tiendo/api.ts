import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

// Tiến độ phim: PC (E:\5 Github\tiendo\tiendo.py) đẩy status.json + ảnh lên kho GitHub riêng tư,
// nhánh `data`. App đọc bằng mã GitHub của anh (lưu trong Keychain), ghi lệnh vào nhánh `lenh`.
export type Step = { n: number; name: string; sub: string; state: 'done' | 'doing' | 'todo'; start: string; end: string; min: string; note: string };
export type Gate = { id: 'A' | 'B' | 'C'; after: number; state: 'chua' | 'cho' | 'duyet' | 'sua'; text: string; images: string[]; since: string; answer: { note?: string; ok?: boolean; from?: string } };
export type Film = {
  id: string;
  steps: Step[];
  gates: Gate[];
  updated: number;
  started: number;
  images: { f: string; name: string; at: number }[];
  logs: { name: string; at: number; lines: string[] }[];
  docs: { name: string; text: string }[];
};
export type Status = {
  v: number;
  at: number;
  pc: { gpu?: { name: string; use: number; mem: number; memTotal: number; temp: number }; blender?: number; ffmpeg?: number; diskFreeGB?: number };
  screen?: string;
  screenAt: number;
  live: boolean;
  films: Film[];
  events: { at: number; text: string }[];
};

const TOKEN = 'tiendo-token';
const REPO = 'tiendo:repo';
export const DEF_REPO = 'trantan09011994/phim-tiendo';

export const getToken = () => SecureStore.getItemAsync(TOKEN).catch(() => null);
export const setToken = (t: string) => (t ? SecureStore.setItemAsync(TOKEN, t.trim()) : SecureStore.deleteItemAsync(TOKEN));
export const getRepo = async () => (await AsyncStorage.getItem(REPO).catch(() => null)) || DEF_REPO;
export const setRepo = (r: string) => AsyncStorage.setItem(REPO, r.trim() || DEF_REPO);
export const CACHE = 'tiendo:last';

const api = (repo: string, path: string) => `https://api.github.com/repos/${repo}/contents/${path}`;
export const headers = (token: string) => ({ Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw', 'X-GitHub-Api-Version': '2022-11-28' });
// Ảnh: tên theo nội dung (img/<hash>.jpg) nên nhớ đệm theo URL là đúng.
export const imgSource = (repo: string, token: string, f: string) => ({ uri: `${api(repo, f)}?ref=data`, headers: headers(token) });

function why(code: number) {
  if (code === 401) return 'Mã GitHub sai hoặc đã hết hạn. Vào Cài đặt dán mã mới.';
  if (code === 403) return 'Mã GitHub không đủ quyền (cần Contents: Read and write cho kho phim-tiendo).';
  if (code === 404) return 'Chưa thấy dữ liệu. Kiểm tra tên kho, và PC đã chạy tiendo.py chưa.';
  return `GitHub báo lỗi ${code}.`;
}

export async function loadStatus(repo: string, token: string): Promise<Status> {
  const r = await fetch(`${api(repo, 'status.json')}?ref=data&t=${Date.now()}`, { headers: { ...headers(token), 'Cache-Control': 'no-cache' } });
  if (!r.ok) throw new Error(why(r.status));
  return (await r.json()) as Status;
}

// UTF-8 -> base64 (Contents API cần base64).
function b64(s: string) {
  const bytes: number[] = [];
  for (const ch of s) {
    let c = ch.codePointAt(0)!;
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | (b << 8) | c;
    out += A[(n >> 18) & 63] + A[(n >> 12) & 63] + (i + 1 < bytes.length ? A[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? A[n & 63] : '=');
  }
  return out;
}

// Gửi lệnh cho PC: mỗi lệnh một file mới trong nhánh `lenh` (không cần sha, không đụng nhau).
export async function send(repo: string, token: string, cmd: Record<string, unknown>) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const body = JSON.stringify({ ...cmd, at: new Date().toISOString() });
  const r = await fetch(api(repo, `lenh/${id}.json`), {
    method: 'PUT',
    headers: { ...headers(token), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `${cmd.type} ${cmd.film ?? ''} ${cmd.gate ?? ''}`.trim(), content: b64(body), branch: 'lenh' }),
  });
  if (!r.ok) throw new Error(why(r.status));
}
