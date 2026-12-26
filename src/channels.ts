export type Area = 'Nam' | 'Trung' | 'Bắc';
export const AREAS: Area[] = ['Nam', 'Trung', 'Bắc'];
export type Channel = { yt?: string; ytList?: string; site?: string; id: string; group: 'VTV' | 'THVL' | 'QT' | 'SCTV' | 'HTV' | 'KHAC' | 'DP' | 'XEM'; tag?: string; area?: Area; n: number | string; name: string; vtvgo?: string; web: string; hd?: string; page?: string; htv?: number; thvl?: string; atv?: string; pageFirst?: boolean; acct?: boolean; plain?: boolean; vert?: boolean; of?: string; c: [string, string] };
export const GROUPS = [['VTV', 'Đài Truyền hình Việt Nam'], ['THVL', 'Đài Vĩnh Long'], ['HTV', 'Đài TP.HCM (HTV)'], ['QT', 'Đài nước ngoài'], ['KHAC', 'Kênh khác'], ['DP', 'Đài Địa Phương']] as const;
// Luồng riêng của đài chỉ có một mức hình (không ghi mức trong danh sách phát), đã đo là 1080p: QN3, Lào Cai, Lâm Đồng, Quảng Trị.
export const oneLevel = (u: string) => (/\/\/(live\.baoquangninh|live\.baolaocai|live\.baolamdong|tructuyen\.baoquangtri)\.vn[:/]/.test(u) ? 1080 : 0);
export const hasStream = (c: Channel) => !!(c.vtvgo || c.hd || c.page);
// Kênh chủ đề FAST của VTVgo phát lặp kho chương trình, không có lịch.
export const isFast = (c: Channel) => !!c.vtvgo?.startsWith('vtvgo-fast');
// Video xem lại / video theo yêu cầu của VTVgo (tab VTVgo+, nút Xem lại trong Lịch chiếu): không nằm trong danh sách kênh.
export const isReplay = (c: Channel) => c.group === 'XEM';
export const hasEpg = (c: Channel) => !isFast(c) && !isReplay(c) && !!(c.vtvgo || c.htv || c.thvl || c.atv);

const go = (slug: string) => `https://vtvgo.vn/channel/${slug}`;
// 4.6.8: trang kênh VTV bên TV360 (Cài đặt > Nguồn phát VTV). Chưa đăng nhập TV360 chỉ xem được VTV1 và VTV5 (dò 20/12/2026).
const T360: Record<string, string> = { vtv1: 'vtv1?ch=2', vtv2: 'vtv2?ch=3', vtv3: 'vtv3?ch=4', vtv4: 'vtv4?ch=108', vtv5: 'vtv5?ch=110', vtv6: 'vtv6?ch=10043', vtv7: 'vtv7?ch=6', vtv8: 'vtv8?ch=115', vtv9: 'vtv9?ch=8', vtv10: 'vtv10?ch=98',
  // 4.7.1: kênh HTV bên TV360 (Cài đặt > Nguồn phát HTV), mã dò trên m.tv360.vn/tv ngày 23/12/2026. HTV5 không có trên TV360; HTVC Phim thì trang web TV360 báo chỉ xem được bằng app (26/12/2026).
  htv7: 'htv7-hd?ch=193', htv9: 'htv9-hd?ch=194', htv1: 'htv1?ch=190', htv2: 'htv2?ch=191', htv3: 'htv3?ch=192', htv4: 'htv4?ch=9',
  htvtt: 'htv-the-thao?ch=195', htvcgd: 'htvc-gia-dinh?ch=11', htvcpn: 'htvc-phu-nu?ch=12',
  // Cài đặt > Nguồn phát THVL: cả 5 kênh 1080p, không cần đăng nhập (đo 26/12/2026).
  thvl1: 'vinh-long-1?ch=25', thvl2: 'vinh-long-2?ch=26', thvl3: 'vinh-long-3?ch=219', thvl4: 'vinh-long-4?ch=220', thvl5: 'vinh-long-5?ch=91' };
