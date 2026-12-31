import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { Chen, CUA_DUNG, Do, docSong, KetLuan, ketLuan, LoaiKl, Mang, mbps, Ra, Song, SoLieu, soTrang, Tai, tomPing, TRANG_MAU } from './ketluan';

// Gọi phần đo (modules/kiem-wifi). Mọi lượt hỏi đều đi đúng Wi-Fi hoặc đúng 4G, không để iOS tự đổi đường.
type Yeu = { host: string; path?: string; tls?: boolean; port?: number; duong?: 'wifi' | '4g'; toiDa?: number; giay?: number; chiBatTay?: boolean; gui?: number; giuThan?: boolean };
type Native = { mang(): Promise<Mang>; tai(o: Yeu): Promise<Tai>; ping(ip: string, lan: number, cong: string): Promise<Do>; mayKhac(giay: number): Promise<string[]> };
const N = requireOptionalNativeModule<Native>('KiemWifi');
export const coPhanDo = !!N;
const tai = (o: Yeu): Promise<Tai> => (N ? N.tai(o).catch(() => ({ loi: 'app' })) : Promise.resolve({ loi: 'app' }));

const TRANG = [
  { ten: 'Vietcombank', host: 'www.vietcombank.com.vn' },
  { ten: 'Google', host: 'www.google.com' },
  { ten: 'Facebook', host: 'www.facebook.com' },
  { ten: 'Apple', host: 'www.apple.com' },
];
const CHUYEN = ['www.facebook.com', 'github.com'];
const TIVI = [
  { ten: 'VTVgo', host: 'vtvgo.vn' },
  { ten: 'THVLi', host: 'www.thvli.vn' },
  { ten: 'TV360', host: 'm.tv360.vn' },
  { ten: 'YouTube', host: 'www.youtube.com' },
];

export type NguonTivi = { ten: string; vao: 'duoc' | 'chan' | 'khong' };
export type Lan = { at: number; mang: Mang; song: Song | null; kl: KetLuan; ra?: Ra; ping: ReturnType<typeof tomPing>; pingGw: ReturnType<typeof tomPing>; nhanh: number | null; tivi: NguonTivi[]; may: string[] | null; dnsMa: boolean | null };

// ---- Sóng do Phím tắt gửi sang: chỉ dùng trong 10 phút và khi vẫn ở cùng bộ phát ----
let song: { s: Song; at: number; gw?: string } | null = null;
const nghe = new Set<() => void>();
export async function nhanSong(u: string) {
  const s = docSong(u);
  if (s) {
    song = { s, at: Date.now() };
    const m = await N?.mang().catch(() => null);
    if (song) song.gw = m?.gw;
  }
  nghe.forEach((f) => f());
}
export const ngheSong = (f: () => void) => (nghe.add(f), () => void nghe.delete(f));
const songNay = (m: Mang) => (song && m.wifi && Date.now() - song.at < 600e3 && (!song.gw || song.gw === m.gw) ? song.s : null);

async function nhaMang(): Promise<Ra | undefined> {
  const r = await tai({ host: 'ipinfo.io', path: '/json', giay: 6 });
  try {
    const j = JSON.parse(r.than ?? '') as { ip?: string; org?: string; country?: string };
    if (j.ip) {
      const m = /^(AS\d+)\s+(.*)$/.exec(j.org ?? '');
      return { ip: j.ip, asn: m?.[1], nha: gonTen(m?.[2] ?? j.org), nuoc: j.country };
    }
  } catch {}
  const t = await tai({ host: 'www.cloudflare.com', path: '/cdn-cgi/trace', giay: 5 });
  const lay = (k: string) => new RegExp(`^${k}=(.*)$`, 'm').exec(t.than ?? '')?.[1];
  return lay('ip') ? { ip: lay('ip'), nuoc: lay('loc') } : undefined;
}
const gonTen = (s?: string) => (!s ? undefined : /viettel/i.test(s) ? 'Viettel' : /vnpt/i.test(s) ? 'VNPT' : /fpt/i.test(s) ? 'FPT' : /mobifone/i.test(s) ? 'MobiFone' : /\bcmc\b/i.test(s) ? 'CMC' : /saigon tourist|sctv/i.test(s) ? 'SCTV' : s.slice(0, 40));

