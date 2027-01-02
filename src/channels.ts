export type Area = 'Nam' | 'Trung' | 'Bắc';
export const AREAS: Area[] = ['Nam', 'Trung', 'Bắc'];
export type Channel = { yt?: string; ytList?: string; site?: string; id: string; group: 'VTV' | 'THVL' | 'QT' | 'SCTV' | 'HTV' | 'KHAC' | 'DP' | 'XEM'; tag?: string; area?: Area; n: number | string; name: string; t360?: number; web: string; hd?: string; page?: string; htv?: number; thvl?: string; atv?: string; pageFirst?: boolean; acct?: boolean; plain?: boolean; vert?: boolean; of?: string; c: [string, string] };
export const GROUPS = [['VTV', 'Đài Truyền hình Việt Nam'], ['THVL', 'Đài Vĩnh Long'], ['HTV', 'Đài TP.HCM (HTV)'], ['QT', 'Đài nước ngoài'], ['KHAC', 'Kênh khác'], ['DP', 'Đài Địa Phương']] as const;
// Luồng riêng của đài chỉ có một mức hình (không ghi mức trong danh sách phát), đã đo là 1080p: QN3, Lào Cai, Lâm Đồng, Quảng Trị.
export const oneLevel = (u: string) => (/\/\/(live\.baoquangninh|live\.baolaocai|live\.baolamdong|tructuyen\.baoquangtri)\.vn[:/]/.test(u) ? 1080 : 0);
// 4.12.14 anh: "Bỏ nguồn vtvgo tất cả tối ưu cho tv360 bỏ thẻ vtvgo+... Bỏ đăng nhập vtvgo bỏ hoàn toàn nguồn này":
// app không còn gọi VTVgo. Kênh trước phát bằng VTVgo nay phát bằng trang kênh TV360 (chưa đăng nhập vẫn xem được),
// lịch lấy của TV360 (số kênh `t360`, đọc từ ?ch= của trang). Bỏ 8 kênh chủ đề VTVgo, nút Xem lại và thẻ VTVgo+.
export const hasStream = (c: Channel) => !!(c.hd || c.page);
// Nhóm XEM (video xem lại của VTVgo) không còn nữa; giữ hàm để các chỗ cũ vẫn đúng.
export const isReplay = (c: Channel) => c.group === 'XEM';
// Số kênh TV360 (để lấy lịch): ghi riêng, hoặc đọc từ ?ch= của trang kênh TV360.
const soCh = (u: string) => (is360(u) ? +(u.match(/[?&]ch=(\d+)/)?.[1] ?? 0) : 0);
export const hasEpg = (c: Channel) => !!(chTv360(c) || c.htv || c.thvl || c.atv);
// 4.6.8: trang kênh VTV bên TV360 (Cài đặt > Nguồn phát VTV). Chưa đăng nhập TV360 chỉ xem được VTV1 và VTV5 (dò 20/12/2026).
const T360: Record<string, string> = { vtv1: 'vtv1?ch=2', vtv2: 'vtv2?ch=3', vtv3: 'vtv3?ch=4', vtv4: 'vtv4?ch=108', vtv5: 'vtv5?ch=110', vtv6: 'vtv6?ch=10043', vtv7: 'vtv7?ch=6', vtv8: 'vtv8?ch=115', vtv9: 'vtv9?ch=8', vtv10: 'vtv10?ch=98',
  // 4.7.1: kênh HTV bên TV360 (Cài đặt > Nguồn phát HTV), mã dò trên m.tv360.vn/tv ngày 23/12/2026. HTV5 không có trên TV360; HTVC Phim thì trang web TV360 báo chỉ xem được bằng app (26/12/2026).
  htv7: 'htv7-hd?ch=193', htv9: 'htv9-hd?ch=194', htv1: 'htv1?ch=190', htv2: 'htv2?ch=191', htv3: 'htv3?ch=192', htv4: 'htv4?ch=9',
  htvtt: 'htv-the-thao?ch=195', htvcgd: 'htvc-gia-dinh?ch=11', htvcpn: 'htvc-phu-nu?ch=12',
  // Cài đặt > Nguồn phát THVL: cả 5 kênh 1080p, không cần đăng nhập (đo 26/12/2026).
  thvl1: 'vinh-long-1?ch=25', thvl2: 'vinh-long-2?ch=26', thvl3: 'vinh-long-3?ch=219', thvl4: 'vinh-long-4?ch=220', thvl5: 'vinh-long-5?ch=91' };