export const tv360Url = (id: string) => (T360[id] ? `https://m.tv360.vn/tv/${T360[id]}` : '');
// Đài tỉnh và QPVN: luồng của đài và VTVgo miễn phí chỉ 720p, trang TV360 phát 1080p, chưa đăng nhập vẫn xem được
// (đo từng kênh 26/12/2026: so hình với luồng cũ, đúng logo đài). App mở TV360 trước, không lên thì về nguồn cũ.
const DAI360: Record<string, string> = {
  atv1: 'an-giang-1?ch=66', atv2: 'an-giang-2?ch=35', dp133: 'dong-thap-1?ch=54', dp218: 'ca-mau?ch=46', dp255: 'tay-ninh-1?ch=72',
  dp234: 'dong-nai-1?ch=53', dn2: 'dong-nai?ch=255', dp127: 'hue?ch=63', dp125: 'khanh-hoa?ch=65', dp333: 'ha-tinh?ch=58', dp181: 'thanh-hoa?ch=89',
  dp111: 'ha-noi-1?ch=33', dp17: 'ha-noi-2?ch=34', dp229: 'phu-tho?ch=77', dp238: 'thai-nguyen?ch=88', dp235: 'tuyen-quang?ch=92',
  dp555: 'cao-bang?ch=48', dp228: 'lai-chau?ch=68', qpvn: 'qpvn-hd?ch=19' };
export const dai360 = (id: string) => (DAI360[id] ? `https://m.tv360.vn/tv/${DAI360[id]}` : '');
export const is360 = (url: string) => /^https:\/\/(m\.)?tv360\.vn\//.test(url);
const V = (n: number, vtvgo: string, c: [string, string], hd?: string): Channel => ({ id: `vtv${n}`, group: 'VTV', n, name: `VTV${n}`, vtvgo, web: go(`vtv${n}`), hd, c });
// THVL2-5: đài khoá luồng bằng khoá riêng (drm.thvli.vn) nên phát bằng trình phát trên trang THVLi. `thvl` là mã kênh để lấy lịch.
const T = (n: number, c: [string, string], thvl?: string): Channel => ({ thvl, id: `thvl${n}`, group: 'THVL', n, name: `THVL${n}`, web: `https://www.thvli.vn/live/thvl${n}-hd`, c });
// HTV: trang xem công khai htvc.com.vn ghi sẵn địa chỉ luồng trong trang; `cdn` là địa chỉ đó, dùng khi không đọc được trang.
const htvc = (slug: string) => `https://htvc.com.vn/xem-kenh-${slug}.html`;
const H = (id: string, n: number | string, name: string, slug: string, c: [string, string], cdn?: string, more: Partial<Channel> = {}): Channel => ({ id, group: 'HTV', n, name, web: htvc(slug), page: cdn && htvc(slug), hd: cdn && `https://1011154949.vnns.net/CDN-FPT/${cdn}/playlist.m3u8`, c, ...more });
// `atv` là mã kênh trên trang angiangtv.vn, dùng cho ô chọn kênh và lịch.
const A = (n: number, atv: string, c: [string, string], vtvgo?: string): Channel => ({ id: `atv${n}`, group: 'DP', tag: 'ATV', area: 'Nam', n, name: `An Giang ${n}`, vtvgo, atv, web: `https://angiangtv.vn/#xt=${atv}`, c });

// Đài tỉnh, thành có trên VTVgo, luồng miễn phí không khoá.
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
const P = (area: Area, list: string): Channel[] =>
  list.trim().split('\n').map((l) => {
    const [vtvgo, slug, tag, name, short] = l.trim().split('|');
    return { id: `dp${vtvgo}`, group: 'DP', area, tag, n: short ?? name, name, vtvgo, web: go(slug), hd: DAI[vtvgo], c: HUES[[...slug].reduce((s, x) => s + x.charCodeAt(0), 0) % HUES.length] };
  });

