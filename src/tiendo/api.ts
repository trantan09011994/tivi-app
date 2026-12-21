import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';

// Tiến độ phim: PC (E:\5 Github\tiendo\tiendo.py) đẩy status.json + ảnh thu nhỏ + video 720p lên kho GitHub riêng tư
// (nhánh `data`), và chạy một máy chủ nhỏ ra ngoài qua đường hầm Cloudflare (địa chỉ + khóa nằm trong status.json).
// 4.4.6: app ưu tiên đi thẳng tới PC (file gốc nguyên vẹn, video gốc, chat nhanh); PC không tới được thì đọc GitHub.
export type Pic = { f: string; p?: string; name: string; at: number };
export type Step = { n: number; name: string; sub: string; state: 'done' | 'doing' | 'todo'; start: string; end: string; min: string; note: string };
// khung hình đã render của một cảnh: k/n khung, ink = đã lên viền đen, v = lượt render
export type Hinh = { s: number; k: number; n: number; ink: boolean; v: number };
// bước đang chạy (PC tính lúc app hỏi). scene đếm từ 0. errs.fixed: 0 = chưa sửa, giờ = đã sửa, null = lỗi lệnh (không biết)
export type Run = {
  step: number; since: number; prev: number; idle: boolean; last: number; now: number;
  job: { kind: string; text: string; start: number; total: number; done: number[]; err: number[]; doing: { s: number; k: number; n: number }[]; frac?: number; eta?: number } | null;
  list: { s: string; t: string }[]; listAt: number;
  acts: { at: number; k: string; t: string }[];
  errs: { at: number; text: string; scene: number | null; fixed: number | null }[];
};
// bộ gợi ý chủ đề: pick = mã phim anh chọn, other = anh muốn chủ đề khác, closed = có bộ mới hơn, got = lúc Claude trên PC đọc lệnh
export type TopicSet = {
  id: string; at: number; title: string; items: { film: string; name: string; text: string; best?: boolean; idea?: string }[];
  pick?: string; other?: string; note?: string; pickAt?: number; got?: number; closed?: number; from?: string;
};
export type Idea = { id: string; at: number; text: string; state: 'nghi' | 'xong' | 'loi'; err?: string }; // ý anh gõ, PC đang nghĩ gợi ý
export type Gate = { id: 'A' | 'B' | 'C' | 'D'; after: number; videos?: Video[]; state: 'chua' | 'cho' | 'duyet' | 'sua'; text: string; images: (Pic | string)[]; since: string; answer: { note?: string; ok?: boolean; from?: string }; tuLuc?: number; giu?: boolean }; // tuLuc = lúc PC tự duyệt, giu = anh bấm đợi
export type TuDuyetCfg = { on: boolean; phut: number; cong: Gate['id'][] };
export type Video = { name: string; p: string; at: number; size: number; f: string | null };
export type Msg = { id: string; at: number; from: 'anh' | 'claude'; text: string; imgs: Pic[] };
// 4.6.0: giờ render từng cảnh; dung = số giây dựng cảnh trước khung đầu, con = số giây ước còn lại
export type Bang = { kind: string; text: string; at: number; rows: { s: number; st: 'xong' | 'chay' | 'loi' | 'doi'; k: number; n: number; giay: number; dung?: number; con?: number }[] };
// 4.6.0: phim đang chờ gì: uu = nhường phim được ưu tiên, card = chờ card đồ họa phim khác đang dùng; den = giờ phim kia render xong
export type Doi = { ly: 'uu' | 'card'; film: string; text: string; den: number; tu: number };
export type Film = {
  title?: string;
  redo?: boolean;
  history?: { gate: string; ok: boolean; note: string; at: number; text: string; from?: string }[];
  script?: { name: string; at: number; text: string } | null;
  id: string;
  steps: Step[];
  gates: Gate[];
  updated: number;
  started: number;
  images: Pic[];
  logs: { name: string; at: number; lines: string[] }[];
  docs: { name: string; text: string }[];
  videos?: Video[];
  chat?: Msg[];
  eta?: { at: number; min: number } | null;
  run?: Run | null;
  hinh?: Hinh[];
  bang?: Bang | null;
  doi?: Doi | null;
  giu?: string[]; // phim này đang được ưu tiên nên các phim kia bị giữ lại
  dk?: { dung: boolean; uu: boolean; cho: string; sat?: boolean }; // tạm dừng, ưu tiên, đang nhường phim nào
  nhac?: { cho: string; bam: number; toi: number }; // 4.6.3: việc kế phiên ghi, lúc bấm Nhắc làm, lúc lời nhắc tới phiên
  claude?: { s: 'lam' | 'cho' | 'nghi' | 'tat' | ''; last: number };
};
export type Status = {
  v: number;
  at: number;
  local?: boolean;
  pc: { gpu?: { name: string; use: number; mem: number; memTotal: number; temp: number }; blender?: number; ffmpeg?: number; diskFreeGB?: number; cpu?: number; ram?: [number, number]; url?: string | null; key?: string; zip?: string | null };
  screen?: string;
  screenAt: number;
  live: boolean;
  films: Film[];
  topics?: TopicSet[];
  idea?: Idea | null;
  hang?: { n: number; items: { film: string; name: string; text: string; note?: string; at: number }[] }; // hàng chờ chủ đề
  // PC tự mở Claude khi lệnh không ai nhận (mức nhẹ: nghiên cứu + kịch bản, dừng ở cổng A)
  tuDuyet?: TuDuyetCfg; // duyệt tự động
  tu?: { on: boolean; films: Record<string, { s: 'chay' | 'cho' | 'duyet' | 'loi' | 'dung'; start: number; err: string; got: boolean }> };
  events: { at: number; text: string }[];
};

