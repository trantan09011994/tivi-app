export type Channel = { id: string; group: 'VTV' | 'THVL' | 'HTV'; n: number | string; name: string; vtvgo?: string; web: string; hd?: string; page?: string; htv?: number; c: [string, string] };
export const GROUPS = [['VTV', 'Đài Truyền hình Việt Nam'], ['THVL', 'Đài Vĩnh Long'], ['HTV', 'Đài TP.HCM (HTV)']] as const;
export const hasStream = (c: Channel) => !!(c.vtvgo || c.hd || c.page);
export const hasEpg = (c: Channel) => !!(c.vtvgo || c.htv);

const go = (slug: string) => `https://vtvgo.vn/channel/${slug}`;
const V = (n: number, vtvgo: string, c: [string, string], hd?: string): Channel => ({ id: `vtv${n}`, group: 'VTV', n, name: `VTV${n}`, vtvgo, web: go(`vtv${n}`), hd, c });
// THVL2-5: đài chỉ phát trên THVLi, mở trang chính thức để người xem tự trả lời câu hỏi độ tuổi.
const T = (n: number, c: [string, string]): Channel => ({ id: `thvl${n}`, group: 'THVL', n, name: `THVL${n}`, web: `https://www.thvli.vn/live/thvl${n}-hd`, c });
// HTV: trang xem công khai htvc.com.vn ghi sẵn địa chỉ luồng trong trang; `cdn` là địa chỉ đó, dùng khi không đọc được trang.
const htvc = (slug: string) => `https://htvc.com.vn/xem-kenh-${slug}.html`;
const H = (id: string, n: number | string, name: string, slug: string, c: [string, string], cdn?: string, more: Partial<Channel> = {}): Channel => ({ id, group: 'HTV', n, name, web: htvc(slug), page: cdn && htvc(slug), hd: cdn && `https://1011154949.vnns.net/CDN-FPT/${cdn}/playlist.m3u8`, c, ...more });

export const CHANNELS: Channel[] = [
  // Địa chỉ nhúng công khai của vtv.vn, tự chuyển tới luồng 1080p.
  V(1, '1', ['#ff5a4d', '#b3121d'], 'https://ovp.sohatv.vn/embed?v=JnTu3cwriGGFMFAv'),
  V(2, '2', ['#4fb3ff', '#1257b8']),
  V(3, '3', ['#ffb13d', '#d4540c']),
  V(4, '4', ['#5fd3c4', '#0c7c78']),
  V(5, '5', ['#7ed957', '#23803a']),
  V(6, '13', ['#c07bff', '#6427b8']),
  V(7, '27', ['#ffd84a', '#c98a06']),
  V(8, '36', ['#54c8ff', '#0f6f9e']),
  V(9, '39', ['#ff7aa8', '#b3225f']),
  V(10, '6', ['#8f9bff', '#3a3fc2']),
  { ...T(1, ['#ff8552', '#b8321a']), vtvgo: '10009', web: go('truyen-hinh-vinh-long-1') },
  T(2, ['#4ddba0', '#0f7f5a']),
  T(3, ['#5aa9ff', '#2446b5']),
  T(4, ['#f58cf0', '#8e2a9c']),
  T(5, ['#ffc65a', '#a8620c']),
  H('htv7', 7, 'HTV7', 'htv7-hd-256', ['#ff6b5e', '#b01a2c'], 'HTV7-HD-1080p', { htv: 2221 }),
  H('htv9', 9, 'HTV9', 'htv9-hd-2667', ['#4aa8ff', '#1450b0'], 'HTV9-HD-ABR', { htv: 2223, vtvgo: '10068' }),
  H('htv1', 1, 'HTV1', 'htv1-2631', ['#5fd68a', '#14763c'], 'HTV1-SD-ABR'),
  H('htv2', 2, 'HTV2', 'htv2-hd-2669', ['#ff9a4d', '#c2450e'], 'HTV2-HD-ABR'),
  H('htv3', 3, 'HTV3', 'htv3-2535', ['#ffd34f', '#c98806'], 'HTV3-SD-ABR'),
  H('htv4', 4, 'HTV4', 'htv-4-2528', ['#59d2d8', '#0d737f'], 'HTV4-SD-ABR', { htv: 22214 }),
  H('htv5', 5, 'HTV5 B Channel', 'htv5--bchannel-130702', ['#b98aff', '#5a2bb0'], 'HTV5-HD-ABR'),
  H('htvtt', 'Thể thao', 'HTV Thể thao', 'htv-the-thao-hd-4009', ['#6fdc5a', '#1f7d2c'], 'HTV-THETHAO-HD-1080p'),
  H('htvcgd', 'Gia đình', 'HTVC Gia đình', 'htvc-gia-dinh-full-hd-1080-2394', ['#ff8fb0', '#b32a62'], 'HTVC-GIADINH-HD-ABR'),
  H('htvcphim', 'Phim', 'HTVC Phim', 'htvc-phim-hd-2399', ['#8f9bff', '#3438b5'], 'HTVC-PHIM-HD-ABR'),
  H('htvcpn', 'Phụ nữ', 'HTVC Phụ nữ', 'htvc-phu-nu-full-hd-1080-2393', ['#f58cf0', '#8e2a9c'], 'HTVC-PHUNU-HD-ABR'),
  // Hai kênh này cần mã ký riêng của đài nên chỉ mở trang chính thức.
  H('htvcdl', 'Du lịch', 'HTVC Du lịch', 'htvc-du-lich-va-cuoc-song-full-hd-1080-2328', ['#4ddba0', '#0f7f5a']),
  H('htvctv', 'Thuần Việt', 'HTVC Thuần Việt', 'htvc-thuan-viet-2396', ['#ffb13d', '#b5540c']),
];
export const byId = (id: string) => CHANNELS.find((c) => c.id === id) ?? CHANNELS[0];
