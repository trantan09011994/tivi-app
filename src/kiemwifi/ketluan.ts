// Phần kết luận của Kiểm Wi-Fi: chỉ tính toán, không gọi mạng, để thử được trên PC.
// Nguyên tắc: báo đỏ phải chắc (từ 2 trang cùng lỗi, đã thử lại); một dấu hiệu lẻ thì báo vàng; không hứa "an toàn 100%".
export type Tai = { loi?: string; ma?: number; toi?: string; gio?: string; than?: string; ip?: string; ms?: number; noi?: number; byte?: number; giay?: number; chungChi?: boolean; chuNhan?: string; capBoi?: string; maChungChi?: number };
export type Mang = { wifi: boolean; '4g': boolean; cong: string; ip?: string; gw?: string; proxy: string; vpn: boolean };
export type Do = { gui?: number; ms?: number[]; loi?: string };
export type Song = { ten: string; bssid?: string; rssi?: number; kenh?: number; chuan?: string; rx?: number; nhieu?: number };
export type Ra = { nha?: string; asn?: string; ip?: string; nuoc?: string };
// `nhe`: nên biết, nhưng không đụng tới đăng nhập hay chuyển tiền (các trang đó đi bằng https, đã kiểm chứng chỉ riêng).
export type Muc = { mau: 'xanh' | 'vang' | 'do' | 'xam'; ten: string; phu: string; nhe?: boolean };
export type LoaiKl = 'dung' | 'canthan' | 'nguyhiem' | 'dangnhap' | 'khongmang' | 'khongwifi';
export type KetLuan = { loai: LoaiKl; tieuDe: string; phu: string; muc: Muc[] };
// Trang http mẫu còn nguyên không. null = không nối được, hoặc chính trang đó đã đổi (4G cũng thấy y vậy).
// `chac`: đã so với bản lấy qua 4G và chỉ bản qua Wi-Fi bị khác. `thay`: Wi-Fi trả về gì.
export type Chen = { host: string; dung: boolean | null; chac?: boolean; thay?: string };
export type SoLieu = {
  mang: Mang;
  cua: Tai; // captive.apple.com
  tls: { ten: string; host: string; r: Tai }[];
  chuyen: { host: string; r: Tai }[]; // http:// phải chuyển sang https://
  chen: Chen[];
  ra?: Ra;
  truoc?: { nha?: string; asn?: string }; // lần trước vào mạng cùng tên
};

export const CUA_DUNG = /<body>\s*success\s*<\/body>/i;
// Trang http mẫu: chỉ dùng trang các hãng làm riêng để dò mạng, nội dung cố định. Không dùng example.com:
// từ 28/9/2026 trang đó tự có JavaScript nên 4.11.0 báo nhầm "Trang web bị sửa nội dung" trên mạng nhà.
const tron = (t?: string) => (t ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
export const TRANG_MAU: { host: string; path: string; dung: (r: Tai) => boolean }[] = [
  { host: 'captive.apple.com', path: '/hotspot-detect.html', dung: (r) => r.ma === 200 && tron(r.than) === 'success success' && !/<script/i.test(r.than ?? '') },
  { host: 'www.msftconnecttest.com', path: '/connecttest.txt', dung: (r) => r.ma === 200 && (r.than ?? '').trim() === 'Microsoft Connect Test' },
  { host: 'www.gstatic.com', path: '/generate_204', dung: (r) => r.ma === 204 },
];
export const thayGi = (r: Tai) => (r.ma && r.ma >= 300 && r.ma < 400 ? `chuyển sang ${r.toi ?? 'trang khác'}` : /<script/i.test(r.than ?? '') ? 'có thêm mã script' : tron(r.than) ? `hiện "${tron(r.than).slice(0, 40)}"` : `mã ${r.ma ?? '?'}`);
// `wifi`: đã thử lại lần hai. `g`: bản lấy qua 4G/5G, không có thì thôi.
export function soTrang(t: (typeof TRANG_MAU)[number], wifi: Tai, g?: Tai): Chen {
  if (wifi.loi || !wifi.ma) return { host: t.host, dung: null };
  if (t.dung(wifi)) return { host: t.host, dung: true };
  if (g && !g.loi && g.ma) {
    if (t.dung(g)) return { host: t.host, dung: false, chac: true, thay: thayGi(wifi) };
    if (g.ma === wifi.ma && tron(g.than) === tron(wifi.than)) return { host: t.host, dung: null }; // chính trang đó đổi, không phải do Wi-Fi
  }
  return { host: t.host, dung: false, thay: thayGi(wifi) };
}

// Địa chỉ nằm trong mạng nội bộ: trang lớn trên Internet không bao giờ có địa chỉ này.
export function noiBo(ip?: string): boolean {
  if (!ip) return false;
  const v4 = ip.replace(/^::ffff:/i, '');
  const m = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(v4);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }
  return /^(fe[89ab][0-9a-f]:|f[cd][0-9a-f]{2}:|::1$)/i.test(ip);
}