export const tv360Url = (id: string) => (T360[id] ? `https://m.tv360.vn/tv/${T360[id]}` : '');
export const chTv360 = (c: Channel) => c.t360 || soCh(c.web) || soCh(tv360Url(c.id)) || soCh(dai360(c.id));
// Đài tỉnh và QPVN: luồng của đài và VTVgo miễn phí chỉ 720p, trang TV360 phát 1080p, chưa đăng nhập vẫn xem được
// (đo từng kênh 26/12/2026: so hình với luồng cũ, đúng logo đài). App mở TV360 trước, không lên thì về nguồn cũ.
const DAI360: Record<string, string> = {
  atv1: 'an-giang-1?ch=66', atv2: 'an-giang-2?ch=35', dp133: 'dong-thap-1?ch=54', dp218: 'ca-mau?ch=46', dp255: 'tay-ninh-1?ch=72',
  dp234: 'dong-nai-1?ch=53', dn2: 'dong-nai?ch=255', dp127: 'hue?ch=63', dp125: 'khanh-hoa?ch=65', dp333: 'ha-tinh?ch=58', dp181: 'thanh-hoa?ch=89',
  dp111: 'ha-noi-1?ch=33', dp17: 'ha-noi-2?ch=34', dp229: 'phu-tho?ch=77', dp238: 'thai-nguyen?ch=88', dp235: 'tuyen-quang?ch=92',
  dp555: 'cao-bang?ch=48', dp228: 'lai-chau?ch=68', qpvn: 'qpvn-hd?ch=19' };
export const dai360 = (id: string) => (DAI360[id] ? `https://m.tv360.vn/tv/${DAI360[id]}` : '');
export const is360 = (url: string) => /^https:\/\/(m\.)?tv360\.vn\//.test(url);
const V = (n: number, c: [string, string], hd?: string): Channel => ({ id: `vtv${n}`, group: 'VTV', n, name: `VTV${n}`, web: tv360Url(`vtv${n}`), hd, c });
// THVL2-5: đài khoá luồng bằng khoá riêng (drm.thvli.vn) nên phát bằng trình phát trên trang THVLi. `thvl` là mã kênh để lấy lịch.
const T = (n: number, c: [string, string], thvl?: string): Channel => ({ thvl, id: `thvl${n}`, group: 'THVL', n, name: `THVL${n}`, web: `https://www.thvli.vn/live/thvl${n}-hd`, c });
// HTV: trang xem công khai htvc.com.vn ghi sẵn địa chỉ luồng trong trang; `cdn` là địa chỉ đó, dùng khi không đọc được trang.
const htvc = (slug: string) => `https://htvc.com.vn/xem-kenh-${slug}.html`;
const H = (id: string, n: number | string, name: string, slug: string, c: [string, string], cdn?: string, more: Partial<Channel> = {}): Channel => ({ id, group: 'HTV', n, name, web: htvc(slug), page: cdn && htvc(slug), hd: cdn && `https://1011154949.vnns.net/CDN-FPT/${cdn}/playlist.m3u8`, c, ...more });
// `atv` là mã kênh trên trang angiangtv.vn, dùng cho ô chọn kênh và lịch.
const A = (n: number, atv: string, c: [string, string]): Channel => ({ id: `atv${n}`, group: 'DP', tag: 'ATV', area: 'Nam', n, name: `An Giang ${n}`, atv, web: `https://angiangtv.vn/#xt=${atv}`, c });