// Khác mẫu thì hỏi lại lần nữa, rồi lấy bản qua 4G/5G để so: hai bên giống nhau nghĩa là trang đó tự đổi, Wi-Fi không có lỗi.
async function hoiMau(t: (typeof TRANG_MAU)[number], co4g: boolean): Promise<Chen> {
  const o = { host: t.host, path: t.path, tls: false, giay: 6, toiDa: 8192 };
  let r = await tai(o);
  if (r.loi || !t.dung(r)) r = await tai(o);
  if (r.loi || t.dung(r) || !co4g) return soTrang(t, r);
  return soTrang(t, r, await tai({ ...o, duong: '4g' }));
}

export async function kiem(): Promise<Lan> {
  const at = Date.now();
  const mang: Mang = (await N?.mang().catch(() => null)) ?? { wifi: false, '4g': false, cong: 'en0', proxy: '', vpn: false };
  const rong = { at, mang, song: songNay(mang), ping: null, pingGw: null, nhanh: null, tivi: [], may: null, dnsMa: null };
  const goc: SoLieu = { mang, cua: { loi: 'khong-noi' }, tls: [], chuyen: [], chen: [] };
  if (!mang.wifi) return { ...rong, kl: ketLuan(goc) };

  const hoiTls = (t: (typeof TRANG)[number]) => tai({ host: t.host, chiBatTay: true, giay: 6 });
  const cuaApple = () => tai({ host: 'captive.apple.com', path: '/hotspot-detect.html', tls: false, giay: 6 });
  let [cua, ...bat] = await Promise.all([cuaApple(), ...TRANG.map(hoiTls)]);
  // Lỗi có thể do sóng chập chờn: thử lại đúng những cái lỗi trước khi kết luận.
  if (cua.loi || !CUA_DUNG.test(cua.than ?? '') || bat.some((r) => r.loi)) {
    const [c2, ...b2] = await Promise.all([cua.loi || !CUA_DUNG.test(cua.than ?? '') ? cuaApple() : cua, ...bat.map((r, i) => (r.loi ? hoiTls(TRANG[i]) : r))]);
    cua = c2.loi && !cua.loi ? cua : c2;
    bat = b2;
  }
  const co: SoLieu = { ...goc, cua, tls: TRANG.map((t, i) => ({ ...t, r: bat[i] })) };
  const som = ketLuan(co);
  if (som.loai === 'dangnhap' || som.loai === 'khongmang') return { ...rong, kl: som };

  const [chuyen, chen, ra, may, dns, tv, pGw, pNgoai] = await Promise.all([
    Promise.all(CHUYEN.map(async (host) => ({ host, r: await tai({ host, tls: false, giay: 6, toiDa: 2048 }) }))),
    Promise.all(TRANG_MAU.map((t) => hoiMau(t, mang['4g']))),
    nhaMang(),
    N!.mayKhac(3).catch(() => null),
    tai({ host: 'one.one.one.one', port: 853, chiBatTay: true, giay: 5 }),
    Promise.all(TIVI.map(async (t): Promise<NguonTivi> => {
      const r = await tai({ host: t.host, giay: 7, toiDa: 2048 });
      return { ten: t.ten, vao: r.ma === 403 || r.ma === 451 ? 'chan' : r.ma && r.ma < 500 ? 'duoc' : 'khong' };
    })),
    mang.gw ? N!.ping(mang.gw, 20, mang.cong).catch(() => undefined) : undefined,
    N!.ping('1.1.1.1', 30, mang.cong).catch(() => undefined),
  ]);
  // Đo nhanh 5 MB sau cùng, một mình, để không làm sai độ trễ ở trên.
  const nhanh = mbps(await tai({ host: 'speed.cloudflare.com', path: '/__down?bytes=5000000', toiDa: 5_000_000, giuThan: false, giay: 6 }));
  const s = songNay(mang);
  const truoc = s ? (await soMang()).find((x) => x.khoa === khoa(s, ra, mang)) : undefined;
  const sl: SoLieu = { ...co, chuyen, chen, ra, truoc: truoc && { nha: truoc.nha, asn: truoc.asn } };
  const lan: Lan = { at, mang, song: s, kl: ketLuan(sl), ra, ping: tomPing(pNgoai), pingGw: tomPing(pGw), nhanh, tivi: tv, may, dnsMa: dns.loi === 'app' ? null : dns.chungChi === true };
  await ghiSo(lan);
  return lan;
}

