import { useSyncExternalStore } from 'react';

// 4.7.4: trạng thái trình phát trong khung YouTube / trang phim (TV360, VieON…), trang gửi lên mỗi giây bằng "ctl:{...}".
export type Track = { id: string; n: string; on?: boolean };
export type Ctl = { t: number; d: number; p: boolean; w?: boolean; r: number; rs?: number[]; au?: Track[]; sub?: Track[]; cc?: string; goc?: boolean; nut?: string[]; tp?: boolean; tn?: boolean; at: number }; // nut: 4.7.6 nút của trang đang hiện trên hình (Bỏ qua giới thiệu, Tập tiếp theo…)

const all: Record<number, Ctl> = {};
const subs = new Set<() => void>();
export const setCtl = (key: number, json: string) => {
  try {
    all[key] = { ...(JSON.parse(json) as Omit<Ctl, 'at'>), at: Date.now() };
    subs.forEach((f) => f());
  } catch {}
};
const listen = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export const useCtl = (key: number): Ctl | undefined => useSyncExternalStore(listen, () => all[key]);