// Đài tỉnh, thành: trang kênh TV360 (4.12.14, trước là VTVgo); đài nào có luồng riêng của đài (DAI) thì phát luồng đó trước.
const HUES: [string, string][] = [['#4fb3ff', '#1257b8'], ['#ffb13d', '#c2540c'], ['#5fd3c4', '#0c7c78'], ['#ff7aa8', '#b3225f'], ['#7ed957', '#23803a'], ['#c07bff', '#6427b8'], ['#ff8552', '#b8321a'], ['#8f9bff', '#3a3fc2']];
// 4.7.0: luồng 1080p trên trang của chính đài (đo 20/12/2026), VTVgo chỉ 720p để dự phòng.
const DAI: Record<string, string> = {
  '175': 'https://live.mediatech.vn/live/285b59a111d76974225a8e3004bfc31a509/playlist.m3u8', // Đà Nẵng 1
  '121': 'https://live.mediatech.vn/live/2859591eef2e92249b682db021f4247c364/playlist.m3u8', // Nghệ An
  '183': 'https://live.mediatech.vn/live/28597f8fd7ea5064d0f84ab00b3699dfd86/playlist.m3u8', // Ninh Bình
  '145_nb': 'https://live.mediatech.vn/live/285aaa79b4b265a457d81bb72bc32e2c114/playlist.m3u8', // Quảng Ngãi
  '230': 'https://live.mediatech.vn/live/2855dfeccb7f49a41a2b0441b3bfeda413c/playlist.m3u8', // Điện Biên
  '219': 'https://live.mediatech.vn/live/285f5f227e988ab4445a2138091d3d62e8d/playlist.m3u8', // Bắc Ninh
  '444': 'https://cdn.thhp.vn/live/285a4c99665fdf84e94956c66bc7dc7eb5d/playlist.m3u8', // Hải Phòng
  '321': 'https://stream.langsontv.vn/live/285c78da0c246524c90917842f8de03bd21/playlist.m3u8', // Lạng Sơn
  '119': 'https://cdn.baoquangninh.vn/live/285f5e4256ea38d48eebdc6175909c847fe/playlist.m3u8', // Quảng Ninh 1
  '120': 'https://live.baoquangninh.vn/qtvlive/tv3live.m3u8', // Quảng Ninh 3
  '254': 'https://cdn.sonlatv.vn/live/28595222e707a364251b8724717894baa46/playlist.m3u8', // Sơn La
  '247': 'https://live.baolaocai.vn/channel2/stream.m3u8', // Lào Cai
  '224': 'https://live.baolamdong.vn/ltv1/index.m3u8', // Lâm Đồng
  '236': 'https://tructuyen.baoquangtri.vn:5443/LiveApp/streams/20VcR6dL2B9Krwob13486956694488871.m3u8', // Quảng Trị
};
// Đài tỉnh phát 1080p (đo 20/12/2026; Cần Thơ 3 đo 23/12/2026): ô kênh có nhãn "1080p" nhỏ ở góc phải trên.
const FHD = new Set([...Object.keys(DAI).map((k) => `dp${k}`), 'dp243', 'ct2', 'ct3', 'dnrt2', 'dp221', 'dp185', 'thdt2', ...Object.keys(DAI360), 't360-hp3', 't360-ktv1', 't360-ld2']); // 4.8.0: Đồng Tháp 2 (Miền Tây 2) phát 1080p từ TV360
export const is1080 = (c: { id: string }) => FHD.has(c.id);
const t3 = (slug: string) => `https://m.tv360.vn/tv/${slug}`;
const P = (area: Area, list: string): Channel[] =>
  list.trim().split('\n').map((l) => {
    // mã cũ (VTVgo) giữ làm id để không mất yêu thích; `slug` là trang kênh TV360
    const [ma, slug, tag, name, short] = l.trim().split('|');
    return { id: `dp${ma}`, group: 'DP', area, tag, n: short ?? name, name, web: t3(slug), hd: DAI[ma], c: HUES[[...slug].reduce((s, x) => s + x.charCodeAt(0), 0) % HUES.length] };
  });

// Kênh thứ hai, thứ ba chỉ có luồng công khai trên trang của chính đài.
const S = (id: string, area: Area, tag: string, name: string, short: string, web: string, hd: string, c: [string, string]): Channel => ({ id, group: 'DP', area, tag, n: short, name, web, hd, c });

const N = (list: string): Channel[] =>
  list.trim().split('\n').map((l, i) => {
    const [id, slug, name, short] = l.trim().split('|');
    return { id, group: 'QT', tag: 'TV360', n: short, name, web: t3(slug), c: HUES[i % HUES.length] };
  });
const K = (list: string): Channel[] =>
  list.trim().split('\n').map((l) => {
    const [id, slug, name, short, a, b] = l.trim().split('|');
    return { id, group: 'KHAC', n: short, name, web: t3(slug), c: [a, b] };
  });

