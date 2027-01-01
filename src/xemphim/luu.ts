import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export type KieuChu = { font: string; co: number; mau: string; vien: number; nen: number; cao: number };
export type CaiDat = {
  dup: number; // bấm đúp tua mấy giây
  nut: number; // nút tua trên màn
  an: number; // không chạm bao nhiêu giây thì ẩn nút, 0 = không tự ẩn
  tocDo: number;
  muc: number; // mức phóng dùng lần trước: 1 gốc, 2 vừa đụng đảo động, 3 kín màn
  tiep: boolean;
  ke: boolean;
  nen: boolean; // nghe tiếp khi khóa máy
  pip: boolean; // thoát app thì tự ra cửa sổ nhỏ
  xoay: 'tu' | 'ngang' | 'doc'; // tự xoay theo tay cầm, hay giữ hẳn một hướng
  uuPhuDe: 'vie' | 'eng' | 'tat';
  uuTieng: 'goc' | 'vie' | 'eng';
  vuotDoc: boolean;
  vuotNgang: boolean;
  giu2x: boolean;
  khoa: boolean;
  chu: KieuChu;
};
/** Nhớ riêng cho từng phim. `phuDe`, `tieng`: 'roi:<tên>' là file rời, 'trong:<số>' là có sẵn trong phim, 'tat' là tắt. */
export type DaXem = { t: number; dai: number; luc: number; phuDe?: string; tieng?: string; treSub?: number; treTieng?: number };

const GOC: CaiDat = {
  dup: 10, nut: 15, an: 3, tocDo: 1, muc: 1, tiep: true, ke: true, nen: false, pip: true, xoay: 'tu', uuPhuDe: 'vie', uuTieng: 'goc',
  vuotDoc: true, vuotNgang: true, giu2x: true, khoa: false, chu: { font: 'XT01', co: 1, mau: '#ffffff', vien: 2, nen: 0, cao: 0.06 },
};
let cd = GOC;
let xem: Record<string, DaXem> = {};
let daDoc = false;
const tai = new Set<() => void>();
const bao = () => tai.forEach((f) => f());
const nghe = (f: () => void) => (tai.add(f), () => void tai.delete(f));

let dangDoc: Promise<void> | null = null;
export const docLuu = () =>
  (dangDoc ??= AsyncStorage.multiGet(['xemphim.caidat', 'xemphim.xem'])
    .then(([a, b]) => {
      const c = a[1] ? (JSON.parse(a[1]) as Partial<CaiDat>) : {};
      cd = { ...GOC, ...c, chu: { ...GOC.chu, ...c.chu } };
      if (!MAU.some(([m]) => m === cd.chu.mau)) cd.chu.mau = GOC.chu.mau; // màu cũ đã bỏ
      xem = b[1] ? JSON.parse(b[1]) : {};
    })
    .catch(() => {})
    .then(() => {
      daDoc = true;
      bao();
    }));

export const caiDat = () => cd;
export const useCaiDat = () => useSyncExternalStore(nghe, () => cd);
export const useDaXem = () => useSyncExternalStore(nghe, () => xem);
export const useDaDoc = () => useSyncExternalStore(nghe, () => daDoc);
export const daXem = (id: string): DaXem | undefined => xem[id];

export function datCaiDat(x: Partial<CaiDat>) {
  cd = { ...cd, ...x };
  bao();
  AsyncStorage.setItem('xemphim.caidat', JSON.stringify(cd)).catch(() => {});
}
export const datChu = (x: Partial<KieuChu>) => datCaiDat({ chu: { ...cd.chu, ...x } });

let hen: ReturnType<typeof setTimeout> | null = null;
export function datXem(id: string, x: Partial<DaXem>) {
  xem = { ...xem, [id]: { ...(xem[id] ?? { t: 0, dai: 0 }), luc: Date.now(), ...x } };
  bao();
  ghiXem();
}
function ghiXem() {
  if (hen) return;
  hen = setTimeout(() => {
    hen = null;
    AsyncStorage.setItem('xemphim.xem', JSON.stringify(xem)).catch(() => {});
  }, 800);
}
export function doiKhoa(cu: string, moi: string | null) {
  const { [cu]: v, ...con } = xem;
  xem = v && moi ? { ...con, [moi]: v } : con;
  bao();
  ghiXem();
}

