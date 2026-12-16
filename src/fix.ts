import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { forget, getSources, master, req } from './api';
import { Channel, CHANNELS, hasStream } from './channels';

// Kiểm tra và sửa link bằng một nút trong Cài đặt.
// - Bảng sửa link chung để trong kho của app (channels.json): đài đổi link thì chỉ cần sửa file đó, không phải build lại app.
// - Kênh nào không phát được thì app tự dò lại: xin link mới từ nguồn của đài (VTVgo, trang HTV),
//   thử lại link gốc trong app, rồi tìm link phát công khai ghi trong trang chính thức của đài.
// Không dùng link có khoá hay chữ ký, không giả mạo gì.
const REMOTE = 'https://raw.githubusercontent.com/trantan09011994/tivi-app/main/channels.json';
const KEY = 'sua-link';
type Fix = Partial<Pick<Channel, 'hd' | 'page' | 'vtvgo'>>;
const FIELDS = ['hd', 'page', 'vtvgo'] as const;
const BASE: Record<string, Fix> = Object.fromEntries(CHANNELS.map((c) => [c.id, { hd: c.hd, page: c.page, vtvgo: c.vtvgo }]));

const okUrl = (u: unknown): u is string => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) && u.length < 600;
// Link có khoá, chữ ký hay hạn dùng thì không lấy.
const signed = (u: string) => /[?&](token|sig|signature|expires?|e|t|st|md5|hash|hdnts|key|auth)=|drm|\/[0-9a-f]{32,}\//i.test(u);

let saved: Record<string, Fix> = {};
function apply(id: string, f: Fix) {
  const c = CHANNELS.find((x) => x.id === id);
  if (!c) return;
  for (const k of FIELDS) {
    const v = f[k];
    if (v === undefined) continue;
    // Mã VTVgo: số ("89") hoặc tên kênh chủ đề ("vtvgo-fast-vui-ve").
    if (k === 'vtvgo' ? typeof v === 'string' && /^[\w-]{1,40}$/.test(v) : okUrl(v)) (c as any)[k] = v;
  }
  forget(id);
}
function setFix(id: string, f: Fix | null) {
  if (f) saved[id] = { ...saved[id], ...f };
  else delete saved[id];
  if (f) apply(id, f);
  else {
    // Về link gốc của app.
    const c = CHANNELS.find((x) => x.id === id);
    if (c) for (const k of FIELDS) (c as any)[k] = BASE[id][k];
    forget(id);
  }
  AsyncStorage.setItem(KEY, JSON.stringify(saved)).catch(() => {});
}

// Mở app: dùng ngay các link đã sửa lần trước; mỗi ngày một lần tự lấy bảng sửa link mới.
export async function loadFixes() {
  try {
    saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') ?? {};
    for (const [id, f] of Object.entries(saved)) apply(id, f);
  } catch {}
  const last = +((await AsyncStorage.getItem(KEY + '-at').catch(() => null)) ?? 0);
  if (Date.now() - last > 864e5) void pull().catch(() => {});
}
let pulledAt = 0;
async function pull() {
  const r = await req(`${REMOTE}?t=${Math.floor(Date.now() / 6e5)}`, {}, 8000);
  pulledAt = Date.now();
  const fix = JSON.parse(r.text)?.fix ?? {};
  let n = 0;
  for (const [id, f] of Object.entries(fix)) {
    if (!BASE[id] || typeof f !== 'object' || !f) continue;
    const clean: Fix = {};
    for (const k of FIELDS) if ((f as any)[k] !== undefined) (clean as any)[k] = (f as any)[k];
    setFix(id, clean);
    n++;
  }
  AsyncStorage.setItem(KEY + '-at', String(Date.now())).catch(() => {});
  return n;
}