export const CHANNELS: Channel[] = [
  // Địa chỉ nhúng công khai của vtv.vn, tự chuyển tới luồng 1080p.
  V(1, ['#ff5a4d', '#b3121d'], 'https://ovp.sohatv.vn/embed?v=JnTu3cwriGGFMFAv'),
  V(2, ['#4fb3ff', '#1257b8']),
  V(3, ['#ffb13d', '#d4540c']),
  V(4, ['#5fd3c4', '#0c7c78']),
  V(5, ['#7ed957', '#23803a']),
  V(6, ['#c07bff', '#6427b8']),
  V(7, ['#ffd84a', '#c98a06']),
  V(8, ['#54c8ff', '#0f6f9e']),
  V(9, ['#ff7aa8', '#b3225f']),
  V(10, ['#8f9bff', '#3a3fc2']),
  // THVL1: trang THVLi có 1080p, người xem chọn xem trang trước.
  { ...T(1, ['#ff8552', '#b8321a']), pageFirst: true },
  T(2, ['#4ddba0', '#0f7f5a'], 'bc60bddb-99ac-416e-be26-eb4d0852f5cc'),
  T(3, ['#5aa9ff', '#2446b5'], 'f2ad2726-d315-4612-b78d-746721788fc8'),
  T(4, ['#f58cf0', '#8e2a9c'], '442692d6-c296-4835-b060-72c4cd235bd2'),
  T(5, ['#ffc65a', '#a8620c'], '5c9cd592-478d-4c76-b515-82ff0724065e'),
  H('htv7', 7, 'HTV7', 'htv7-hd-256', ['#ff6b5e', '#b01a2c'], 'HTV7-HD-1080p', { htv: 2221 }),
  H('htv9', 9, 'HTV9', 'htv9-hd-2667', ['#4aa8ff', '#1450b0'], 'HTV9-HD-ABR', { htv: 2223 }),
  H('htv1', 1, 'HTV1', 'htv1-2631', ['#5fd68a', '#14763c'], 'HTV1-SD-ABR'),
  H('htv2', 2, 'HTV2', 'htv2-hd-2669', ['#ff9a4d', '#c2450e'], 'HTV2-HD-ABR'),
  H('htv3', 3, 'HTV3', 'htv3-2535', ['#ffd34f', '#c98806'], 'HTV3-SD-ABR'),
  H('htv4', 4, 'HTV4', 'htv-4-2528', ['#59d2d8', '#0d737f'], 'HTV4-SD-ABR', { htv: 22214 }),
  H('htv5', 5, 'HTV5 B Channel', 'htv5--bchannel-130702', ['#b98aff', '#5a2bb0'], 'HTV5-HD-ABR'),
  H('htvtt', 'Thể thao', 'HTV Thể thao', 'htv-the-thao-hd-4009', ['#6fdc5a', '#1f7d2c'], 'HTV-THETHAO-HD-1080p'),
  H('htvcgd', 'Gia đình', 'HTVC Gia đình', 'htvc-gia-dinh-full-hd-1080-2394', ['#ff8fb0', '#b32a62'], 'HTVC-GIADINH-HD-ABR'),
  H('htvcphim', 'Phim', 'HTVC Phim', 'htvc-phim-hd-2399', ['#8f9bff', '#3438b5'], 'HTVC-PHIM-HD-ABR'),
  H('htvcpn', 'Phụ nữ', 'HTVC Phụ nữ', 'htvc-phu-nu-full-hd-1080-2393', ['#f58cf0', '#8e2a9c'], 'HTVC-PHUNU-HD-ABR'),
  // Kênh khác: ANTV, QPVN, VTV5 vùng; 4.12.14 phát bằng trang TV360 (dò 02/01/2027), bỏ 8 kênh chủ đề VTVgo.
  ...K(`
    antv|antv?ch=20|ANTV|ANTV|#5aa9ff|#1d4fb0
    qpvn|qpvn-hd?ch=19|QPVN|QPVN|#7ed957|#23803a
    vtv5tnb|vtv5-tay-nam-bo?ch=157|VTV5 Tây Nam Bộ|VTV5 TNB|#ffb13d|#c2540c
    vtv5tn|vtv5-tay-nguyen?ch=207|VTV5 Tây Nguyên|VTV5 TN|#ff8552|#b8321a`),
  // An Giang 1 và 2 phát bằng TV360; An Giang 3 máy chủ của đài chỉ cho phát từ trang angiangtv.vn.
  A(1, 'TV', ['#5fd68a', '#14763c']),
  A(2, 'TV3', ['#ff7f6a', '#b3202d']),
  A(3, 'TV2', ['#5aa9ff', '#1d4fb0']),
  ...P('Nam', '133|dong-thap-1?ch=54|THĐT|Đồng Tháp 1|Đồng Tháp 1'),
  // 4.7.9 anh: Miền Tây 2 (Đồng Tháp 2) phát bằng trang TV360 1080p (luồng thdt.vn cũ thấp hơn); giữ mã thdt2 để không mất yêu thích.
  { id: 'thdt2', group: 'DP', area: 'Nam', tag: 'THĐT', n: 'Miền Tây', name: 'Đồng Tháp 2', web: t3('dong-thap-2?ch=90'), c: ['#7ed957', '#23803a'] },
  // 4.6.6: trang canthotv.vn phát 1080p (VTVgo chỉ 720p), VTVgo để dự phòng.
  ...P('Nam', '243|can-tho-1?ch=47|THTPCT|Cần Thơ 1|Cần Thơ 1').map((c) => ({ ...c, hd: 'https://cdn.canthotv.vn/CT1/ngrp:cantho1_all/playlist.m3u8' })),
  { ...S('ct2', 'Nam', 'THTPCT', 'Cần Thơ 2', 'Cần Thơ 2', 'https://canthotv.vn/can-tho-2/', 'https://cdn.canthotv.vn/CT2/ngrp:cantho2_all/playlist.m3u8', ['#ff8552', '#b8321a']), t360: 61 },
  { ...S('ct3', 'Nam', 'THTPCT', 'Cần Thơ 3', 'Cần Thơ 3', 'https://canthotv.vn/can-tho-3/', 'https://cdn.canthotv.vn/CT3/ngrp:cantho3_all/playlist.m3u8', ['#ff7aa8', '#b3225f']), t360: 84 },
  ...P('Nam', `
    218|ca-mau?ch=46|CTV|Cà Mau
    255|tay-ninh-1?ch=72|TN|Tây Ninh 1|Tây Ninh
    234|dong-nai-1?ch=53|ĐN|Đồng Nai 1|Đồng Nai 1`),
  S('dn2', 'Nam', 'ĐN', 'Đồng Nai 2', 'Đồng Nai 2', 'https://baodongnai.com.vn/', 'https://cdn-hls.mediatech.vn/hls/raventiger-1578/dongnai/tv2live/source.m3u8', ['#5aa9ff', '#1d4fb0']),
  ...P('Trung', '175|da-nang-1?ch=49|DNRT|Đà Nẵng 1|Đà Nẵng 1'),
  { ...S('dnrt2', 'Trung', 'DNRT', 'Đà Nẵng 2', 'Đà Nẵng 2', 'https://danangtv.vn/', 'https://live.mediatech.vn/live/2859145290d0d7947ef88b6240123b62474/playlist.m3u8', ['#ffb13d', '#c2540c']), t360: 80 },
  ...P('Trung', `
    127|hue?ch=63|HUE|Huế
    125|khanh-hoa?ch=65|KTV|Khánh Hòa
    224|lam-dong-1?ch=69|LTV|Lâm Đồng
    221|dak-lak?ch=51|DRT|Đắk Lắk
    223|gia-lai?ch=55|GLTV|Gia Lai
    145_nb|quang-ngai?ch=81|PTQ|Quảng Ngãi 1|Quảng Ngãi
    236|quang-tri?ch=83|QRTV|Quảng Trị
    333|ha-tinh?ch=58|HTTV|Hà Tĩnh
    121|nghe-an?ch=74|NTV|Nghệ An
    181|thanh-hoa?ch=89|TTV|Thanh Hóa`),
  ...P('Bắc', `
    111|ha-noi-1?ch=33|HÀ NỘI|Hà Nội 1|1
    17|ha-noi-2?ch=34|HÀ NỘI|Hà Nội 2|2
    444|hai-phong?ch=60|THP|Hải Phòng
    119|quang-ninh-1?ch=82|QTV|Quảng Ninh 1|1
    120|quang-ninh-3?ch=134|QTV|Quảng Ninh 3|3
    219|bac-ninh?ch=39|BTV|Bắc Ninh
    185|hung-yen?ch=64|HY|Hưng Yên
    183|ninh-binh?ch=75|NB|Ninh Bình
    229|phu-tho?ch=77|PTV|Phú Thọ
    238|thai-nguyen?ch=88|TN|Thái Nguyên
    235|tuyen-quang?ch=92|TTV|Tuyên Quang
    321|lang-son?ch=70|LSTV|Lạng Sơn
    555|cao-bang?ch=48|CRTV|Cao Bằng
    247|lao-cai?ch=71|THLC|Lào Cai
    228|lai-chau?ch=68|LTV|Lai Châu
    230|dien-bien?ch=52|ĐTV|Điện Biên
    254|son-la?ch=85|STV|Sơn La`),
  // 4.7.7: nhóm Đài nước ngoài (sau HTV): SCTV6, SCTV2 và các đài nước ngoài miễn phí trên TV360 (không lấy kênh VIP).
  // Phát bằng trang kênh của TV360 như HTV1-4. Thử 23/12/2026 trên PC chưa đăng nhập: đều chạy 1080p (France 24 tiếng Pháp 576p);
  // HGTV khoá bản quyền (DRM) nên PC không thử được.
  ...N(`
    nn-sctv6|sctv6?ch=232|SCTV6|SCTV6
    nn-sctv2|sctv2-today-tv?ch=201|SCTV2 Today TV|SCTV2
    nn-cna|channel-news-asia?ch=112|CNA|CNA
    nn-nhk|nhk?ch=106|NHK World|NHK
    nn-kbs|kbs-world?ch=213|KBS World|KBS
    nn-arirang|arirang?ch=111|Arirang|Arirang
    nn-dw|dw?ch=109|DW|DW
    nn-f24|france-24?ch=96|France 24|France 24
    nn-f24fr|france-24-sd?ch=10007|France 24 Français|F24 FR
    nn-tv5|tv5?ch=9852|TV5Monde|TV5
    nn-cnbc|cnbc?ch=9855|CNBC|CNBC
    nn-history|history-hd?ch=9856|History|History
    nn-outdoor|outdoor-hd?ch=216|Outdoor Channel|Outdoor
    nn-hgtv|hgtv?ch=99|HGTV|HGTV
    nn-afn|afn-hd?ch=215|Asian Food Network|AFN
    nn-kix|kix?ch=9901|Kix|Kix
    nn-davinci|davinci-hd?ch=214|Da Vinci|Da Vinci`),
];
// 4.7.7: đài tỉnh TV360 có mà app chưa có: chèn ngay sau đài cùng tỉnh, phát bằng trang kênh của TV360.
([
  ['dp444', { id: 't360-hp3', group: 'DP', area: 'Bắc', tag: 'THP', n: 'Hải Phòng 3', name: 'Hải Phòng 3', web: t3('hai-phong-3?ch=59'), c: ['#ff8552', '#b8321a'] }],
  ['dp125', { id: 't360-ktv1', group: 'DP', area: 'Trung', tag: 'KTV', n: 'KTV1', name: 'Khánh Hòa 1', web: t3('khanh-hoa-1?ch=76'), c: ['#4fb3ff', '#1257b8'] }],
  ['dp224', { id: 't360-ld2', group: 'DP', area: 'Trung', tag: 'LTV', n: 'Lâm Đồng 2', name: 'Lâm Đồng 2', web: t3('lam-dong-2?ch=45'), c: ['#7ed957', '#23803a'] }],
  ['dn2', { id: 't360-btv6', group: 'DP', area: 'Nam', tag: 'BTV', n: 'BTV6', name: 'BTV6 (Bình Dương)', web: t3('btv6?ch=9838'), c: ['#5aa9ff', '#1d4fb0'] }],
] as [string, Channel][]).forEach(([after, ch]) => CHANNELS.splice(CHANNELS.findIndex((c) => c.id === after) + 1, 0, ch));

export const byId = (id: string) => CHANNELS.find((c) => c.id === id) ?? CHANNELS[0];