const haCap = (r: Tai) => !r.loi && !!r.ma && !(r.ma >= 300 && r.ma < 400 && /^https:/i.test(r.toi ?? '')) && r.ma < 400;
// Đồng hồ iPhone lệch thì mọi chứng chỉ đều "sai": so với giờ máy chủ Apple gửi về.
export const lechGio = (gio: string | undefined, now: number) => {
  const t = gio ? Date.parse(gio) : NaN;
  return Number.isFinite(t) ? Math.abs(now - t) : 0;
};

export function ketLuan(s: SoLieu, now = Date.now()): KetLuan {
  if (!s.mang.wifi) return { loai: 'khongwifi', tieuDe: 'Chưa vào Wi-Fi', phu: s.mang['4g'] ? 'Bạn đang dùng 4G/5G. Vào Wi-Fi rồi mở lại mục này để kiểm.' : 'Vào Wi-Fi rồi mở lại mục này để kiểm.', muc: [] };
  const dungCua = !s.cua.loi && s.cua.ma === 200 && CUA_DUNG.test(s.cua.than ?? '');
  const sai = s.tls.filter((x) => x.r.chungChi === false);
  const dung = s.tls.filter((x) => x.r.chungChi === true);
  // Trang bắt đăng nhập cũng trả chứng chỉ sai và địa chỉ nội bộ: xét trước, không báo nhầm là nguy hiểm.
  if (!dungCua && !s.cua.loi && s.cua.ma && !dung.length)
    return { loai: 'dangnhap', tieuDe: 'Cần đăng nhập trước', phu: 'Mạng này bắt đăng nhập ở trang riêng rồi mới cho ra Internet.', muc: [] };
  if (!dungCua && !dung.length && !sai.length) return { loai: 'khongmang', tieuDe: 'Không ra được Internet', phu: 'Đã vào Wi-Fi nhưng mạng này không có Internet.', muc: [] };

  const muc: Muc[] = [];
  const lech = lechGio(s.cua.gio, now) > 86400e3;
  const lac = s.tls.filter((x) => noiBo(x.r.ip) && x.r.chungChi !== true);
  if (sai.length && lech) muc.push({ mau: 'vang', ten: 'Giờ trên iPhone đang sai', phu: 'Nên chưa kiểm được chứng chỉ. Vào Cài đặt > Cài đặt chung > Ngày & Giờ, bật Đặt tự động' });
  else if (sai.length >= 2) muc.push({ mau: 'do', ten: 'Chứng chỉ bị giả', phu: `${sai.map((x) => x.ten).join(', ')} trả về chứng chỉ không hợp lệ` });
  else if (sai.length) muc.push({ mau: 'vang', ten: `Chứng chỉ ${sai[0].ten} không hợp lệ`, phu: 'Chỉ một trang bị, có thể do trang đó. Tạm đừng đăng nhập trang này' });
  else if (dung.length >= 2) muc.push({ mau: 'xanh', ten: 'Không thấy ai chen vào kết nối', phu: `${dung.map((x) => x.ten).join(', ')} đúng chứng chỉ` });
  else muc.push({ mau: 'vang', ten: 'Chưa kiểm đủ chứng chỉ', phu: 'Nhiều trang không trả lời. Bấm Kiểm lại sau ít phút' });

  const gg = dung.find((x) => x.host.endsWith('google.com'));
  if (gg?.r.capBoi && !/GTS|GlobalSign|Google/i.test(gg.r.capBoi)) muc.push({ mau: 'vang', ten: 'Chứng chỉ Google do nơi lạ cấp', phu: `Cấp bởi ${gg.r.capBoi.split(' | ').pop()}. Có thể do cấu hình cài thêm trên iPhone` });

  if (lac.length >= 2) muc.push({ mau: 'do', ten: 'Bị dẫn sang địa chỉ khác', phu: `${lac.map((x) => x.host).join(', ')} chỉ về một máy trong mạng này` });
  else if (lac.length) muc.push({ mau: 'vang', ten: `${lac[0].ten} bị chỉ sang nơi khác`, phu: 'Mạng này có thể đang chặn trang đó' });
  else if (dung.length >= 2) muc.push({ mau: 'xanh', ten: 'Không thấy trang bị dẫn đi nơi khác', phu: 'Địa chỉ web trả về đúng' });

  const ha = s.chuyen.filter((x) => haCap(x.r));
  if (ha.length >= 2) muc.push({ mau: 'do', ten: 'Trang web bị bỏ mã hóa', phu: `${ha.map((x) => x.host).join(', ')} không chuyển sang https` });
  else if (ha.length) muc.push({ mau: 'vang', nhe: true, ten: 'Một trang không chuyển sang https', phu: `${ha[0].host}. Chỉ đăng nhập khi thấy ổ khóa trên thanh địa chỉ` });

  const co = s.chen.filter((x) => x.dung !== null);
  const doi = co.filter((x) => !x.dung);
  if (doi.some((x) => x.chac) || doi.length >= 2)
    muc.push({ mau: 'vang', nhe: true, ten: 'Trang không mã hóa bị sửa', phu: `${doi.map((x) => `${x.host} ${x.thay ?? ''}`.trim()).join('; ')}${doi.some((x) => x.chac) ? ', còn qua 4G/5G thì không' : ''}. Trang https như ngân hàng không bị` });
  else if (doi.length) muc.push({ mau: 'xam', ten: 'Một trang mẫu khác thường', phu: `${doi[0].host} ${doi[0].thay ?? ''}. Chỉ một trang nên chưa tính là lỗi của Wi-Fi` });
  else if (co.length) muc.push({ mau: 'xanh', ten: 'Trang web không bị chèn thêm', phu: 'Không có quảng cáo hay mã lạ' });

  if (s.mang.proxy) muc.push({ mau: 'vang', ten: 'Đang đi qua máy trung gian', phu: `Proxy ${s.mang.proxy}. Không phải bạn đặt thì xóa ở Cài đặt > Wi-Fi > Định cấu hình proxy` });
  else muc.push({ mau: 'xanh', ten: 'Không đi qua máy trung gian', phu: 'Không có proxy trong cài đặt Wi-Fi' });

  if (s.mang.vpn) muc.push({ mau: 'xam', ten: 'Đang bật VPN', phu: 'App kiểm đường Wi-Fi bên ngoài VPN, nên không so nhà mạng với lần trước' });
  else if (s.truoc?.asn && s.ra?.asn && s.truoc.asn !== s.ra.asn) muc.push({ mau: 'vang', ten: 'Khác với lần trước', phu: `Lần trước là ${s.truoc.nha ?? 'nhà mạng khác'}, hôm nay là ${s.ra.nha ?? 'nhà mạng khác'}. Hỏi lại chủ quán đúng tên Wi-Fi` });

  const bac = { do: 0, vang: 1, xam: 2, xanh: 3 };
  muc.sort((a, b) => bac[a.mau] - bac[b.mau]);
  if (muc.some((m) => m.mau === 'do')) return { loai: 'nguyhiem', tieuDe: 'Thoát mạng này ngay', phu: 'Có dấu hiệu bị chen vào kết nối.', muc };
  if (muc.some((m) => m.mau === 'vang' && !m.nhe)) return { loai: 'canthan', tieuDe: 'Cẩn thận', phu: 'Lướt web được, nhưng đừng đăng nhập hay chuyển tiền tới khi rõ.', muc };
  if (muc.some((m) => m.nhe)) return { loai: 'dung', tieuDe: 'Dùng được', phu: 'Đăng nhập, chuyển tiền được. Có điều nên biết ở dòng dấu than.', muc };
  return { loai: 'dung', tieuDe: 'Dùng được', phu: 'Không thấy dấu hiệu bị xem trộm hay giả trang web.', muc };
}