// Tìm link phát công khai (.m3u8) ghi trong trang chính thức của đài.
// Trang thường có link của nhiều kênh (kênh 1, kênh 2, radio): chỉ lấy link giống link cũ của chính kênh này nhất.
const COMMON = new Set(['playlist', 'm3u8', 'index', 'master', 'live', 'hls', 'source', 'chunklist', 'stream', 'tv', 'https', 'smil']);
const words = (u: string) => (u.split('?')[0].split('/').slice(3).join('/').toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !COMMON.has(w));
export function bestLink(base: string, found: string[]) {
  const want = new Set(words(base));
  const score = (u: string) => words(u).filter((w) => want.has(w)).length + (words(u).join('/') === [...want].join('/') ? 0.5 : 0);
  const list = found.map((u) => [u, score(u)] as const).sort((x, y) => y[1] - x[1]);
  // Không có chữ riêng nào trùng, hay hai link giống ngang nhau thì không đoán.
  if (!list.length || list[0][1] < 1 || (list[1] && list[1][1] === list[0][1])) return null;
  return list[0][0];
}
export const linksIn = (html: string) =>
  [...new Set([...html.replace(/\\\//g, '/').matchAll(/https:\/\/[^\s"'<>()\\]+?\.m3u8[^\s"'<>()\\]*/g)].map((m) => {
    const u = m[0].replace(/&amp;/g, '&');
    return u.includes('?') ? u : u.split('&')[0]; // "...m3u8&i=logo.png" là tham số của trình phát trên trang
  }))].filter((u) => !signed(u));
async function fromSite(c: Channel) {
  const base = BASE[c.id].hd ?? c.hd;
  // Kênh HTV đã đọc link trong trang của đài mỗi lần mở (xem `fromPage` trong api.ts), link đó có hạn nên không lưu.
  if (!base || c.page || /vtvgo\.vn|thvli\.vn|angiangtv\.vn/.test(c.web)) return null;
  const r = await req(c.web, {}, 8000).catch(() => null);
  const u = r && bestLink(base, linksIn(r.text));
  if (!u) return null;
  return (await master(u).then(() => true, () => false)) ? u : null;
}