const TOKEN = 'tiendo-token';
const REPO = 'tiendo:repo';
// bấm vào thông báo: xemtivi://tiendo?film=<mã phim> mở đúng phim đó
let wantFilm = '';
const wantSubs = new Set<() => void>();
export function filmLink(u?: string | null) {
  const m = u?.match(/^xemtivi:\/\/tiendo\/?(?:\?film=([a-z0-9_-]{1,40}))?$/i);
  if (!m) return false;
  wantFilm = m[1] ?? '';
  wantSubs.forEach((f) => f());
  return true;
}
export const takeFilm = () => { const f = wantFilm; wantFilm = ''; return f; };
export const onFilmLink = (f: () => void) => (wantSubs.add(f), () => void wantSubs.delete(f));

export const DEF_REPO = 'trantan09011994/phim-tiendo';

export const getToken = () => SecureStore.getItemAsync(TOKEN).catch(() => null);
export const setToken = (t: string) => (t ? SecureStore.setItemAsync(TOKEN, t.trim()) : SecureStore.deleteItemAsync(TOKEN));
export const getRepo = async () => (await AsyncStorage.getItem(REPO).catch(() => null)) || DEF_REPO;
export const setRepo = (r: string) => AsyncStorage.setItem(REPO, r.trim() || DEF_REPO);
export const CACHE = 'tiendo:last';

