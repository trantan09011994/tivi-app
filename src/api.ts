import AsyncStorage from '@react-native-async-storage/async-storage';
import { Channel, CHANNELS, dai360, hasEpg, hasStream, is360, oneLevel, tv360Url } from './channels';
import { beside, prefs, ready, thvlTu } from './prefs';
import { callFresh, goiNow, type Goi, loadPair, setGoi, vtvgoToken } from './vtvgo';

const API = 'https://api.vtvdigital.org';
export type Source = { kind: 'hls' | 'web'; url: string; q: string; host: string; v?: Variant[] };
// slot, cu: mã buổi phát và cờ cho xem lại của VTVgo (nút Xem lại trong Lịch chiếu).
export type Program = { title: string; sub: string; from: number; to: number; slot?: string; cu?: boolean };

export async function req(url: string, init: RequestInit = {}, ms = 7000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: ac.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { text: await r.text(), url: r.url || url };
  } finally {
    clearTimeout(t);
  }
}

// Mã ngẫu nhiên của riêng app, trang VTVgo cũng tự sinh một mã như vậy.
let device: Promise<string> | null = null;
const deviceId = () =>
  (device ??= (async () => {
    const old = await AsyncStorage.getItem('device').catch(() => null);
    if (old) return old;
    const id = 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
    AsyncStorage.setItem('device', id).catch(() => {});
    return id;
  })());

export type Variant = { h: number; bw: number; url: string; split?: boolean };
export function parseMaster(text: string, base: string): Variant[] {
  const out: Variant[] = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((l, i) => {
    if (!l.startsWith('#EXT-X-STREAM-INF')) return;
    const uri = lines.slice(i + 1).find((x) => x.trim() && !x.startsWith('#'));
    const h = +(l.match(/RESOLUTION=\d+x(\d+)/)?.[1] ?? 0);
    if (uri) out.push({ h, bw: +(l.match(/[:,]BANDWIDTH=(\d+)/)?.[1] ?? 0), url: join(base, uri.trim()), split: /[:,]AUDIO=/.test(l) });
  });
  return out.sort((a, b) => b.h - a.h || b.bw - a.bw);
}

export function join(base: string, rel: string) {
  if (/^https?:/.test(rel)) return rel;
  const m = base.split('?')[0].match(/^(https?:\/\/[^/]+)(\/.*)?$/)!;
  if (rel.startsWith('/')) return m[1] + rel;
  const path = (m[2] ?? '/').split('/').slice(0, -1);
  for (const s of rel.split('/')) {
    if (s === '..') path.length > 1 && path.pop();
    else if (s !== '.') path.push(s);
  }
  return m[1] + path.join('/');
}

const host = (u: string) => u.split('/')[2] ?? '';

// 3.8: đệm trước cho VTVgo+: link luồng và danh sách mức hình của video vừa được xem trước (mở thẻ phim, chạm thẻ)
// giữ 60 giây, bấm Phát là dùng lại ngay, không phải xin lại. Chỉ áp cho video VTVgo+ (mã 'vod:'), kênh trực tiếp giữ nguyên.
const VOD_TTL = 60e3;
const vodLinks = new Map<string, { at: number; p: Promise<string[]> }>();
const vodMasters = new Map<string, { at: number; p: Promise<{ url: string; v: Variant[] }> }>();
export async function master(url: string) {
  const hit = vodMasters.get(url);
  if (hit && Date.now() - hit.at < VOD_TTL) return hit.p;
  return master0(url);
}
async function master0(url: string) {
  const r = await req(url, {}, 5000);
  const v = parseMaster(r.text, r.url);
  // Vài đài tỉnh chỉ có một mức hình nên danh sách là các đoạn luôn.
  if (!v.length && r.text.includes('#EXTINF')) v.push({ h: 0, bw: 0, url: r.url });
  if (!v.length) throw new Error('empty playlist');
  // Luồng có khoá DRM thì không đụng tới.
  if (/METHOD=(SAMPLE-AES|AES-128)|com\.apple\.streamingkeydelivery/.test(r.text)) throw new Error('drm');
  return { url: r.url, v };
}

