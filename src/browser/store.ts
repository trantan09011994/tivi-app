import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { build, LISTS } from './rules';

// Trạng thái Trình duyệt: các tab, dấu trang, danh sách chặn đang bật, lần cập nhật danh sách.
export type Tab = { id: number; url: string; title: string };
export type BState = { tabs: Tab[]; cur: number; marks: { url: string; title: string }[]; lists: Record<string, boolean>; block: boolean; at: number; rules: number; err: string };
const HOME = 'https://www.google.com/';
const KEY = 'trinh-duyet';
const DAYS = 3; // danh sách tự cập nhật sau mỗi 3 ngày, chạy nền
let s: BState = { tabs: [{ id: 1, url: HOME, title: 'Google' }], cur: 0, marks: [], lists: Object.fromEntries(LISTS.map((l) => [l.id, l.on])), block: true, at: 0, rules: 0, err: '' };
const subs = new Set<() => void>();
export const bstate = () => s;
export function setB(p: Partial<BState>) {
  s = { ...s, ...p };
  subs.forEach((f) => f());
  const { err, ...keep } = s;
  void AsyncStorage.setItem(KEY, JSON.stringify(keep)).catch(() => {});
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
    s = { ...s, ...o, lists: { ...s.lists, ...(o.lists ?? {}) }, err: '' };
    if (!s.tabs?.length) s.tabs = [{ id: 1, url: HOME, title: 'Google' }];
    s.cur = Math.min(s.cur, s.tabs.length - 1);
    subs.forEach((f) => f());
  })
  .catch(() => {});

const dir = () => {
  const d = new Directory(Paths.document, 'xt-block');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
};
export const hasRules = () => {
  try {
    return dir().list().some((f) => f.name.endsWith('.json'));
  } catch {
    return false;
  }
};

let busy: Promise<void> | null = null;
// Tải các danh sách đang bật từ kho gốc, đổi sang luật của iPhone, ghi file mới rồi xóa file cũ.
// Tên file đổi mỗi lần (theo giờ) để iPhone biên dịch lại đúng bản mới; WebView mở sau đó mới dùng bản mới.
export function refresh(force = false): Promise<void> {
  if (busy) return busy;
  if (!force && hasRules() && Date.now() - s.at < DAYS * 864e5) return Promise.resolve();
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
      const packs = build(texts.filter(Boolean));
      const d = dir();
      const old = d.list();
      const tag = Date.now().toString(36);
      packs.forEach((p, i) => {
        const f = new File(d, `ads-${tag}-${i}.json`);
        f.create({ overwrite: true });
        f.write(JSON.stringify(p));
      });
      old.forEach((f) => {
        try {
          f.delete();
        } catch {}
      });
      setB({ at: Date.now(), rules: packs.reduce((n, p) => n + p.length, 0), err: '' });
    } catch (e) {
      setB({ err: e instanceof Error ? e.message : 'Lỗi tải danh sách' });
    } finally {
      busy = null;
    }
  })();
  return busy;
}