const api = (repo: string, path: string) => `https://api.github.com/repos/${repo}/contents/${path}`;
export const headers = (token: string) => ({ Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw', 'X-GitHub-Api-Version': '2022-11-28' });

// Kết nối hiện tại: `pc` có khi gần nhất đi thẳng tới PC được.
export type Conn = { repo: string; token: string; pc: { url: string; key: string } | null; light?: boolean };

const pathOf = (x: Pic | string) => (typeof x === 'string' ? { f: x } : x);
// Nguồn ảnh: file gốc từ PC nếu tới được, không thì ảnh thu nhỏ trên GitHub (tên theo nội dung nên nhớ đệm đúng).
export function picSource(c: Conn, x: Pic | string, thumb = false) {
  const it = pathOf(x) as Pic;
  if (/^https?:/.test(it.f)) return { uri: it.f };
  if (c.pc && thumb && it.f) return screenSource(c, it.f); // ảnh nhỏ lấy thẳng từ PC, khỏi chờ đẩy lên GitHub
  if (c.pc && it.p && !thumb) return { uri: `${c.pc.url}/f?p=${encodeURIComponent(it.p)}&k=${encodeURIComponent(c.pc.key)}` };
  return { uri: `${api(c.repo, it.f)}?ref=data`, headers: headers(c.token) };
}
export const screenSource = (c: Conn, f: string) =>
  c.pc ? { uri: `${c.pc.url}/k?p=${encodeURIComponent(f)}&k=${encodeURIComponent(c.pc.key)}` } : { uri: `${api(c.repo, f)}?ref=data`, headers: headers(c.token) };
// Video: bản gốc từ PC; không tới được PC thì bản nén 720p trên GitHub (nếu đã nén xong).
export function videoSource(c: Conn, v: Video): { uri: string; headers?: Record<string, string>; orig: boolean } | null {
  if (/^https?:/.test(v.p)) return { uri: v.p, orig: true }; // video trong Luồng chat: lấy thẳng từ PC
  // Cài đặt "bản nhẹ" (luôn, hoặc khi đang dùng 4G): ưu tiên bản 720p nếu đã nén xong
  if (c.light && v.f) return { uri: `${api(c.repo, v.f)}?ref=data`, headers: headers(c.token), orig: false };
  if (c.pc) return { uri: `${c.pc.url}/f?p=${encodeURIComponent(v.p)}&k=${encodeURIComponent(c.pc.key)}`, orig: true };
  if (v.f) return { uri: `${api(c.repo, v.f)}?ref=data`, headers: headers(c.token), orig: false };
  return null;
}

function why(code: number) {
  if (code === 401) return 'Mã GitHub sai hoặc đã hết hạn. Vào Cài đặt dán mã mới.';
  if (code === 403) return 'Mã GitHub không đủ quyền (cần Contents: Read and write cho kho phim-tiendo).';
  if (code === 404) return 'Chưa thấy dữ liệu. Kiểm tra tên kho, và PC đã chạy tiendo.py chưa.';
  return `GitHub báo lỗi ${code}.`;
}

async function timed(url: string, init: RequestInit, ms: number) {
  const ab = new AbortController();
  const t = setTimeout(() => ab.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ab.signal });
  } finally {
    clearTimeout(t);
  }
}

async function fromGithub(repo: string, token: string): Promise<Status> {
  const r = await fetch(`${api(repo, 'status.json')}?ref=data&t=${Date.now()}`, { headers: { ...headers(token), 'Cache-Control': 'no-cache' } });
  if (!r.ok) throw new Error(why(r.status));
  return (await r.json()) as Status;
}

// Đọc trạng thái: thử PC trước (địa chỉ + khóa nhớ từ lần trước), hỏng thì GitHub, rồi thử lại PC theo địa chỉ mới nhất.
let known: { url: string; key: string } | null = null;
export async function loadStatus(repo: string, token: string): Promise<{ s: Status; c: Conn }> {
  const direct = async (pc: { url: string; key: string }) => {
    const r = await timed(`${pc.url}/status`, { headers: { 'X-Key': pc.key, 'Cache-Control': 'no-cache' } }, 4000);
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as Status;
  };
  if (known) {
    try {
      const s = await direct(known);
      return { s, c: { repo, token, pc: known } };
    } catch {}
  }
  const s = await fromGithub(repo, token);
  const pc = s.pc.url && s.pc.key ? { url: s.pc.url.replace(/\/$/, ''), key: s.pc.key } : null;
  if (pc && (pc.url !== known?.url || pc.key !== known?.key)) {
    try {
      const d = await direct(pc);
      known = pc;
      return { s: d, c: { repo, token, pc } };
    } catch {}
  }
  known = null;
  return { s, c: { repo, token, pc: null } };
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

// Gửi lệnh cho PC: đi thẳng nếu tới được, không thì ghi một file mới vào nhánh `lenh` của kho (PC lấy về mỗi 10 giây).
// Trả về 'pc' hoặc 'github' để báo anh biết lệnh đi đường nào.
export async function send(c: Conn, cmd: Record<string, unknown>): Promise<'pc' | 'github'> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const body = JSON.stringify({ ...cmd, id, at: new Date().toISOString() });
  if (c.pc) {
    try {
      const r = await timed(`${c.pc.url}/lenh`, { method: 'POST', headers: { 'X-Key': c.pc.key, 'Content-Type': 'application/json' }, body }, 30000);
      if (r.ok) return 'pc';
    } catch {}
  }
  const r = await fetch(api(c.repo, `lenh/${id}.json`), {
    method: 'PUT',
    headers: { ...headers(c.token), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `${cmd.type} ${cmd.film ?? ''} ${cmd.gate ?? ''}`.trim(), content: b64(body), branch: 'lenh' }),
  });
  if (!r.ok) throw new Error(why(r.status));
  return 'github';
}

