import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { build, LISTS } from './rules';

// Trạng thái Trình duyệt: tab, dấu trang, lịch sử, cài đặt, danh sách chặn.
// hold: tab chờ (4.3): đóng hết tab trong màn tab thì như Safari, lưới trống; tab trống này chỉ hiện khi bấm Xong.
export type Tab = { id: number; url: string; title: string; priv?: boolean; desk?: boolean; seen?: number; hold?: boolean };
export type Visit = { url: string; title: string; at: number };
export type Engine = 'google' | 'bing' | 'ddg' | 'coccoc';
export const ENGINES: [Engine, string, string][] = [
  ['google', 'Google', 'https://www.google.com/search?q='],
  ['bing', 'Bing', 'https://www.bing.com/search?q='],
  ['ddg', 'DuckDuckGo', 'https://duckduckgo.com/?q='],
  ['coccoc', 'Cốc Cốc', 'https://coccoc.com/search?query='],
];
export type BState = {
  tabs: Tab[];
  cur: number;
  marks: { url: string; title: string }[];
  // 4.4: Mục ưa thích do người dùng sửa (đổi tên, xóa, đưa lên đầu). Chưa sửa lần nào thì là dấu trang + trang mặc định.
  favs?: { url: string; title: string }[];
  hist: Visit[];
  lists: Record<string, boolean>;
  block: boolean;
  allow: string[]; // trang tắt chặn quảng cáo
  engine: Engine;
  popups: boolean; // chặn cửa sổ bật lên
  ext: 'ask' | 'open'; // link mở app khác
  zoom: number; // cỡ chữ trang, %
  zooms?: Record<string, number>; // 4.1: cỡ chữ riêng từng tên miền (nút aA), như Safari
  at: number;
  rules: number;
  err: string;
  safe?: boolean; // đã phải dựng lại gói bản an toàn
  tvHint?: boolean; // 4.1: đã hiện hướng dẫn vuốt mép trái giữ 1 giây về Tivi
  rv?: number; // phiên bản bộ luật riêng của app lúc dựng gói
  // 3.4: cài đặt thêm
  sugg: boolean; // gợi ý khi gõ
  newTab: 'fav' | 'home' | 'blank'; // tab mới mở ra gì
  restore: boolean; // mở lại Trình duyệt thì giữ các tab cũ
  autoClose: number; // tự đóng tab không xem sau N ngày (0 = không)
  live: number; // số tab giữ sống trong bộ nhớ
  autoplay: boolean; // cho trang tự phát video
  deskAll: boolean; // mọi trang dùng bản máy tính
  dlAsk: boolean; // hỏi trước khi tải
  dlDest: 'photos' | 'files'; // ảnh, video tải về lưu vào đâu
};
export const HOME = 'https://www.google.com/';
const KEY = 'trinh-duyet';
const DAYS = 3; // danh sách tự cập nhật sau mỗi 3 ngày, chạy nền
const MAX_HIST = 1500;
let s: BState = {
  tabs: [{ id: 1, url: HOME, title: 'Google' }],
  cur: 0,
  marks: [],
  hist: [],
  lists: Object.fromEntries(LISTS.map((l) => [l.id, l.on])),
  block: true,
  allow: [],
  engine: 'google',
  popups: true,
  ext: 'ask',
  zoom: 100,
  at: 0,
  rules: 0,
  err: '',
  sugg: true,
  newTab: 'fav',
  restore: true,
  autoClose: 0,
  live: 3,
  autoplay: false,
  deskAll: false,
  dlAsk: true,
  dlDest: 'photos',
};
const subs = new Set<() => void>();
export const bstate = () => s;
let saveT: ReturnType<typeof setTimeout> | null = null;
export function setB(p: Partial<BState>) {
  s = { ...s, ...p };
  subs.forEach((f) => f());
  // Ghi gộp sau 400 ms: lướt nhanh nhiều trang không ghi đĩa liên tục. Tab riêng tư không lưu lại.
  if (saveT) clearTimeout(saveT);
  saveT = setTimeout(() => {
    const { err, ...keep } = s;
    const tabs = keep.tabs.filter((t) => !t.priv);
    const cur = Math.max(0, tabs.indexOf(keep.tabs[keep.cur]));
    void AsyncStorage.setItem(KEY, JSON.stringify({ ...keep, tabs: tabs.length ? tabs : [{ id: 1, url: HOME, title: 'Google' }], cur })).catch(() => {});
  }, 400);
}
export const useB = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => s,
  );