// Mã nguồn: '3' kênh trực tiếp; 'vod:58xd' video theo yêu cầu; 'cu:3|slot|start|end' xem lại một buổi đã phát.
function what(id: string) {
  if (id.startsWith('vod:')) return { id: id.slice(4), isVOD: true };
  if (id.startsWith('cu:')) {
    const [channelId, programId, startTime, endTime] = id.slice(3).split('|');
    return { channelId, programId, startTime, endTime };
  }
  return { channelId: id };
}

function vtvgo(id: string): Promise<string[]> {
  if (!id.startsWith('vod:')) return vtvgo0(id);
  const hit = vodLinks.get(id);
  if (hit && Date.now() - hit.at < VOD_TTL) return hit.p;
  const p = vtvgo0(id);
  vodLinks.set(id, { at: Date.now(), p });
  p.then(
    (urls) => urls.slice(0, 2).forEach((u) => {
      const m = master0(u);
      vodMasters.set(u, { at: Date.now(), p: m });
      m.catch(() => vodMasters.delete(u));
    }),
    () => vodLinks.delete(id),
  );
  return p;
}
// Chạm thẻ phim / mở trang phim: xin sẵn link và danh sách mức hình (vài KB), không tải hình.
export const warmVod = (id: string) => void vtvgo(`vod:${id}`).catch(() => {});
// 4.9: kênh mà gói VTV GO PLUS có 1080p (máy chủ tự ghi trong danh sách mức hình, kể cả khi chưa đăng nhập).
// Đo 25/12/2026: VTV1-10, VTV5 Tây Nam Bộ, VTV5 Tây Nguyên đều có; luồng miễn phí của cả 12 kênh chỉ 720p.
const plan1080 = new Set<string>();
type Mode = any;
// Chỉ lấy luồng không DRM. Luồng của gói (isVip) chỉ có khi tài khoản đã mua gói; có thì đứng trước.
const links = (modes: Mode[], vip: boolean) =>
  modes
    .filter((m) => !!m.isVip === vip)
    // Video theo yêu cầu không có multiSource: chính mục đó là nguồn.
    .flatMap((m) => m.multiSource ?? (m.sources ? [m] : []))
    .filter((s: any) => (s.drmTypeID ?? s.drmInfo?.drmType ?? 'none') === 'none' && s.manifestType === 'hls')
    .flatMap((s: any) => (s.sources ?? []).map((x: any) => x.url as string));
const hasPlan1080 = (modes: Mode[]) => modes.some((m) => m.isVip && (m.profiles ?? []).some((p: any) => p.height >= 1080));
// 4.9.2: phiên đăng nhập gắn với mã máy của trang vtvgo.vn trong app, nên có phiên thì gửi đúng mã máy đó (như trang vẫn làm).
// Không được cấp luồng của gói thì lúc kiểm tra gói (chạy sau, kênh đã phát) thử thêm mã riêng của app (cách cũ), được thì dùng tiếp.
let ownId = false;
async function modesOf(id: string, token: string, both = false): Promise<Mode[]> {
  const own = await deviceId();
  const site = token ? (await loadPair().catch(() => null))?.d || own : own;
  const ask = async (t: string, d: string) =>
    JSON.parse((await req(`${API}/live-channel/v21.0/playback/source`, {
      method: 'POST',
      headers: t ? { 'content-type': 'application/json', authorization: `Bearer ${t}` } : { 'content-type': 'application/json' },
      body: JSON.stringify({ ...what(id), platform: 'webPC', appVersion: '20261210', deviceId: d }),
    })).text).data?.sourceModes ?? [];
  if (!token) return ask('', own);
  const d = ownId ? own : site;
  // 4.6.6: máy chủ không nhận phiên (hết hạn, bị đăng xuất) thì xin luồng miễn phí, kênh vẫn xem được.
  const m: Mode[] = await ask(token, d).catch((e) => {
    if (!/HTTP 40[13]/.test(String(e))) throw e;
    return ask('', own);
  });
  if (!both || site === own || !hasPlan1080(m) || links(m, true).length) return m;
  const o = ownId ? site : own;
  const m2: Mode[] = await ask(token, o).catch(() => []);
  if (!links(m2, true).length) return m;
  // cách kia được: các kênh xin lại link theo cách đó
  ownId = o === own;
  cache.clear();
  setTimeout(callFresh, 300);
  return m2;
}
async function vtvgo0(id: string): Promise<string[]> {
  // Đã liên kết tài khoản VTVgo (gói VTV GO PLUS): gửi kèm phiên của người xem để máy chủ cấp thêm luồng 1080p.
  const token = await vtvgoToken();
  const modes = await modesOf(id, token);
  const vip = links(modes, true);
  if (hasPlan1080(modes)) {
    plan1080.add(id);
    // Có phiên mà không được luồng của gói: hỏi rõ vì sao, để báo cho người xem (không chờ, kênh vẫn phát 720p ngay).
    if (token && !vip.length) void checkPlan(true);
  }
  // Giữ một chỗ cho luồng miễn phí (trong 3 nguồn đầu): có kênh luồng miễn phí lại nét hơn (ANTV).
  return token ? [...vip.slice(0, 2), ...links(modes, false)] : links(modes, false);
}

