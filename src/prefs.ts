import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Channel, CHANNELS, GROUPS, tv360Url } from './channels';

// Lựa chọn của người xem, nhớ lại giữa các lần mở app.
export type Prefs = {
  groups: string[]; // thứ tự các nhóm đài
  order: string[]; // thứ tự đài địa phương
  hidden: string[]; // đài địa phương đã xóa khỏi danh sách
  view: 0 | 1080 | 720; // chất lượng khi xem, 0 là tự động
  skip: boolean; // tự bấm nút Bỏ qua của quảng cáo
  rec: 0 | 720 | 480; // chất lượng ghi, 0 là mức cao nhất của đài
  end: 'het' | 'dung'; // bấm Ghi là ghi luôn: hết chương trình (kênh chưa có lịch thì đến khi dừng) hay đến khi bấm dừng
  album: string;
  vtv: 'vtvgo' | 'tv360'; // nguồn phát kênh VTV; TV360 không mở được thì tự về VTVgo
  htvNg: 'tudong' | 'dai' | 'tv360'; // 4.9.6: nguồn phát HTV; tự động: đài 1080p thì lấy đài, HTV1-4 (đài 720p) lấy TV360
  htvRieng: Record<string, 'dai' | 'tv360'>; // chọn riêng từng kênh HTV trong bảng Nguồn; đổi mục chung thì xóa
  thvlRieng: Record<string, 'thvli' | 'tv360'>; // chọn riêng từng kênh THVL trong bảng Nguồn; đổi mục chung thì xóa
  thvl: 'thvli' | 'tv360'; // nguồn phát THVL1-5; nguồn đã chọn không mở được thì tự sang nguồn kia
  htv: 'goc' | 'tv360'; // 4.7.1: nguồn phát kênh HTV (4.7.5: không dùng nữa, app tự lấy TV360 cho HTV1-4)
  acctVieon?: boolean; // 4.7.9: Cài đặt > Tài khoản VieON / WeTV / Vimeo (trang tự báo)
  acctWetv?: boolean;
  acctVimeo?: boolean;
  acct360?: boolean; // 4.7.2: trang TV360 báo đã đăng nhập (Cài đặt > Tài khoản TV360)
  acctYt?: boolean; // 4.7.2: trang YouTube báo đã đăng nhập
  ytCung?: boolean; // 4.7.4: bấm video YouTube thì xem cùng tivi (2 khung); trước ở nút Cùng tivi trong thẻ
  turn: boolean; // xoay máy thì màn hình xoay theo
  low: 1 | 2 | 5; // còn ít hơn bấy nhiêu GB thì cảnh báo
  glass: boolean; // chủ đề iOS 26: kính tối
  cot: 2 | 3; // 4.12.13: Duyệt nhanh 3 cột hay 2 cột (2 cột ít kênh cùng chạy, nhẹ hơn)
};
// 4.7.5: mọi mục phải có giá trị gốc ở đây; mục thiếu thì lúc mở lại app bị bỏ (trước đây YouTube xem cùng tivi, tài khoản TV360/YouTube bị quên).
const BASE: Prefs = { groups: GROUPS.map((g) => g[0]), order: [], hidden: [], view: 0, vtv: 'vtvgo', thvl: 'thvli', thvlRieng: {}, htvNg: 'tudong', htvRieng: {}, htv: 'goc', acct360: false, acctYt: false, ytCung: false, skip: true, rec: 0, end: 'het', album: 'Xem Tivi', turn: true, low: 2, glass: true, cot: 3 };
const KEY = 'cai-dat';
const LOCAL = CHANNELS.filter((c) => c.group === 'DP');

// Đài mới thêm ở bản sau chưa có trong thứ tự đã lưu: chèn ngay sau đài đứng trước nó trong danh sách gốc.
function merge(saved: string[], all: string[]) {
  const out = saved.filter((x, i) => all.includes(x) && saved.indexOf(x) === i);
  all.forEach((x, i) => {
    if (!out.includes(x)) out.splice(i ? out.indexOf(all[i - 1]) + 1 : 0, 0, x);
  });
  return out;
}

let now = BASE;
let list = CHANNELS;
const subs = new Set<() => void>();
function apply(p: Prefs) {
  // 4.1: giao diện iOS 26 (kính tối) luôn bật, bỏ công tắc trong Cài đặt.
  now = { ...p, glass: true, groups: merge(p.groups, BASE.groups), order: merge(p.order, LOCAL.map((c) => c.id)) };
  const local = now.order.filter((id) => !now.hidden.includes(id)).map((id) => LOCAL.find((c) => c.id === id)!);
  list = now.groups.flatMap((g) => (g === 'DP' ? local : CHANNELS.filter((c) => c.group === g)));
  subs.forEach((f) => f());
}
apply(BASE);
const listen = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

export const ready = AsyncStorage.getItem(KEY)
  .then((s) => {
    if (!s) return;
    const old = JSON.parse(s);
    if (old.end === 'hoi') delete old.end; // bản cũ: bấm Ghi thì hỏi
    const ok = Object.fromEntries(Object.entries(BASE).filter(([k, v]) => typeof old[k] === typeof v && Array.isArray(old[k]) === Array.isArray(v)).map(([k]) => [k, old[k]]));
    apply({ ...BASE, ...ok });
  })
  .catch(() => {});

export const prefs = () => now;
// 4.7.5: HTV1-4 nguồn của đài chỉ 720p, TV360 1080p; các kênh HTV còn lại đài đã 1080p (đo lại 26/12/2026).
const HTV_720 = ['htv1', 'htv2', 'htv3', 'htv4'];
// Kênh HTV đang lấy nguồn nào. HTV5, HTVC Phim không xem được trên web TV360.
export const htvTu = (id: string): 'dai' | 'tv360' => (!tv360Url(id) ? 'dai' : now.htvRieng[id] ?? (now.htvNg === 'tudong' ? (HTV_720.includes(id) ? 'tv360' : 'dai') : now.htvNg));
export const thvlTu = (id: string) => now.thvlRieng[id] ?? now.thvl;
export const channels = () => list;
export const usePrefs = () => useSyncExternalStore(listen, prefs);
export const useChannels = () => useSyncExternalStore(listen, channels);
export function setPrefs(p: Partial<Prefs>) {
  apply({ ...now, ...p });
  void ready.then(() => AsyncStorage.setItem(KEY, JSON.stringify(now))).catch(() => {});
}
export const resetOrder = () => setPrefs({ groups: BASE.groups, order: [] });
// Kênh đứng cạnh; kênh đang xem đã bị xóa khỏi danh sách thì lấy từ đầu.
export const beside = (c: Channel, d: number) => {
  const i = list.indexOf(c);
  return i < 0 ? list[0] : list[(i + d + list.length) % list.length];
};