export const loaded = AsyncStorage.getItem(KEY)
  .then((t) => {
    if (!t) return;
    const o = JSON.parse(t);
    s = { ...s, ...o, lists: { ...s.lists, ...(o.lists ?? {}) }, hist: o.hist ?? [], allow: o.allow ?? [], err: '' };
    if (!s.tabs?.length) s.tabs = [{ id: 1, url: HOME, title: 'Google' }];
    // 3.4: không giữ tab cũ, hoặc tự đóng tab lâu không xem.
    if (!s.restore) s.tabs = [{ id: 1, url: HOME, title: 'Google' }];
    else if (s.autoClose) {
      const old = Date.now() - s.autoClose * 864e5;
      const keep = s.tabs.filter((t) => (t.seen ?? Date.now()) >= old);
      s.tabs = keep.length ? keep : [{ id: 1, url: HOME, title: 'Google' }];
    }
    s.cur = Math.min(Math.max(0, s.cur), s.tabs.length - 1);
    subs.forEach((f) => f());
  })
  .catch(() => {});

export const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

// Lịch sử: trang mới lên đầu; vào lại trang vừa vào (trong 30 phút) thì chỉ sửa tên.
export function visit(url: string, title: string) {
  if (!/^https?:/.test(url)) return;
  const h = s.hist;
  const now = Date.now();
  if (h[0]?.url === url && now - h[0].at < 30 * 60e3) {
    if (title && title !== h[0].title) setB({ hist: [{ url, title, at: h[0].at }, ...h.slice(1)] });
    return;
  }
  setB({ hist: [{ url, title: title || hostOf(url), at: now }, ...h].slice(0, MAX_HIST) });
}
export const forget = (since: number) => setB({ hist: s.hist.filter((v) => v.at < since) });
export const forgetOne = (v: Visit) => setB({ hist: s.hist.filter((x) => x !== v) });
// Gợi ý khi gõ địa chỉ: dấu trang trước, rồi trang vào nhiều lần; mỗi trang một dòng.
export function suggest(q: string, n = 6) {
  const k = q.trim().toLowerCase();
  if (!k) return [];
  const seen = new Set<string>();
  const out: { url: string; title: string; mark: boolean }[] = [];
  const add = (url: string, title: string, mark: boolean) => {
    const key = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    if (seen.has(key) || out.length >= n) return;
    if (!key.toLowerCase().includes(k) && !title.toLowerCase().includes(k)) return;
    seen.add(key);
    out.push({ url, title, mark });
  };
  s.marks.forEach((m) => add(m.url, m.title, true));
  const freq = new Map<string, number>();
  s.hist.forEach((v) => freq.set(v.url, (freq.get(v.url) ?? 0) + 1));
  [...s.hist].sort((a, b) => (freq.get(b.url) ?? 0) - (freq.get(a.url) ?? 0) || b.at - a.at).forEach((v) => add(v.url, v.title, false));
  return out;
}

// Luật chặn: bản gốc (đổi từ danh sách) ở Documents/xt-base; bản iPhone nạp ở Documents/xt-block = bản gốc + ngoại lệ.
const dir = (name: string) => {
  const d = new Directory(Paths.document, name);
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
};
const jsonFiles = (name: string) =>
  dir(name)
    .list()
    .filter((f): f is File => f instanceof File && f.name.endsWith('.json'))
    .sort((a, b) => a.name.localeCompare(b.name));
export const hasRules = () => {
  try {
    return jsonFiles('xt-block').length > 0;
  } catch {
    return false;
  }
};
// 3.3: kết quả iPhone nạp từng gói (phần iOS ghi <gói>.status: "ok" hoặc "err <lỗi>"), xem scripts/patch-native.js.
export type Packs = { all: number; ok: number; bad: string[]; wait: number };
export function packs(): Packs {
  const r: Packs = { all: 0, ok: 0, bad: [], wait: 0 };
  try {
    const d = dir('xt-block');
    for (const f of jsonFiles('xt-block')) {
      r.all++;
      const st = new File(d, f.name.replace(/\.json$/, '.status'));
      const t = st.exists ? st.textSync() : '';
      if (t === 'ok') r.ok++;
      else if (t.startsWith('err')) r.bad.push(t.slice(4));
      else r.wait++;
    }
  } catch {}
  return r;
}
// Gói nào iPhone không biên dịch được thì dựng lại bản an toàn: chỉ giữ luật chặn theo tên miền (bỏ luật ẩn phần tử),
// lần sau mở Trình duyệt là có chặn lại. Trả về true nếu có dựng lại.
export function healPacks(): boolean {
  try {
    const d = dir('xt-block');
    const bad = jsonFiles('xt-block').filter((f) => {
      const st = new File(d, f.name.replace(/\.json$/, '.status'));
      return st.exists && st.textSync().startsWith('err');
    });
    if (!bad.length) return false;
    const base = jsonFiles('xt-base');
    const idx = new Set(bad.map((f) => Number(/-(\d+)\.json$/.exec(f.name)?.[1] ?? -1)));
    const fixed = base.map((f, i) => {
      const t = f.textSync();
      if (!idx.has(i)) return t;
      const safe = (JSON.parse(t) as { action: { type: string }; trigger: { 'url-filter': string } }[]).filter((r) => r.action.type === 'block' && r.trigger['url-filter'].startsWith('^[^:]+://'));
      const out = JSON.stringify(safe);
      f.write(out);
      return out;
    });
    writeBlock(fixed);
    setB({ safe: true, at: s.at });
    return true;
  } catch {
    return false;
  }
}