/** Màu chữ phụ đề: chỉ trắng và vàng, viền luôn đen (người dùng 1/1/2027). */
export const MAU: [string, string][] = [['#ffffff', 'Trắng'], ['#ffe14d', 'Vàng']];
export const FONT: [string, string][] = [
  ['XT15', 'Kiểu Netflix'], ['XT01', 'Be Vietnam'], ['XT02', 'Roboto'], ['XT03', 'Montserrat'], ['XT04', 'Nunito'], ['XT05', 'Oswald'], ['XT06', 'Lora'], ['XT07', 'Playfair'],
  ['XT08', 'Patrick Hand'], ['XT09', 'Bangers'], ['XT10', 'Inter'], ['XT11', 'Lexend'], ['XT12', 'Merriweather'], ['XT13', 'Quicksand'], ['XT14', 'Pacifico'],
];
export const tenFont = (f: string) => FONT.find((x) => x[0] === f)?.[1] ?? f;

// ---- Chữ hiển thị ----
export const dungLuong = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',')} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const hai = (n: number) => String(n).padStart(2, '0');
export const dongHo = (s: number) => {
  const x = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(x / 3600);
  return h ? `${h}:${hai(Math.floor((x % 3600) / 60))}:${hai(x % 60)}` : `${hai(Math.floor(x / 60))}:${hai(x % 60)}`;
};
export const doDai = (s: number) => {
  const p = Math.round(s / 60);
  return p < 1 ? `${Math.max(1, Math.round(s))} giây` : p < 60 ? `${p} phút` : p % 60 ? `${Math.floor(p / 60)} giờ ${p % 60} phút` : `${p / 60} giờ`;
};
export const doNet = (rong: number, cao: number) => {
  const m = Math.max(rong, (cao * 16) / 9);
  return !rong ? '' : m > 3000 ? '4K' : m > 2200 ? '1440p' : m > 1500 ? '1080p' : m > 1100 ? '720p' : `${Math.min(rong, cao)}p`;
};
const TIENG: Record<string, string> = { vi: 'Tiếng Việt', vie: 'Tiếng Việt', en: 'Tiếng Anh', eng: 'Tiếng Anh', ko: 'Tiếng Hàn', kor: 'Tiếng Hàn', ja: 'Tiếng Nhật', jpn: 'Tiếng Nhật', zh: 'Tiếng Trung', chi: 'Tiếng Trung', zho: 'Tiếng Trung', fr: 'Tiếng Pháp', fre: 'Tiếng Pháp', fra: 'Tiếng Pháp', es: 'Tiếng Tây Ban Nha', spa: 'Tiếng Tây Ban Nha', de: 'Tiếng Đức', ger: 'Tiếng Đức', deu: 'Tiếng Đức', th: 'Tiếng Thái', tha: 'Tiếng Thái', ru: 'Tiếng Nga', rus: 'Tiếng Nga', it: 'Tiếng Ý', ita: 'Tiếng Ý', pt: 'Tiếng Bồ Đào Nha', por: 'Tiếng Bồ Đào Nha' };
export const tenTieng = (m: string) => TIENG[(m || '').toLowerCase().split('-')[0]] ?? '';
const MA: Record<string, string> = { subrip: 'SRT', srt: 'SRT', ass: 'ASS', ssa: 'ASS', webvtt: 'VTT', mov_text: 'TX3G', hdmv_pgs_subtitle: 'PGS (hình)', dvd_subtitle: 'DVD (hình)', dvb_subtitle: 'DVB (hình)', aac: 'AAC', ac3: 'AC3', eac3: 'EAC3', dts: 'DTS', dca: 'DTS', truehd: 'TrueHD', flac: 'FLAC', mp3: 'MP3', opus: 'Opus', vorbis: 'Vorbis', alac: 'ALAC' };
export const tenMa = (m: string) => MA[m] ?? (m.startsWith('pcm') ? 'PCM' : m.toUpperCase());
export const soKenh = (n: number) => (n === 1 ? '1.0' : n === 2 ? '2.0' : n === 6 ? '5.1' : n === 8 ? '7.1' : n ? `${n} kênh` : '');
/** Tên track do phim ghi. Phim không ghi ngôn ngữ thì bộ phát đặt là "UND (aac)": coi như không có tên. */
export const tenGhi = (t: string) => (/^und\b/i.test(t) ? '' : t);
export const laTieng = (ma: string, muon: string) => tenTieng(ma) !== '' && tenTieng(ma) === tenTieng(muon);
export const so1 = (n: number) => n.toFixed(1).replace('.', ',').replace(/^-0,0$/, '0,0');
/** So tên kiểu người đọc: tập 2 đứng trước tập 10. */
export const soTen = (a: string, b: string) => {
  const x = a.toLowerCase().match(/\d+|\D+/g) ?? [];
  const y = b.toLowerCase().match(/\d+|\D+/g) ?? [];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] === y[i]) continue;
    const m = Number(x[i]);
    const n = Number(y[i]);
    if (!Number.isNaN(m) && !Number.isNaN(n)) {
      if (m !== n) return m - n;
    } else return x[i] < y[i] ? -1 : 1;
  }
  return x.length - y.length;
};