// ---- Đo tốc độ khi người dùng bấm ----
export type Toc = { xuong: number | null; len: number | null };
export async function doToc(duong: 'wifi' | '4g'): Promise<Toc> {
  const nho = duong === '4g';
  const xuong = nho ? 15_000_000 : 50_000_000;
  const x = await tai({ host: 'speed.cloudflare.com', path: `/__down?bytes=${xuong}`, duong, toiDa: xuong, giuThan: false, giay: 9 });
  const l = await tai({ host: 'speed.cloudflare.com', path: '/__up', duong, gui: nho ? 5_000_000 : 15_000_000, giuThan: false, giay: 9 });
  return { xuong: mbps(x), len: mbps(l) };
}

// ---- Sổ mạng đã vào ----
export type SoMuc = { khoa: string; ten: string; at: number; loai: LoaiKl; nha?: string; asn?: string; lyDo?: string };
const SO = 'kiem-wifi.so';
const khoa = (s: Song | null, ra: Ra | undefined, m: Mang) => (s ? `t:${s.ten}` : `g:${m.gw ?? '?'}|${ra?.asn ?? '?'}`);
export const soMang = async (): Promise<SoMuc[]> => {
  try {
    return JSON.parse((await AsyncStorage.getItem(SO)) ?? '[]') as SoMuc[];
  } catch {
    return [];
  }
};
const luuSo = (d: SoMuc[]) => AsyncStorage.setItem(SO, JSON.stringify(d.slice(0, 50))).catch(() => {});
async function ghiSo(l: Lan) {
  const d = await soMang();
  const k = khoa(l.song, l.ra, l.mang);
  const cu = d.find((x) => x.khoa === k);
  // Mạng có dấu hiệu xấu thì giữ nhà mạng của lần tốt gần nhất, để lần sau vẫn so được.
  const giu = cu?.asn && l.kl.loai !== 'dung';
  const xau = l.kl.muc.find((m) => m.mau === 'do' || m.mau === 'vang')?.ten;
  const nay: SoMuc = { khoa: k, ten: cu?.ten ?? l.song?.ten ?? `Wi-Fi ${l.ra?.nha ?? l.mang.gw ?? 'chưa rõ tên'}`, at: l.at, loai: l.kl.loai, nha: giu ? cu!.nha : l.ra?.nha, asn: giu ? cu!.asn : l.ra?.asn, lyDo: xau };
  // Vừa kiểm lúc chưa biết tên, giờ Phím tắt mới gửi tên sang: bỏ dòng không tên của cùng mạng để khỏi hiện hai lần.
  const tam = l.song ? khoa(null, l.ra, l.mang) : '';
  await luuSo([nay, ...d.filter((x) => x.khoa !== k && !(x.khoa === tam && l.at - x.at < 900e3))]);
}
export const doiTen = async (k: string, ten: string) => luuSo((await soMang()).map((x) => (x.khoa === k ? { ...x, ten } : x)));
export const xoaMang = async (k: string) => luuSo((await soMang()).filter((x) => x.khoa !== k));

// ---- Wi-Fi nhà cho mã QR: tên + mật khẩu chỉ nằm trong Keychain của máy ----
const NHA = 'kiem-wifi.nha';
export type Nha = { ten: string; mk: string };
export const docNha = async (): Promise<Nha | null> => {
  try {
    return JSON.parse((await SecureStore.getItemAsync(NHA)) ?? 'null') as Nha | null;
  } catch {
    return null;
  }
};
export const luuNha = (n: Nha | null) => (n ? SecureStore.setItemAsync(NHA, JSON.stringify(n)) : SecureStore.deleteItemAsync(NHA)).catch(() => {});