// 4.6.6: tài khoản đang liên kết có mở được luồng 1080p của gói không, hỏi thẳng máy chủ bằng kênh VTV2.
// 4.9.2: không được cấp thì hỏi tiếp danh sách gói đã mua: máy chủ trả 401 là phiên bị từ chối, còn không thì biết tên và hạn gói.
let checking: Promise<Goi> | null = null;
let checkedAt = 0;
export function checkPlan(light = false): Promise<Goi> {
  if (checking) return checking;
  if (light && Date.now() - checkedAt < 10 * 60e3) return Promise.resolve(goiNow());
  checkedAt = Date.now();
  return (checking = plan0().finally(() => (checking = null)));
}
const han = (t: unknown) => {
  const d = new Date(typeof t === 'number' || /^\d+$/.test(String(t)) ? (+(t as string) < 1e12 ? +(t as string) * 1000 : +(t as string)) : String(t ?? ''));
  return Number.isNaN(d.getTime()) ? String(t ?? '') : `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};
async function plan0(): Promise<Goi> {
  const token = await vtvgoToken();
  if (!token) return { k: 'tu-choi' };
  const g = await (async (): Promise<Goi> => {
    try {
      const modes = await modesOf('2', token, true);
      const vip = links(modes, true);
      if (vip.length) {
        const m = await Promise.all(vip.slice(0, 2).map((u) => master(u).then((x) => x.v[0].h, (e) => (/drm/.test(String(e)) ? -1 : 0))));
        return { k: m.some((h) => h >= 1080) ? 'co' : m.every((h) => !h) ? 'loi' : 'khoa' };
      }
      // Có cấp luồng của gói nhưng toàn loại app không phát (khóa bản quyền, không phải HLS): đừng báo nhầm là không có gói.
      if (modes.some((m) => m.isVip && (m.multiSource ?? []).some((x: any) => (x.sources ?? []).length))) return { k: 'khoa' };
      const j = JSON.parse((await req(`${API}/payment/v21.0/payment-purchase/purchased-plans?platform=webPC`, { headers: { authorization: `Bearer ${token}` } })).text);
      const r = j.result ?? j.data ?? {};
      if (!Array.isArray(r.active) && !Array.isArray(r.expired)) return { k: 'loi' }; // trả lời lạ thì không kết luận
      const a = r.active?.[0] ?? r.expired?.[0];
      return { k: 'khong', ten: a?.planName || '', han: a?.expiredAt ? han(a.expiredAt) : '', con: !!r.active?.length };
    } catch (e) {
      return { k: /HTTP 401/.test(String(e)) ? 'tu-choi' : 'loi' };
    }
  })();
  // trong lúc hỏi mà đã có phiên khác thì kết quả này bỏ
  if ((await vtvgoToken()) === token) setGoi(g);
  return g;
}

// Video VTVgo+ có luồng không khóa bản quyền không (2.7). Lỗi mạng thì cứ cho thử phát.
export const vodFree = (id: string) => vtvgo(`vod:${id}`).then((u) => u.length > 0, () => true);

// 3.3: video VTVgo+ phát được thật không, thử như lúc bấm phát: xin luồng bằng phiên của người xem (nếu có), chỉ lấy
// luồng không DRM, đọc danh sách phát và một danh sách mức hình (vài KB, không tải hình). Có đoạn hình là phát được.
// 3.2 coi "máy chủ cấp luồng" là xem được, nhưng phim nước ngoài One VTV Max chỉ có luồng DRM nên vẫn lọt.
// true: phát được, false: không phát được, null: lỗi mạng, không kết luận.
export async function vodPlays(id: string): Promise<boolean | null> {
  let urls: string[];
  try {
    urls = await vtvgo(`vod:${id}`);
  } catch {
    return null;
  }
  if (!urls.length) return false;
  let net = false;
  for (const u of urls.slice(0, 3)) {
    try {
      const m = await master(u);
      const v = [...m.v].sort((x, y) => x.h - y.h)[0];
      const r = v.url === m.url ? null : await req(v.url, {}, 6000);
      const text = r ? r.text : '#EXTINF';
      if (/METHOD=(SAMPLE-AES|AES-128)|com\.apple\.streamingkeydelivery/.test(text)) continue;
      if (text.includes('#EXTINF')) return true;
    } catch (e) {
      if (!/drm|empty|40[134]/i.test(String(e))) net = true;
    }
  }
  return net ? null : false;
}

// Video không phát được với tài khoản này: ẩn, nhớ 3 ngày (rồi thử lại, phòng khi đã mua gói hay VTVgo mở phim).
const HIDE_KEY = 'an-vtvgo';
const HIDE_MS = 3 * 86400e3;
let hid: Record<string, number> | null = null;
export async function loadHidden() {
  if (!hid) hid = await AsyncStorage.getItem(HIDE_KEY).then((t) => (t ? JSON.parse(t) : {}), () => ({}));
  const now = Date.now();
  for (const k of Object.keys(hid!)) if (now - hid![k] > HIDE_MS) delete hid![k];
  return hid!;
}
export const isHidden = (id: string) => !!hid && !!hid[id] && Date.now() - hid[id] < HIDE_MS;
export function markVod(id: string, ok: boolean) {
  if (!hid) hid = {};
  if (ok) delete hid[id];
  else hid[id] = Date.now();
  void AsyncStorage.setItem(HIDE_KEY, JSON.stringify(hid)).catch(() => {});
}
export const hiddenVods = () => Object.keys(hid ?? {}).filter(isHidden).length;

// 3.1: gói của tài khoản. Mỗi video VTVgo+ ghi gói cần có (planIDs: premium = VTVgo PLUS, msky = phim nước ngoài
// One VTV Max, vtvsport, worldcup...; rỗng = miễn phí). Mỗi gói thử phát thật 2 video của gói (3.3: bằng vodPlays):
// cả 2 không phát được là gói chưa xem được, ẩn mọi video của gói. Nhớ 12 giờ; nâng gói thì lần quét sau tự hiện lại.
// Lỗi mạng thì không biết, cứ để hiện.
const PLAN_KEY = 'goi-vtvgo-3';
let plans: Record<string, { ok: boolean; at: number; who: string }> | null = null;
const planAsk = new Map<string, Promise<boolean | null>>();
export async function planOk(plan: string, ids: string[]): Promise<boolean | null> {
  const token = await vtvgoToken();
  const who = token ? token.slice(-16) : 'khach';
  if (!plans) plans = await AsyncStorage.getItem(PLAN_KEY).then((t) => (t ? JSON.parse(t) : {}), () => ({}));
  const c = plans![plan];
  if (c && c.who === who && Date.now() - c.at < 12 * 3600e3) return c.ok;
  const k = `${plan}|${who}`;
  if (!planAsk.has(k))
    planAsk.set(
      k,
      (async () => {
        try {
          let ok: boolean | null = false;
          for (const id of ids.slice(0, 2)) {
            const r = await vodPlays(id);
            if (r) {
              ok = true;
              break;
            }
            if (r === null) ok = null;
          }
          if (ok === null) return null;
          plans![plan] = { ok, at: Date.now(), who };
          void AsyncStorage.setItem(PLAN_KEY, JSON.stringify(plans)).catch(() => {});
          return ok;
        } finally {
          setTimeout(() => planAsk.delete(k), 1000);
        }
      })(),
    );
  return planAsk.get(k)!;
}

// Luồng ghi sẵn trong trang xem công khai của HTV; trang đổi địa chỉ thì app đổi theo.
async function fromPage(url: string) {
  const r = await req(url, {}, 5000);
  const link = r.text.match(/id="link-live"[^>]*value="(https:[^"]+\.m3u8[^"]*)"/)?.[1];
  if (!link) throw new Error('no link');
  return master(link.replace(/&amp;/g, '&'));
}

// Đo 14/12/2026: máy chủ chung của đài tỉnh hay ngừng vài giây, máy chủ lưu chiểu có lúc đứng hẳn. Có máy chủ khác thì dùng trước.
const shaky = (u: string) => (/\/\/luuchieu/.test(u) ? 2 : /\/\/live-diaphuong/.test(u) ? 1 : 0);

async function build(ch: Channel): Promise<Source[]> {
  const [hd, urls] = await Promise.all([
    ch.hd ? master(ch.hd).catch(() => (ch.page ? fromPage(ch.page).catch(() => null) : null)) : null,
    ch.vtvgo && !ch.plain ? vtvgo(ch.vtvgo).then((u) => (ch.group === 'DP' ? [...u].sort((a, b) => shaky(a) - shaky(b)) : u)).catch(() => [] as string[]) : ([] as string[]),
  ]);
  const ok = (await Promise.all(urls.slice(0, 3).map((u) => master(u).catch(() => null)))).filter((x) => !!x);
  // Nguồn nét nhất đứng trước: ANTV luồng miễn phí 1080p còn luồng của gói chỉ 720p (đo 16/12/2026).
  if (ch.group !== 'DP') ok.sort((a, b) => b.v[0].h - a.v[0].h);
  const out: Source[] = [];
  const add = (url: string, h: number, v?: Variant[]) => out.push({ kind: 'hls', url, q: h ? `${h}p` : 'Tự động', host: host(url), v });
  const top = hd && (hd.v[0].h || oneLevel(hd.url));
  // Người xem chọn 720p mà luồng của đài chỉ có 1080p: VTVgo 720p đứng trước cho nhẹ mạng.
  const light = !!hd && !!ok[0] && prefs().view === 720 && hd.v.every((x) => (x.h || top || 0) > 720);
  if (hd && !light) add(hd.url, top || 0, hd.v);
  if (ok[0]) add(ok[0].url, ok[0].v[0].h, ok[0].v);
  if (hd && light) add(hd.url, top || 0, hd.v);
  if (out.length < 2 && ok[1]) add(ok[1].url, ok[1].v[0].h, ok[1].v);
  // Nguồn nhẹ để dành cho mạng yếu, ưu tiên máy chủ khác nguồn chính.
  const low = [...ok].reverse().map((m) => m.v.find((x) => x.h > 0 && x.h <= 480)).find((x) => !!x);
  if (low) add(low.url, low.h);
  await ready; // lúc mới mở app phải đọc xong Cài đặt mới biết nguồn đã chọn
  // 4.7.5: nguồn đài HTV7, HTV9, HTV5, Thể thao, Gia đình, Phim, Phụ nữ đã 1080p (đo 23/12/2026); app tự lấy TV360 1080p cho HTV1-4 (nguồn đài 720p), không còn mục chọn trong Cài đặt.
  const t360 = dai360(ch.id) || ((ch.group === 'HTV' ? HTV_720.includes(ch.id) : ch.group === 'THVL' ? thvlTu(ch.id) === 'tv360' : prefs().vtv === 'tv360') ? tv360Url(ch.id) : '');
  const web = t360 || ch.web;
  return [...out.slice(0, 3), { kind: 'web', url: web, q: t360 || is360(web) ? 'TV360' : 'Trang đài', host: host(web) }];
}

// Tự động (người xem dặn 16/12/2026): luôn vào thẳng mức 1080p nếu nguồn có; mạng yếu (đứng hình 2 lần trong 2 phút)
// thì 10 phút để iPhone tự chọn mức theo mạng, hết 10 phút lại lên 1080p.
let weakUntil = 0;
const stalls: number[] = [];
export const isWeak = () => Date.now() < weakUntil;
export function noteStall() {
  const n = Date.now();
  stalls.push(n);
  while (stalls.length && n - stalls[0] > 120e3) stalls.shift();
  if (stalls.length >= 2) {
    weakUntil = n + 10 * 60e3;
    stalls.length = 0;
  }
}

// Mức hình người xem chọn trong Cài đặt. Luồng để tiếng riêng thì phải dùng danh sách đầy đủ mới có tiếng.
export function chosen(s: Source): { url: string; q: string } {
  const max = prefs().view || (isWeak() ? 0 : 1080);
  const v = max && s.v?.some((x) => x.h) ? s.v.find((x) => x.h <= max) ?? s.v[s.v.length - 1] : null;
  return v && !v.split ? { url: v.url, q: `${v.h}p` } : s;
}

// Mức hình của một nguồn theo Cài đặt hiện tại (0: không rõ).
export const height = (s: Source) => parseInt(chosen(s).q, 10) || 0;
// 4.9: đã liên kết tài khoản, kênh có 1080p mà lần xin link này chỉ được 720p (máy chủ gói chậm, phiên vừa hết hạn).
// Trước đây kết quả thiếu này được nhớ 45 phút nên kênh kẹt ở 720p; giờ chỉ nhớ 1 phút.
const thin = (ch: Channel, s: Source[]) => !!ch.vtvgo && plan1080.has(ch.vtvgo) && !s.some((x) => x.kind === 'hls' && (x.v?.[0]?.h ?? parseInt(x.q, 10)) >= 1080);
const cache = new Map<string, { at: number; p: Promise<Source[]> }>();
export const forget = (id: string) => void cache.delete(id);
export const forgetAll = () => cache.clear();
// Link ngắn hạn nhất khoảng 1,5 giờ: quá 45 phút thì xin link mới.
export function getSources(ch: Channel, fresh = false) {
  const c = cache.get(ch.id);
  if (c && !fresh && Date.now() - c.at < 45 * 60e3) return c.p;
  const p = build(ch);
  cache.set(ch.id, { at: Date.now(), p });
  // Có luồng mà lần này không lấy được link thì không nhớ lại kết quả.
  p.then(async (s) => {
    if (cache.get(ch.id)?.p !== p) return;
    if (hasStream(ch) && s.length === 1) return void cache.delete(ch.id);
    if (thin(ch, s) && (await vtvgoToken()) && cache.get(ch.id)?.p === p) cache.set(ch.id, { at: Date.now() - 44 * 60e3, p });
  }).catch(() => {});
  return p;
}

// Lấy sẵn link ở nền để đổi kênh nhanh, mỗi lúc 2 kênh để không giành mạng với kênh đang xem.
export async function scan() {
  // Đài địa phương nhiều, chỉ lấy link khi mở tới (xem `warm`).
  const todo = CHANNELS.filter((c) => hasStream(c) && c.group !== 'DP' && !c.plain);
  const run = async () => {
    for (let c = todo.shift(); c; c = todo.shift()) await getSources(c).catch(() => {});
  };
  await Promise.all([run(), run()]);
}

// Lấy sẵn link hai kênh kề bên để vuốt qua là lên ngay.
export function warm(ch: Channel) {
  for (const d of [1, -1]) {
    const c = beside(ch, d);
    if (hasStream(c)) getSources(c).catch(() => {});
  }
}

// Ngày theo giờ Việt Nam (UTC+7), không phụ thuộc múi giờ của máy.
export const vnDay = (offset = 0) => new Date(Date.now() + 7 * 3600e3 + offset * 864e5).toISOString().slice(0, 10);
export const hhmm = (t: number) => new Date(t + 7 * 3600e3).toISOString().slice(11, 16);

export async function getEpg(day: string): Promise<Record<string, Program[]>> {
  const all = await Promise.allSettled([epgVtvgo(day), epgHtv(day), epgThvl(day), epgAtv(day)]);
  const ok = all.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []));
  if (all[0].status === 'rejected' && !ok.some((x) => Object.keys(x).length)) throw all[0].reason;
  return Object.assign({}, ...ok);
}

// Lịch công khai của THVLi, giờ tính bằng giây.
async function epgThvl(day: string) {
  const out: Record<string, Program[]> = {};
  await Promise.all(CHANNELS.filter((c) => c.thvl && !c.vtvgo).map(async (c) => {
    const r = await req(`https://api.thvli.vn/backend/cm/epg/?channel_id=${c.thvl}&schedule_date=${day}&platform=web`, {}, 8000).catch(() => null);
    if (!r) return;
    out[c.id] = (JSON.parse(r.text).items ?? [])
      .map((p: any) => ({ title: String(p.title ?? '').trim(), sub: '', from: p.start_at * 1e3, to: p.end_at * 1e3 }))
      .filter((p: Program) => p.title && p.from && p.to > p.from)
      .sort((x: Program, y: Program) => x.from - y.from);
  }));
  return out;
}

