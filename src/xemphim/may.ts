import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { ComponentType } from 'react';
import { ViewProps } from 'react-native';

/** Cầu nối với modules/xem-phim. Kiểu dữ liệu trùng với KhoPhim.swift, BoPhat.swift, CongPhim.swift. */
export type Kem = { id: string; ten: string; ngonNgu: string; loai: 'phude' | 'tieng' };
export type Phim = { id: string; ten: string; duoi: string; dir: string; size: number; ngay: number; dai: number; rong: number; cao: number; loi: boolean; anh: string; kem: Kem[] };
export type Kho = { phim: Phim[]; roi: Kem[]; trong: number; tong: number; nhanDo: number };
export type Kenh = { id: number; ten: string; ma: string; ngonNgu: string; kenh: number; roi: boolean; atmos: boolean };
export type TrangThai = {
  tt: 'idle' | 'loading' | 'playing' | 'paused' | 'seeking' | 'ended' | 'error';
  phim?: string; dai?: number; gio?: number; coHinh?: boolean; tieng?: Kenh[]; phuDe?: Kenh[]; chonTieng?: number; chonPhuDe?: number;
  giaiMa?: string; loi?: string; loiTieng?: string; pip?: boolean; coPip?: boolean; tocDoMax?: number; nhiet?: number; mau?: string;
};
export type SuKienCong = { loai: 'san' | 'mo' | 'vao' | 'nhan' | 'xong' | 'dut' | 'loi' | 'het'; cong?: number; ten?: string; xong?: number; tong?: number; tocDo?: number; loi?: string };

type Native = {
  kho(): Promise<string>;
  xoa(id: string, kem: boolean): Promise<void>;
  doiTen(id: string, ten: string): Promise<string>;
  nhap(uri: string, ten: string, phim: string | null): Promise<string>;
  nhapXong(ds: string[]): Promise<void>;
  ganKem(file: string, phim: string | null): Promise<void>;
  fontRieng(): Promise<string>;
  mo(id: string, tuyChon: string): Promise<void>;
  dong(id: string): Promise<void>;
  phat(chay: boolean): Promise<void>;
  tua(den: number): Promise<void>;
  tocDo(v: number): Promise<void>;
  chonTieng(id: number): Promise<void>;
  chonPhuDe(id: number): Promise<void>;
  themPhuDe(file: string): Promise<number>;
  treTieng(s: number): Promise<void>;
  kieuChu(json: string): Promise<void>;
  pip(): Promise<void>;
  trangThai(): Promise<string>;
  nhatKy(): Promise<string>;
  xoaNhatKy(): Promise<void>;
  sangTieng(): Promise<[number, number]>;
  datSang(v: number): Promise<void>;
  datTieng(v: number): Promise<void>;
  theoTay(bat: boolean): Promise<void>;
  moKhoa(): Promise<boolean>;
  moCong(): Promise<string>;
  dongCong(): Promise<void>;
  addListener(ten: 'trangThai' | 'gio' | 'ghep' | 'kho' | 'cong' | 'tay', f: (e: { json: string }) => void): { remove(): void };
};

export const May = requireOptionalNativeModule('XemPhim') as unknown as Native | null;
export const KhungPhim: ComponentType<ViewProps & { muc: number; day: number; phai: number }> | null = May ? requireNativeView('XemPhim') : null;

export const nghe = <T,>(ten: 'trangThai' | 'gio' | 'ghep' | 'cong' | 'tay', f: (x: T) => void) => {
  const s = May?.addListener(ten, (e) => f(JSON.parse(e.json) as T));
  return () => s?.remove();
};
