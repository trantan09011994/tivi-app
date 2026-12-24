// 4.7.9 anh: thẻ Phim gom về một chỗ: tên thẻ là trang đang xem ("VieON ▾"), bấm vào chọn trang khác.
// Thanh thẻ (Panels.tsx) và thẻ Phim (Tv360Tab.tsx) nói chuyện qua đây.
import { useSyncExternalStore } from 'react';

export type PhimLenh = { k: string; n: number }; // k: tv360:phim | tv360:tt | vieon | wetv | vimeo | nha
let dang = 'tv360';
let lenh: PhimLenh = { k: '', n: 0 };
const nghe = new Set<() => void>();
const bao = () => nghe.forEach((f) => f());
export const phimDang = () => dang;
export const datPhimDang = (id: string) => void (dang !== id && ((dang = id), bao()));
export const raLenh = (k: string) => void ((lenh = { k, n: lenh.n + 1 }), bao());
export const layLenh = () => lenh;
const sub = (f: () => void) => (nghe.add(f), () => void nghe.delete(f));
export const usePhimDang = () => useSyncExternalStore(sub, phimDang);
export const usePhimLenh = () => useSyncExternalStore(sub, layLenh);