// ---- Độ trễ, tốc độ ----
export const tomPing = (d?: Do) => {
  if (!d?.gui || !d.ms?.length) return null;
  const s = [...d.ms].sort((a, b) => a - b);
  let r = 0;
  for (let i = 1; i < d.ms.length; i++) r += Math.abs(d.ms[i] - d.ms[i - 1]);
  return { ms: Math.round(s[s.length >> 1]), rung: Math.round(r / Math.max(1, d.ms.length - 1)), rot: Math.round((1 - d.ms.length / d.gui) * 100) };
};
export const mbps = (r?: Tai) => (r?.byte && r.giay && r.byte > 100_000 ? Math.round(((r.byte * 8) / r.giay / 1e6) * 10) / 10 : null);
export type Viec = { ten: string; kq: string; mau: 'xanh' | 'vang' | 'do' | 'xam' };
export function lamDuoc(k: KetLuan, p: ReturnType<typeof tomPing>, toc: number | null): Viec[] {
  const tien: Viec = { ten: 'Chuyển khoản, đăng nhập', ...(k.loai === 'dung' ? { kq: 'Được', mau: 'xanh' as const } : k.loai === 'canthan' ? { kq: 'Nên dùng 4G/5G', mau: 'vang' as const } : { kq: 'Không', mau: 'do' as const }) };
  const xem: Viec = { ten: 'Xem tivi 1080p', ...(toc === null ? { kq: 'Chưa đo được', mau: 'xam' as const } : toc >= 8 ? { kq: 'Mượt', mau: 'xanh' as const } : toc >= 4 ? { kq: 'Có thể giật', mau: 'vang' as const } : { kq: 'Không đủ', mau: 'do' as const }) };
  const goi: Viec = { ten: 'Gọi video', ...(!p ? { kq: 'Chưa đo được', mau: 'xam' as const } : p.rot >= 8 || p.ms > 300 || (toc !== null && toc < 1) ? { kq: 'Khó nghe', mau: 'do' as const } : p.rot >= 3 || p.ms > 150 || p.rung > 40 ? { kq: 'Hơi giật', mau: 'vang' as const } : { kq: 'Mượt', mau: 'xanh' as const }) };
  return [tien, xem, goi];
}