// Kênh thứ hai, thứ ba chỉ có luồng công khai trên trang của chính đài.
const S = (id: string, area: Area, tag: string, name: string, short: string, web: string, hd: string, c: [string, string]): Channel => ({ id, group: 'DP', area, tag, n: short, name, web, hd, c });

const t3 = (slug: string) => `https://m.tv360.vn/tv/${slug}`;
const N = (list: string): Channel[] =>
  list.trim().split('\n').map((l, i) => {
    const [id, slug, name, short] = l.trim().split('|');
    return { id, group: 'QT', tag: 'TV360', n: short, name, web: t3(slug), c: HUES[i % HUES.length] };
  });
const K = (list: string): Channel[] =>
  list.trim().split('\n').map((l) => {
    const [id, vtvgo, slug, name, short, a, b] = l.trim().split('|');
    return { id, group: 'KHAC', n: short, name, vtvgo, web: go(slug), c: [a, b] };
  });

// 2.8: bỏ nhóm Kênh nước ngoài và Kênh SCTV (thuộc gói cao hơn PLUS). Giữ hàm Q/SC để dễ thêm lại.
// Kênh nước ngoài của gói VTV GO PLUS (đo 16/12/2026): cả 21 kênh khóa DRM FairPlay của hãng, app không giải khóa
// nên không phát bằng trình phát của app; app mở trang VTVgo của kênh (đã đăng nhập ở Tài khoản VTVgo) để chính trang phát.
// `vtvgo` chỉ để lấy lịch. plain (2.7): trang khóa bản quyền nên app nhúng nguyên trang web, không chèn gì vào video.
// `vtvgo` chỉ để lấy lịch. Cần tài khoản (acct): chưa liên kết thì ô mờ và nhắc liên kết.
// Kênh SCTV (2.8, người xem muốn nhóm riêng dưới Kênh nước ngoài): trên VTVgo thuộc gói One VTV Max, phát bằng nguyên
// trang VTVgo như kênh nước ngoài, không lấy link thẳng. `vtvgo` là mã kênh để lấy lịch.
const SC = (list: string): Channel[] =>
  list.trim().split('\n').map((l, i) => {
    const [vtvgo, slug, name] = l.trim().split('|');
    return { id: `sctv-${vtvgo.slice(4)}`, group: 'SCTV', n: name, name, vtvgo, web: go(slug), acct: true, plain: true, c: HUES[i % HUES.length] };
  });