// Trang tắt chặn: thêm luật "bỏ qua các luật trước" cho trang đó vào cuối mỗi gói (iPhone xét từng gói riêng).
function writeBlock(packs?: string[]) {
  const base = packs ?? jsonFiles('xt-base').map((f) => f.textSync());
  if (!base.length) return;
  const allow = s.allow.length ? [{ trigger: { 'url-filter': '.*', 'if-domain': s.allow.map((d) => `*${d}`) }, action: { type: 'ignore-previous-rules' } }] : [];
  const d = dir('xt-block');
  const old = d.list();
  const tag = Date.now().toString(36);
  base.forEach((p, i) => {
    const f = new File(d, `ads-${tag}-${i}.json`);
    f.create({ overwrite: true });
    f.write(allow.length ? JSON.stringify([...(JSON.parse(p) as unknown[]), ...allow]) : p);
  });
  old.forEach((f) => {
    try {
      f.delete();
    } catch {}
  });
}
// Bật/tắt chặn cho một trang; tab đang mở nạp lại với bộ luật mới.
export function setAllow(host: string, off: boolean) {
  const allow = off ? [...new Set([...s.allow, host])] : s.allow.filter((h) => h !== host);
  s = { ...s, allow };
  try {
    writeBlock();
  } catch {}
  setB({ allow, at: Date.now() });
}

// Tăng số này khi đổi luật riêng của app (rules.ts) để máy dựng lại gói ngay lần mở sau, không chờ 3 ngày.
const RV = 36;
let busy: Promise<void> | null = null;
// Tải các danh sách đang bật từ kho gốc, đổi sang luật của iPhone, ghi bản gốc rồi bản nạp.
// Tên file đổi mỗi lần để iPhone biên dịch lại đúng bản mới; WebView mở sau đó mới dùng bản mới.
export function refresh(force = false): Promise<void> {
  if (busy) return busy;
  if (!force && hasRules() && s.rv === RV && Date.now() - s.at < DAYS * 864e5) return Promise.resolve();
  busy = (async () => {
    try {
      const on = LISTS.filter((l) => s.lists[l.id]);
      const texts = await Promise.all(
        on.map((l) =>
          fetch(l.url)
            .then((r) => (r.ok ? r.text() : ''))
            .catch(() => ''),
        ),
      );
      if (on.length && !texts.some(Boolean)) throw new Error('Không tải được danh sách chặn, sẽ thử lại sau');
      const built = build(texts.filter(Boolean));
      const packs = built.map((p) => JSON.stringify(p));
      dir('xt-base')
        .list()
        .forEach((f) => {
          try {
            f.delete();
          } catch {}
        });
      packs.forEach((p, i) => {
        const f = new File(dir('xt-base'), `base-${i}.json`);
        f.create({ overwrite: true });
        f.write(p);
      });
      writeBlock(packs);
      setB({ at: Date.now(), rules: built.reduce((n, p) => n + p.length, 0), err: '', safe: false, rv: RV });
    } catch (e) {
      setB({ err: e instanceof Error ? e.message : 'Lỗi tải danh sách' });
    } finally {
      busy = null;
    }
  })();
  return busy;
}

// 4.1: bậc cỡ chữ như Safari; mỗi tên miền nhớ mức riêng, chưa chỉnh thì theo Cỡ chữ mặc định.
export const ZOOMS = [50, 75, 85, 100, 115, 125, 150, 175, 200, 300];
export const zoomOf = (url: string) => {
  const st = bstate();
  return st.zooms?.[hostOf(url)] ?? st.zoom;
};
export function stepZoom(url: string, d: 1 | -1) {
  const h = hostOf(url);
  if (!h) return;
  const z = zoomOf(url);
  const i = ZOOMS.findIndex((x) => x >= z);
  const cur = i < 0 ? ZOOMS.length - 1 : ZOOMS[i] === z ? i : d > 0 ? i - 1 : i;
  const next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, cur + d))];
  setB({ zooms: { ...(bstate().zooms ?? {}), [h]: next } });
}