// Lịch trên trang angiangtv.vn; vài dòng của trang thiếu giờ thì bỏ dòng đó.
async function epgAtv(day: string) {
  const out: Record<string, Program[]> = {};
  const end = Date.parse(`${day}T24:00:00+07:00`);
  await Promise.all(CHANNELS.filter((c) => c.atv && !c.vtvgo).map(async (c) => {
    const r = await req(`https://angiangtv.vn/lichphatsong.php?ngay=${day}&kenh=${c.atv}`, {}, 8000).catch(() => null);
    if (!r) return;
    const rows = [...r.text.matchAll(/<li start='(\d+)'[^>]*><span class='title'>([^<]+)/g)]
      .map((m) => ({ title: m[2].replace(/&amp;/g, '&').trim(), sub: '', from: +m[1] * 1e3 }))
      .sort((x, y) => x.from - y.from);
    out[c.id] = rows.map((p, i) => ({ ...p, to: rows[i + 1]?.from ?? Math.max(end, p.from + 60e3) }));
  }));
  return out;
}

// Lịch của HTV chỉ có giờ bắt đầu (giờ VN); giờ kết thúc là lúc chương trình sau lên.
async function epgHtv(day: string) {
  const out: Record<string, Program[]> = {};
  const end = Date.parse(`${day}T24:00:00+07:00`);
  await Promise.all(CHANNELS.filter((c) => c.htv && !c.vtvgo).map(async (c) => {
    const r = await req(`https://htv.vn/ajax/programchannel.api?id=${c.htv}&date=${day}`, {}, 8000).catch(() => null);
    if (!r) return;
    const rows = (JSON.parse(r.text).data ?? [])
      .map((p: any) => ({ title: String(p.Title ?? '').trim(), sub: String(p.Description ?? '').trim(), from: Date.parse(`${p.ScheduleTime}+07:00`) }))
      .filter((p: Program) => p.title && p.from)
      .sort((x: Program, y: Program) => x.from - y.from);
    out[c.id] = rows.map((p: Program, i: number) => ({ ...p, to: rows[i + 1]?.from ?? Math.max(end, p.from + 60e3) }));
  }));
  return out;
}

