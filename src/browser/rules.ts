// Trình duyệt (3.1): đổi danh sách chặn quảng cáo công khai (hosts, ABP/AdGuard) sang luật chặn của iPhone
// (WKContentRuleList, cùng loại Safari dùng cho bộ chặn quảng cáo). Danh sách tải thẳng từ kho gốc lúc chạy,
// app không mang theo bản sao nào. Chỉ dùng cho Trình duyệt, không áp cho phần Tivi.

export type ListDef = { id: string; name: string; url: string; license: string; home: string; on: boolean; note?: string };

// Bộ mặc định gọn (ít chặn nhầm, trang mở nhanh) + vài tùy chọn bật thêm trong Cài đặt của Trình duyệt.
export const LISTS: ListDef[] = [
  { id: 'hostsvn', name: 'hostsVN', url: 'https://raw.githubusercontent.com/bigdargon/hostsVN/master/filters/adservers-all.txt', license: 'MIT', home: 'github.com/bigdargon/hostsVN', on: true },
  { id: 'abpvn', name: 'ABPVN', url: 'https://raw.githubusercontent.com/abpvn/abpvn/master/filter/abpvn_content_blocker.txt', license: 'GPL-3.0', home: 'github.com/abpvn/abpvn', on: true },
  { id: 'fmsf', name: 'FMSF 2.0', url: 'https://raw.githubusercontent.com/nmtrung/FMSF-2.0/master/fmsf_2.0.txt', license: 'GPL-3.0', home: 'github.com/nmtrung/FMSF-2.0', on: true },
  { id: 'agmobile', name: 'AdGuard Mobile Ads', url: 'https://filters.adtidy.org/extension/ublock/filters/11.txt', license: 'GPL-3.0', home: 'github.com/AdguardTeam/AdguardFilters', on: true },
  { id: 'pgl', name: "Peter Lowe's list", url: 'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=0&mimetype=plaintext', license: 'Dùng tự do', home: 'pgl.yoyo.org/adservers', on: true },
  // 3.3: chặn tên miền nhà cái (banner, popup cá cược trên web phim, bóng đá) và trang lừa đảo.
  { id: 'hgzbet', name: 'HaGeZi Gambling mini', url: 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/gambling.mini.txt', license: 'GPL-3.0', home: 'github.com/hagezi/dns-blocklists', on: true, note: 'Nhà cái, cá cược' },
  { id: 'hvnbet', name: 'hostsVN Gambling', url: 'https://raw.githubusercontent.com/bigdargon/hostsVN/master/extensions/gambling/hosts-VN', license: 'MIT', home: 'github.com/bigdargon/hostsVN', on: true, note: 'Nhà cái Việt' },
  { id: 'ubobad', name: 'uBlock Badware', url: 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/badware.txt', license: 'GPL-3.0', home: 'github.com/uBlockOrigin/uAssets', on: true, note: 'Trang lừa đảo, tải mã độc' },
  { id: 'hgzpro', name: 'HaGeZi Pro mini', url: 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/pro.mini.txt', license: 'GPL-3.0', home: 'github.com/hagezi/dns-blocklists', on: false, note: 'Chặn rất mạnh, nạp lần đầu lâu hơn' },
  { id: 'oisd', name: 'OISD small', url: 'https://small.oisd.nl/', license: 'GPL-3.0', home: 'github.com/sjhgvr/oisd', on: false, note: 'Quảng cáo, theo dõi phổ biến' },
  { id: 'easylist', name: 'EasyList', url: 'https://easylist.to/easylist/easylist.txt', license: 'GPL-3.0 / CC BY-SA 3.0', home: 'easylist.to', on: false, note: 'Chặn mạnh hơn trang nước ngoài' },
  { id: 'easyprivacy', name: 'EasyPrivacy', url: 'https://easylist.to/easylist/easyprivacy.txt', license: 'GPL-3.0 / CC BY-SA 3.0', home: 'easylist.to', on: false, note: 'Chặn theo dõi' },
  { id: 'cookie', name: 'Fanboy Cookie Monster', url: 'https://secure.fanboy.co.nz/fanboy-cookiemonster.txt', license: 'GPL-3.0 / CC BY-SA 3.0', home: 'easylist.to', on: false, note: 'Ẩn bảng hỏi cookie' },
];

type Rule = { trigger: { 'url-filter': string; 'if-domain'?: string[]; 'unless-domain'?: string[]; 'load-type'?: string[] }; action: { type: 'block' | 'css-display-none' | 'ignore-previous-rules'; selector?: string } };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
// Cùng mẫu bộ chuyển của AdGuard cho Safari: khớp tên miền và mọi tên miền con.
const host = (d: string) => `^[^:]+://+([^:/]+\\.)?${esc(d)}[/:]`;
const okHost = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
// Bộ chọn CSS iPhone chắc chắn hiểu: chỉ chữ ASCII, chỉ các lớp giả chuẩn. Một bộ chọn hỏng là iPhone bỏ cả gói
// (3.2 có thể đã bị vậy), nên thà bỏ bớt luật lạ.
const PSEUDO = new Set(['not', 'is', 'where', 'has', 'nth-child', 'nth-of-type', 'nth-last-child', 'first-child', 'last-child', 'only-child', 'first-of-type', 'last-of-type', 'empty', 'root']);
const okSel = (s: string) =>
  !!s &&
  /^[\x20-\x7e]+$/.test(s) &&
  !/\{|\}|\\|!important/.test(s) &&
  [...s.replace(/"[^"]*"|'[^']*'/g, '').matchAll(/::?([a-z-]+)/gi)].every((m) => PSEUDO.has(m[1].toLowerCase()) && !m[0].startsWith('::')) &&
  (s.split('(').length === s.split(')').length) &&
  (s.split('[').length === s.split(']').length);
const okDom = (d: string) => /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(d) && d.includes('.');
const doms = (list: string) =>
  list
    .split(/[,|]/)
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
// Tên miền trong if-domain/unless-domain: phải là chữ thường ASCII; có tên lạ (google.*, /regex/, tên tiếng Việt) thì bỏ luật.
const domList = (ds: string[]) => (ds.every(okDom) ? ds.map((d) => `*${d}`) : null);

// Một dòng danh sách thành 0 hoặc 1 luật. Dòng không hiểu được thì bỏ (thà sót còn hơn làm hỏng trang).
export function line(raw: string): Rule | null {
  const l = raw.trim();
  if (!l || l[0] === '!' || l[0] === '[' || l[0] === '#' && !l.startsWith('##')) return null;
  // hosts: "0.0.0.0 domain"
  const h = /^(?:0\.0\.0\.0|127\.0\.0\.1)\s+([^\s#]+)/.exec(l);
  if (h) return okHost.test(h[1]) && h[1] !== 'localhost' ? { trigger: { 'url-filter': host(h[1]) }, action: { type: 'block' } } : null;
  if (/#[@$?%]#|#\+js|\$\$|##\+js|##\^/.test(l)) return null; // ngoại lệ ẩn, kịch bản, lọc HTML: iPhone không làm được
  const c = l.indexOf('##');
  if (c >= 0) {
    const sel = l.slice(c + 2);
    if (!okSel(sel)) return null;
    const ds = doms(l.slice(0, c));
    const inc = domList(ds.filter((d) => d[0] !== '~'));
    const exc = domList(ds.filter((d) => d[0] === '~').map((d) => d.slice(1)));
    if (!inc || !exc) return null;
    const t: Rule['trigger'] = { 'url-filter': '.*' };
    if (inc.length) t['if-domain'] = inc;
    else if (exc.length) t['unless-domain'] = exc;
    return { trigger: t, action: { type: 'css-display-none', selector: sel } };
  }
  const allow = l.startsWith('@@');
  const body = allow ? l.slice(2) : l;
  // Chỉ nhận luật chặn theo tên miền "||ten.mien^" (đa số các danh sách), có thể kèm $third-party / $domain=.
  const m = /^\|\|([a-z0-9.-]+)\^?(?:\$(.*))?$/i.exec(body);
  if (!m || !okHost.test(m[1].toLowerCase())) return null;
  const t: Rule['trigger'] = { 'url-filter': host(m[1].toLowerCase()) };
  for (const o of (m[2] ?? '').split(',').filter(Boolean)) {
    if (o === 'third-party' || o === '3p') t['load-type'] = ['third-party'];
    else if (o === '~third-party' || o === '1p' || o === 'first-party') t['load-type'] = ['first-party'];
    else if (o.startsWith('domain=')) {
      const ds = doms(o.slice(7));
      const inc = domList(ds.filter((d) => d[0] !== '~'));
      const exc = domList(ds.filter((d) => d[0] === '~').map((d) => d.slice(1)));
      if (!inc || !exc) return null;
      if (inc.length) t['if-domain'] = inc;
      else if (exc.length) t['unless-domain'] = exc;
    } else if (!/^(script|image|stylesheet|subdocument|xmlhttprequest|media|font|other|popup|important|all|document|ping|websocket)$/.test(o)) return null;
  }
  return { trigger: t, action: { type: allow ? 'ignore-previous-rules' : 'block' } };
}

// 3.3: banner, cửa sổ quảng cáo cá cược trên trang xem phim, bóng đá lậu (thường là ảnh và link nằm ngay trên tên miền
// của trang nên danh sách theo tên miền không bắt được). App tự có, luôn bật: chặn mọi yêu cầu có tên nhà cái trong địa
// chỉ (ảnh banner, link chuyển hướng) và ẩn link, ảnh, khung có tên nhà cái.
export const BET = [
  'u888', 'cm88', 'jun88', 'new88', 'shbet', 'v79', '8xbet', 'hi88', 'f8bet', 'mb66', '789bet', 'okvip', 'kubet', 'fb88', 'w88vn', '188bet', 'fun88',
  'sv388', '33win', '78win', 'bk8', '12bet', 'vn88', 'go88', 'sunwin', 'hitclub', 'b52club', '23win', 'mu88', 'oxbet', 'lucky88',
  '8kbet', '98win', 'abc8', 'f168', 'net88', 'xoso66', 's666', 'qq88', 'tf88', 'kv999', 'ae888', 'sbobet', 'five88', 'red88', 'dabet', 'xo88',
  'debet', '69vn', '79king', 'rr88', 'mm88', 'typhu88', 'nohu90', 'win55', 'king88', 'bj88', 'thabet', 'ok365', 'ee88', 'nhatvip',
  'rikvip', 'man88', 'hb88', 'ta88', 'gk88', 'vin777', 'bet88', 'k8cc', 'yo88', 'zowin', '68gamebai', 'gemwin', 'manclub', 'vic88',
];
export function betRules(): Rule[] {
  // Tên chỉ gồm chữ số hệ 16 (fb88, ae888…) dễ trùng mã băm trong địa chỉ ảnh của trang thường: chỉ ẩn, không chặn yêu cầu.
  const out: Rule[] = BET.filter((b) => !/^[0-9a-f]+$/.test(b)).map((b) => ({ trigger: { 'url-filter': esc(b) }, action: { type: 'block' } }));
  const sel = BET.flatMap((b) => [`a[href*="${b}"]`, `img[src*="${b}"]`, `iframe[src*="${b}"]`]);
  for (let i = 0; i < sel.length; i += 40) out.push({ trigger: { 'url-filter': '.*' }, action: { type: 'css-display-none', selector: sel.slice(i, i + 40).join(', ') } });
  // 3.5: khung QC cá cược của nhóm trang phim dùng chung mẫu (đầu trang, trên cùng, dưới trình phát, bật giữa trang, dính đáy)
  // mà danh sách chung chưa có; ảnh QC lấy từ thư mục /qc/ của máy chủ riêng.
  out.push({ trigger: { 'url-filter': 'vnsanstreamplay\\.xyz/qc/' }, action: { type: 'block' } });
  out.push({ trigger: { 'url-filter': '.*' }, action: { type: 'css-display-none', selector: '#xxHeaderAd, #xxTopAd, #xxUnderAd, #xxPopAd, #qcol, .xx-ads, .ads-wrap, .hiadu, .top-banner-stack, .pop-inner' } });
  // 4.4: QC video trước phim (nút "Bỏ qua") của trình phát dùng chung (vd. sanplaystream, nhúng ở xxsexhihi.cc và trang cùng
  // nhóm): trình phát hỏi cấu hình QC ở /video/vast và lấy tệp QC qua /api/vast-xml NGAY TRÊN máy chủ phát phim, nên danh sách
  // chặn theo tên miền không bắt được (chặn cả miền thì mất phim). Chặn đúng hai đường này: trình phát báo "không có QC" rồi
  // phát phim luôn.
  out.push({ trigger: { 'url-filter': '^[^:]+://[^/]+/video/vast\\?' }, action: { type: 'block' } });
  out.push({ trigger: { 'url-filter': '^[^:]+://[^/]+/api/vast-xml\\?' }, action: { type: 'block' } });
  return out;
}

// Gộp nhiều danh sách, bỏ trùng; luật cho phép (@@) để cuối như iPhone yêu cầu. Cắt thành từng gói tối đa `max` luật.
export function build(texts: string[], max = 60000): Rule[][] {
  const seen = new Set<string>();
  const block: Rule[] = betRules();
  const allow: Rule[] = [];
  for (const text of texts)
    for (const raw of text.split('\n')) {
      const r = line(raw);
      if (!r) continue;
      const k = JSON.stringify(r);
      if (seen.has(k)) continue;
      seen.add(k);
      (r.action.type === 'ignore-previous-rules' ? allow : block).push(r);
    }
  const out: Rule[][] = [];
  for (let i = 0; i < block.length; i += max) out.push(block.slice(i, i + max));
  if (!out.length) out.push([]);
  // Mỗi gói biên dịch riêng nên luật cho phép phải có ở mọi gói.
  return out.map((p) => [...p, ...allow]);
}
