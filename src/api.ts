import AsyncStorage from '@react-native-async-storage/async-storage';
import { Channel, CHANNELS, chTv360, dai360, hasStream, is360, oneLevel, tv360Url } from './channels';
import { beside, htvTu, prefs, ready, thvlTu } from './prefs';
export type Source = { kind: 'hls' | 'web'; url: string; q: string; host: string; v?: Variant[] };
export type Program = { title: string; sub: string; from: number; to: number };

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

export async function master(url: string) {
  const r = await req(url, {}, 5000);
  const v = parseMaster(r.text, r.url);
  // Vài đài tỉnh chỉ có một mức hình nên danh sách là các đoạn luôn.
  if (!v.length && r.text.includes('#EXTINF')) v.push({ h: 0, bw: 0, url: r.url });
  if (!v.length) throw new Error('empty playlist');
  // Luồng có khoá DRM thì không đụng tới.
  if (/METHOD=(SAMPLE-AES|AES-128)|com\.apple\.streamingkeydelivery/.test(r.text)) throw new Error('drm');
  return { url: r.url, v };
}

// Luồng ghi sẵn trong trang xem công khai của HTV; trang đổi địa chỉ thì app đổi theo.
async function fromPage(url: string) {
  const r = await req(url, {}, 5000);
  const link = r.text.match(/id="link-live"[^>]*value="(https:[^"]+\.m3u8[^"]*)"/)?.[1];
  if (!link) throw new Error('no link');
  return master(link.replace(/&amp;/g, '&'));
}

async function build(ch: Channel): Promise<Source[]> {
  // 4.12.14: không còn VTVgo; luồng chỉ còn luồng riêng của đài (hd, trang HTV), còn lại là trang kênh TV360.
  const hd = ch.hd ? await master(ch.hd).catch(() => (ch.page ? fromPage(ch.page).catch(() => null) : null)) : null;
  const out: Source[] = [];
  const add = (url: string, h: number, v?: Variant[]) => out.push({ kind: 'hls', url, q: h ? `${h}p` : 'Tự động', host: host(url), v });
  if (hd) add(hd.url, hd.v[0].h || oneLevel(hd.url) || 0, hd.v);
  await ready; // lúc mới mở app phải đọc xong Cài đặt mới biết nguồn đã chọn
  // HTV, THVL: theo nguồn chọn trong Cài đặt; đài tỉnh có trang TV360 1080p thì mở TV360 trước. VTV và các kênh khác: ch.web là trang TV360.
  const t360 = dai360(ch.id) || ((ch.group === 'HTV' ? htvTu(ch.id) === 'tv360' : ch.group === 'THVL' && thvlTu(ch.id) === 'tv360') ? tv360Url(ch.id) : '');
  const web = t360 || ch.web;
  return [...out, { kind: 'web', url: web, q: t360 || is360(web) ? 'TV360' : 'Trang đài', host: host(web) }];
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
  const all = await Promise.allSettled([epgTv360(day), epgHtv(day), epgThvl(day), epgAtv(day)]);
  const ok = all.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []));
  if (all[0].status === 'rejected' && !ok.some((x) => Object.keys(x).length)) throw all[0].reason;
  return Object.assign({}, ...ok);
}

// Lịch công khai của THVLi, giờ tính bằng giây.
async function epgThvl(day: string) {
  const out: Record<string, Program[]> = {};
  await Promise.all(CHANNELS.filter((c) => c.thvl && !chTv360(c)).map(async (c) => {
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
  await Promise.all(CHANNELS.filter((c) => c.atv && !chTv360(c)).map(async (c) => {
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
  await Promise.all(CHANNELS.filter((c) => c.htv && !chTv360(c)).map(async (c) => {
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

// 4.12.14: lịch của TV360 (công khai, không cần đăng nhập), mỗi kênh một lần hỏi; hỏi 8 kênh một lúc.
async function epgTv360(day: string) {
  const list = CHANNELS.filter((c) => chTv360(c));
  const out: Record<string, Program[]> = {};
  let ok = 0;
  const run = async () => {
    for (let c = list.shift(); c; c = list.shift()) {
      const r = await req(`https://tv360.vn/public/v1/live/get-live-schedule?id=${chTv360(c)}&datetime=${day}`, {}, 8000).catch(() => null);
      if (!r) continue;
      const rows = (JSON.parse(r.text).data?.schedules ?? [])
        .map((p: any) => ({ title: String(p.name ?? '').trim(), sub: String(p.description ?? '').trim(), from: +p.epochSt, to: +p.epochEt }))
        .filter((p: Program) => p.title && p.from && p.to > p.from)
        .sort((a: Program, b: Program) => a.from - b.from);
      if (rows.length) (out[c.id] = rows), ok++;
    }
  };
  await Promise.all(Array.from({ length: 8 }, run));
  if (!ok) throw new Error('epg');
  return out;
}