// cho: chờ · do: đang dò · ok: tốt · sua: đã sửa · trang: luồng hỏng, xem được bằng trang đài · loi: chưa xem được
export type Mark = 'cho' | 'do' | 'ok' | 'sua' | 'trang' | 'loi';
type State = { run: boolean; done: number; at: number; marks: Record<string, Mark>; how: Record<string, string>; note: string };
let state: State = { run: false, done: 0, at: 0, marks: {}, how: {}, note: '' };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => {
  state = { ...state, ...s };
  subs.forEach((f) => f());
};
export const useCheck = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => state);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Phát được thật: xin link mới, đọc danh sách phát của từng mức hình (cao trước, rồi thấp dần) tới khi
// gặp một danh sách có đoạn hình và không khoá. Chỉ vài KB mỗi lần, không tải hình.
async function works(c: Channel) {
  const list = (await getSources(c, true).catch(() => [])).filter((s) => s.kind === 'hls');
  for (const s of list) {
    const tries = s.v?.length ? [...s.v].sort((a, b) => b.h - a.h).map((v) => v.url) : [s.url];
    for (const u of tries.slice(0, 3)) {
      const t = await req(u, {}, 7000).then((r) => r.text, () => '');
      if (t.includes('#EXTINF') && !/#EXT-X-KEY:(?!METHOD=NONE)/.test(t)) return true;
    }
  }
  return false;
}
// Thử vài lần, giãn cách: máy chủ đài hay chập chờn vài giây.
async function plays(c: Channel, times = 3) {
  for (let i = 0; i < times; i++) {
    if (i) await sleep(i === 1 ? 2500 : 6000);
    if (await works(c)) return true;
  }
  return false;
}
// Còn mạng không: hỏi thử hai máy chủ khác nhau, một cái trả lời là còn mạng.
const reach = (u: string) => req(u, {}, 5000).then(() => true, (e) => /HTTP/.test(String(e))); // máy chủ trả lời (kể cả báo lỗi) là còn mạng
const online = () => new Promise<boolean>((done) => {
  let left = 2;
  for (const u of ['https://api.vtvdigital.org', REMOTE]) reach(u).then((ok) => (ok ? done(true) : --left || done(false)));
});
class Offline extends Error {}

// Cố sửa một kênh, theo thứ tự:
//  1. xin link mới từ nguồn chính thức (VTVgo, trang HTV, đài tỉnh), thử mọi máy chủ, mọi mức hình, 3 lần giãn cách;
//  2. tải bảng sửa link chung mới nhất trong kho của app;
//  3. đang dùng link đã sửa trước đây mà hỏng: về link gốc của app;
//  4. tìm link phát công khai trên trang chính thức của đài;
//  5. vẫn hỏng mà đài có trang xem riêng: báo xem bằng trang đài (chọn trong Nguồn).
// Trả về kết quả và cách sửa để báo cho người xem.
async function one(c: Channel, quick = false): Promise<[Mark, string]> {
  // Kênh chỉ xem bằng trang đài: trang mở được là được.
  if (!hasStream(c)) {
    if (await req(c.web, {}, 9000).then(() => true, () => false)) return ['ok', 'Trang đài mở được'];
    if (!(await online())) throw new Offline();
    return ['loi', 'Trang của đài không mở được'];
  }
  if (await plays(c, quick ? 1 : 3)) return ['ok', ''];
  // Mất mạng thì không kết luận gì, càng không bỏ link đang dùng.
  if (!(await online())) throw new Offline();
  const had = saved[c.id];
  if (Date.now() - pulledAt > 10 * 60e3) {
    const before = JSON.stringify(saved[c.id] ?? null);
    await pull().catch(() => -1);
    if (JSON.stringify(saved[c.id] ?? null) !== before && (await plays(c, 2))) return ['sua', 'Lấy link mới từ bảng sửa link chung'];
  }
  if (saved[c.id]) {
    const now = saved[c.id];
    setFix(c.id, null);
    if (await plays(c, 2)) return ['sua', 'Bỏ link sửa cũ đã hỏng, về link gốc'];
    setFix(c.id, now);
  }
  const u = await fromSite(c);
  if (u && u !== c.hd) {
    const now = saved[c.id];
    setFix(c.id, { hd: u });
    if (await plays(c, 2)) return ['sua', 'Tìm được link mới trên trang của đài'];
    setFix(c.id, null);
    if (now) setFix(c.id, now);
  }
  if (had && !saved[c.id]) setFix(c.id, had); // không sửa được thì giữ nguyên như trước khi dò
  // Kênh có trang xem riêng của đài (không phải VTVgo): vẫn xem được bằng trang đài.
  if (!/vtvgo\.vn/.test(c.web) && (await req(c.web, {}, 9000).then(() => true, () => false))) return ['trang', 'Luồng của đài đang hỏng, chọn "Trang đài" trong Nguồn để xem'];
  return ['loi', 'Nguồn chính thức của đài đang không phát'];
}

// Đang xem mà mọi nguồn đều hỏng: âm thầm cố sửa trước khi báo lỗi. Trả về true nếu đã sửa được.
const healing = new Map<string, Promise<boolean>>();
export function heal(c: Channel) {
  let p = healing.get(c.id);
  if (!p) {
    p = one(c, true).then(([m]) => m === 'sua', () => false).finally(() => setTimeout(() => healing.delete(c.id), 60e3));
    healing.set(c.id, p);
  }
  return p;
}

let stop = false;
export const stopCheck = () => void (stop = true);

// Dò tất cả kênh, 4 kênh một lúc. Chỉ xin link và đọc danh sách phát (vài KB mỗi kênh), không tải hình,
// nên kênh đang xem và bản đang ghi không bị ảnh hưởng.
export async function checkAll(list: Channel[] = CHANNELS) {
  if (state.run) return;
  stop = false;
  set({ run: true, done: 0, how: {}, marks: Object.fromEntries(list.map((c) => [c.id, 'cho' as Mark])), note: 'Đang lấy bảng sửa link mới…' });
  if (!(await online())) return set({ run: false, note: 'Không có mạng nên chưa dò được. Có mạng lại thì bấm dò lại.' });
  const n = await pull().catch(() => -1);
  set({ note: n < 0 ? 'Không tải được bảng sửa link chung, app tự dò từng kênh.' : n ? `Đã cập nhật ${n} link từ bảng sửa link chung.` : '' });
  const todo = [...list];
  let why = '';
  const work = async () => {
    for (let c = todo.shift(); c && !stop; c = todo.shift()) {
      set({ marks: { ...state.marks, [c.id]: 'do' } });
      try {
        const [m, how] = await one(c);
        set({ marks: { ...state.marks, [c.id]: m }, how: { ...state.how, [c.id]: how }, done: state.done + 1 });
      } catch (e) {
        set({ marks: { ...state.marks, [c.id]: 'cho' } });
        if (e instanceof Offline) {
          why = 'Mất mạng giữa chừng nên đã dừng. Link đang dùng giữ nguyên.';
          stop = true;
        } else set({ marks: { ...state.marks, [c.id]: 'loi' }, how: { ...state.how, [c.id]: 'Lỗi khi dò' }, done: state.done + 1 });
      }
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  if (stop && !why) why = 'Đã dừng. Các kênh chưa dò giữ nguyên.';
  set({ run: false, at: Date.now(), note: why || state.note });
}