// ---------- Cài đặt (4.4.7) ----------
export type Prefs = {
  model: string; // mô hình mặc định cho Chat dự án ('' = theo PC)
  proj: string; // mở app lên là vào: '' = Chung, '__last' = mục mở gần nhất, hoặc tên dự án
  lastProj: string;
  font: 'nho' | 'vua' | 'lon' | 'rlon';
  fontPx?: number; // 4.5.4: cỡ chữ cụ thể 12–26 (cỡ chữ chính); có thì thay cho font
  video: 'goc' | 'nhe4g' | 'nhe';
  autoSave: boolean;
  rung: boolean; // rung khi có việc mới lúc app đang mở
  savedVids: string[];
  cat: string[]; // 4.6.2: phim đã xong mà anh cất vào mục "Phim đã xong"
  screen: 'live' | '1m' | 'off';
  chatUrl?: string; // 4.7.1: trang claude.ai mở lần cuối trong thẻ Chat
  tab: 'phim' | 'chat'; // thẻ đang mở (nhớ lần trước; menu giữ biểu tượng "Claude" mở thẳng thẻ chat)
};
const PREFS = 'tiendo:prefs';
export const DEF_PREFS: Prefs = { model: '', proj: '', lastProj: '', font: 'vua', video: 'goc', autoSave: false, rung: true, savedVids: [], cat: [], screen: 'live', tab: 'chat' };
let prefs: Prefs = DEF_PREFS;
const subs = new Set<(p: Prefs) => void>();
AsyncStorage.getItem(PREFS)
  .then((t) => t && ((prefs = { ...DEF_PREFS, ...JSON.parse(t) }), subs.forEach((f) => f(prefs))))
  .catch(() => {});
export const getPrefs = () => prefs;
export function setPrefs(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p };
  subs.forEach((f) => f(prefs));
  AsyncStorage.setItem(PREFS, JSON.stringify(prefs)).catch(() => {});
}
export function usePrefs() {
  const [p, set] = useState(prefs);
  useEffect(() => {
    subs.add(set);
    set(prefs);
    return () => void subs.delete(set);
  }, []);
  return p;
}
export const FONT = { nho: 14, vua: 16, lon: 18.5, rlon: 21 } as const;

// Kiểm tra kết nối: thời gian tới PC (đường hầm) và tới GitHub.
export async function checkConn(repo: string, token: string, pc: Conn['pc']) {
  const time = async (f: () => Promise<Response>) => {
    const t = Date.now();
    try {
      const r = await f();
      return r.ok ? Date.now() - t : -r.status;
    } catch {
      return null;
    }
  };
  const ctl = () => {
    const c = new AbortController();
    setTimeout(() => c.abort(), 8000);
    return c.signal;
  };
  const [p, g, info] = await Promise.all([
    pc ? time(() => fetch(`${pc.url}/status`, { headers: { 'X-Key': pc.key, 'Cache-Control': 'no-cache' }, signal: ctl() })) : Promise.resolve(null),
    time(() => fetch(`https://api.github.com/repos/${repo}`, { headers: { Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' }, signal: ctl() })),
    fetch(`https://api.github.com/repos/${repo}`, { headers: { Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' } })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null) as Promise<{ size?: number } | null>,
  ]);
  return { pc: p, github: g, sizeMB: info?.size != null ? info.size / 1024 : null };
}