// ---- Phím tắt gửi thông tin sóng: xemtivi://wifi?t=<mỗi dòng một giá trị> ----
// Thứ tự dòng: tên, mã bộ phát, độ mạnh, kênh, chuẩn, tốc độ nối, nhiễu. Thiếu dòng nào cũng được.
export const laLinkWifi = (u?: string | null) => !!u && /^xemtivi:\/\/wifi\b/i.test(u);
export function docSong(u: string): Song | null {
  const m = /[?&]t=([^&#]*)/.exec(u);
  if (!m) return null;
  let t = m[1].replace(/\+/g, '%20');
  try {
    t = decodeURIComponent(t);
  } catch {}
  const d = t.split(/\r?\n/).map((x) => x.trim());
  if (!d[0]) return null;
  const so = (x?: string) => {
    const v = /-?\d+([.,]\d+)?/.exec(x ?? '');
    return v ? Number(v[0].replace(',', '.')) : undefined;
  };
  return { ten: d[0].slice(0, 64), bssid: d[1] || undefined, rssi: so(d[2]), kenh: so(d[3]), chuan: d[4] || undefined, rx: so(d[5]), nhieu: so(d[6]) };
}
export const sucSong = (r: number) => (r >= -60 ? 'tốt' : r >= -72 ? 'vừa' : 'yếu');

// ---- Mã QR Wi-Fi ----
const boc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
export const qrWifi = (ten: string, mk: string) => (mk ? `WIFI:T:WPA;S:${boc(ten)};P:${boc(mk)};;` : `WIFI:T:nopass;S:${boc(ten)};;`);