const Q = (list: string): Channel[] =>
  list.trim().split('\n').map((l, i) => {
    const [vtvgo, slug, name] = l.trim().split('|');
    return { id: `qt-${slug}`, group: 'QT', n: name, name, vtvgo, web: go(slug), acct: true, plain: true, c: HUES[i % HUES.length] };
  });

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
  // THVL1: trang THVLi có 1080p (VTVgo miễn phí chỉ 720p), người xem chọn xem trang trước; VTVgo để dự phòng.
  { ...T(1, ['#ff8552', '#b8321a']), vtvgo: '10009', pageFirst: true },
  T(2, ['#4ddba0', '#0f7f5a'], 'bc60bddb-99ac-416e-be26-eb4d0852f5cc'),
  T(3, ['#5aa9ff', '#2446b5'], 'f2ad2726-d315-4612-b78d-746721788fc8'),
  T(4, ['#f58cf0', '#8e2a9c'], '442692d6-c296-4835-b060-72c4cd235bd2'),
  T(5, ['#ffc65a', '#a8620c'], '5c9cd592-478d-4c76-b515-82ff0724065e'),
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
  // Kênh khác (bản 2.0): kênh miễn phí nói tiếng Việt trên VTVgo, đã thử phát 16/12/2026 (xem kenh-khac.md).
  ...K(`
    antv|89|truyen-hinh-cong-an-nhan-dan|ANTV|ANTV|#5aa9ff|#1d4fb0
    qpvn|103|truyen-hinh-quoc-phong-viet-nam|QPVN|QPVN|#7ed957|#23803a
    vtv5tnb|7|vtv5-tay-nam-bo|VTV5 Tây Nam Bộ|VTV5 TNB|#ffb13d|#c2540c
    vtv5tn|163|vtv5-tay-nguyen|VTV5 Tây Nguyên|VTV5 TN|#ff8552|#b8321a
    fvuive|vtvgo-fast-vui-ve|vtvgo-vui-ve|VTVgo Vui vẻ|Vui vẻ|#ffd84a|#c98a06
    fphim|vtvgo-fast-phim-truyen|vtvgo-phim-truyen|VTVgo Phim truyện|Phim|#8f9bff|#3a3fc2
    ftailieu|vtvgo-fast-tai-lieu|vtvgo-phim-tai-lieu|VTVgo Phim tài liệu|Tài liệu|#5fd3c4|#0c7c78
    fcanhac|vtvgo-fast-ca-nhac|vtvgo-ca-nhac|VTVgo Ca nhạc|Ca nhạc|#ff7aa8|#b3225f
    fgameshow|vtvgo-fast-game-show|vtvgo-game-show|VTVgo Game show|Game show|#c07bff|#6427b8
    fdulich|vtvgo-fast-du-lich|vtvgo-du-lich-trai-nghiem-kham-pha|VTVgo Du lịch|Du lịch|#54c8ff|#0f6f9e
    fsuckhoe|vtvgo-fast-suc-khoe-nguoi-gia|vtvgo-suc-khoe|VTVgo Sức khỏe|Sức khỏe|#4ddba0|#0f7f5a
    fthieunhi|vtvgo-fast-thieu-nhi|vtvgo-thieu-nhi|VTVgo Thiếu nhi|Thiếu nhi|#f58cf0|#8e2a9c`),
  // An Giang 1 có trên VTVgo. An Giang 2 và 3 máy chủ của đài chỉ cho phát từ trang angiangtv.vn.
  A(1, 'TV', ['#5fd68a', '#14763c'], '231'),
  A(2, 'TV3', ['#ff7f6a', '#b3202d']),
  A(3, 'TV2', ['#5aa9ff', '#1d4fb0']),
  ...P('Nam', '133|truyen-hinh-dong-thap-1|THĐT|Đồng Tháp 1|Đồng Tháp 1'),
  // 4.7.9 anh: Miền Tây 2 (Đồng Tháp 2) phát bằng trang TV360 1080p (luồng thdt.vn cũ thấp hơn); giữ mã thdt2 để không mất yêu thích.
  { id: 'thdt2', group: 'DP', area: 'Nam', tag: 'THĐT', n: 'Miền Tây', name: 'Đồng Tháp 2', web: t3('dong-thap-2?ch=90'), c: ['#7ed957', '#23803a'] },
  // 4.6.6: trang canthotv.vn phát 1080p (VTVgo chỉ 720p), VTVgo để dự phòng.
  ...P('Nam', '243|truyen-hinh-can-tho-1|THTPCT|Cần Thơ 1|Cần Thơ 1').map((c) => ({ ...c, hd: 'https://cdn.canthotv.vn/CT1/ngrp:cantho1_all/playlist.m3u8' })),
  S('ct2', 'Nam', 'THTPCT', 'Cần Thơ 2', 'Cần Thơ 2', 'https://canthotv.vn/can-tho-2/', 'https://cdn.canthotv.vn/CT2/ngrp:cantho2_all/playlist.m3u8', ['#ff8552', '#b8321a']),
  S('ct3', 'Nam', 'THTPCT', 'Cần Thơ 3', 'Cần Thơ 3', 'https://canthotv.vn/can-tho-3/', 'https://cdn.canthotv.vn/CT3/ngrp:cantho3_all/playlist.m3u8', ['#ff7aa8', '#b3225f']),
  ...P('Nam', `
    218|truyen-hinh-ca-mau|CTV|Cà Mau
    255|truyen-hinh-tay-ninh-1|TN|Tây Ninh 1|Tây Ninh
    234|truyen-hinh-dong-nai-1|ĐN|Đồng Nai 1|Đồng Nai 1`),
  S('dn2', 'Nam', 'ĐN', 'Đồng Nai 2', 'Đồng Nai 2', 'https://baodongnai.com.vn/', 'https://cdn-hls.mediatech.vn/hls/raventiger-1578/dongnai/tv2live/source.m3u8', ['#5aa9ff', '#1d4fb0']),
  ...P('Trung', '175|truyen-hinh-da-nang-1|DNRT|Đà Nẵng 1|Đà Nẵng 1'),
  S('dnrt2', 'Trung', 'DNRT', 'Đà Nẵng 2', 'Đà Nẵng 2', 'https://danangtv.vn/', 'https://live.mediatech.vn/live/2859145290d0d7947ef88b6240123b62474/playlist.m3u8', ['#ffb13d', '#c2540c']),
  ...P('Trung', `
    127|dai-ptth-tinh-thua-thien-hue|HUE|Huế
    125|truyen-hinh-khanh-hoa|KTV|Khánh Hòa
    224|truyen-hinh-lam-dong|LTV|Lâm Đồng
    221|truyen-hinh-dak-lak|DRT|Đắk Lắk
    223|truyen-hinh-gia-lai|GLTV|Gia Lai
    145_nb|truyen-hinh-quang-ngai-1|PTQ|Quảng Ngãi 1|Quảng Ngãi
    236|truyen-hinh-quang-tri|QRTV|Quảng Trị
    333|truyen-hinh-ha-tinh|HTTV|Hà Tĩnh
    121|truyen-hinh-nghe-an|NTV|Nghệ An
    181|truyen-hinh-thanh-hoa|TTV|Thanh Hóa`),
  ...P('Bắc', `
    111|truyen-hinh-ha-noi-1|HÀ NỘI|Hà Nội 1|1
    17|truyen-hinh-ha-noi-2|HÀ NỘI|Hà Nội 2|2
    444|truyen-hinh-hai-phong|THP|Hải Phòng
    119|truyen-hinh-quang-ninh-1|QTV|Quảng Ninh 1|1
    120|truyen-hinh-quang-ninh-3|QTV|Quảng Ninh 3|3
    219|truyen-hinh-bac-ninh|BTV|Bắc Ninh
    185|truyen-hinh-hung-yen|HY|Hưng Yên
    183|truyen-hinh-ninh-binh|NB|Ninh Bình
    229|truyen-hinh-phu-tho|PTV|Phú Thọ
    238|truyen-hinh-thai-nguyen|TN|Thái Nguyên
    235|truyen-hinh-tuyen-quang|TTV|Tuyên Quang
    321|truyen-hinh-lang-son-2|LSTV|Lạng Sơn
    555|truyen-hinh-cao-bang|CRTV|Cao Bằng
    247|truyen-hinh-lao-cai|THLC|Lào Cai
    228|truyen-hinh-lai-chau|LTV|Lai Châu
    230|truyen-hinh-dien-bien|ĐTV|Điện Biên
    254|truyen-hinh-son-la|STV|Sơn La`),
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
// Kênh tạm cho một video xem lại / theo yêu cầu: `of` là kênh gốc (lấy logo, màu), `tag` là dòng nhỏ phía trên tên.
export const replay = (key: string, vtvgo: string, name: string, tag: string, web: string, base?: Channel): Channel => ({
  id: `xem-${key}`, group: 'XEM', n: name, name, tag, vtvgo, web, of: base?.id, c: base?.c ?? ['#6cc49b', '#1f6b4b'],
});

export const byId = (id: string) => CHANNELS.find((c) => c.id === id) ?? CHANNELS[0];