async function epgVtvgo(day: string) {
  const list = CHANNELS.filter((c) => c.vtvgo && hasEpg(c));
  // Máy chủ chỉ nhận khoảng 20 kênh mỗi lần hỏi. Kênh VTV nằm ở nhóm đầu.
  // 4.7.2: trước chỉ hỏi 100 kênh đầu nên các đài xếp sau (Hưng Yên, Thái Nguyên, Hà Nội 2, Đồng Tháp 1) không có lịch dù VTVgo có.
  const parts = Array.from({ length: Math.ceil(list.length / 20) }, (_, i) => list.slice(i * 20, i * 20 + 20));
  const got = await Promise.allSettled(parts.map((x) => req(`${API}/display/v21.0/epg?channelIDs=${x.map((c) => c.vtvgo).join(',')}&from=${day}&to=${day}`, {}, 12000)));
  const ok = got.flatMap((x) => (x.status === 'fulfilled' ? [JSON.parse(x.value.text).data ?? {}] : []));
  if (!ok.length) throw new Error('epg');
  const data = Object.assign({}, ...ok);
  const out: Record<string, Program[]> = {};
  for (const c of list) {
    out[c.id] = (data[c.vtvgo!] ?? [])
      .flatMap((d: any) => d.programs ?? [])
      .map((p: any) => ({ title: String(p.title ?? '').trim(), sub: String(p.description ?? '').trim(), from: Date.parse(p.startTime), to: Date.parse(p.endTime), slot: p.slotId ? String(p.slotId) : undefined, cu: !!p.catchUpEnabled }))
      .filter((p: Program) => p.title && p.from && p.to)
      .sort((a: Program, b: Program) => a.from - b.from);
  }
  return out;
}

// 4.7.5: đài HTV mà nguồn của đài chỉ có 720p (đo 23/12/2026); chọn nguồn TV360 thì chỉ các đài này đổi sang TV360 1080p.
export const HTV_720 = ['htv1', 'htv2', 'htv3', 'htv4'];
