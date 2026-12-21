// Tách hình và tiếng từ đoạn HLS (TS hoặc fMP4) mà không nén lại, rồi dựng phần mục lục của file MP4.
// Không phụ thuộc React Native để chạy thử được trên PC. Mọi mốc thời gian tính theo 1/90000 giây.
export type Sample = { t: number; c: number; key: boolean; size: number };
export type Track = { samples: Sample[]; data: Uint8Array; entry: Uint8Array };
export type Segment = { v?: Track; a?: Track };
export const HZ = 90000;
const WRAP = 2 ** 33;

// ---------- byte ----------
const cc = (s: string) => [s.charCodeAt(0), s.charCodeAt(1), s.charCodeAt(2), s.charCodeAt(3)];
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const be16 = (n: number) => [(n >> 8) & 255, n & 255];
export const be64 = (n: number) => [...be32(Math.floor(n / 2 ** 32)), ...be32(n >>> 0)];
export function concat(parts: ArrayLike<number>[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
export const box = (type: string, ...parts: ArrayLike<number>[]) => {
  const n = parts.reduce((s, p) => s + p.length, 8);
  return concat([be32(n), cc(type), ...parts]);
};
const name4 = (b: Uint8Array, i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);

// ---------- TS ----------
type Pes = { pts: number; dts: number; parts: Uint8Array[] };
export class TsReader {
  private rest: Uint8Array | null = null; // khung tiếng bị cắt ngang giữa hai gói
  private restT = 0;
  private set = { sps: null, pps: null };

  read(b: Uint8Array): Segment {
    let o = 0;
    while (o + 376 < b.length && !(b[o] === 0x47 && b[o + 188] === 0x47)) o++;
    let pmt = -1;
    let vp = -1;
    let ap = -1;
    const open: Record<number, Pes | undefined> = {};
    const vs: Pes[] = [];
    const as: Pes[] = [];
    for (; o + 188 <= b.length; o += 188) {
      if (b[o] !== 0x47) continue;
      const pid = ((b[o + 1] & 0x1f) << 8) | b[o + 2];
      const start = (b[o + 1] & 0x40) !== 0;
      const af = (b[o + 3] >> 4) & 3;
      if (!(af & 1)) continue;
      let p = o + 4 + (af === 3 ? b[o + 4] + 1 : 0);
      const end = o + 188;
      if (p >= end) continue;
      if (pid === 0 && start) {
        p += b[p] + 1;
        const stop = p + 3 + (((b[p + 1] & 0x0f) << 8) | b[p + 2]) - 4;
        for (let i = p + 8; i + 4 <= stop; i += 4)
          if (u16(b, i) !== 0) {
            pmt = ((b[i + 2] & 0x1f) << 8) | b[i + 3];
            break;
          }
      } else if (pid === pmt && start) {
        p += b[p] + 1;
        const stop = Math.min(end, p + 3 + (((b[p + 1] & 0x0f) << 8) | b[p + 2]) - 4);
        vp = ap = -1;
        for (let i = p + 12 + (((b[p + 10] & 0x0f) << 8) | b[p + 11]); i + 5 <= stop; i += 5 + (((b[i + 3] & 0x0f) << 8) | b[i + 4])) {
          const es = ((b[i + 1] & 0x1f) << 8) | b[i + 2];
          if (b[i] === 0x1b && vp < 0) vp = es;
          if (b[i] === 0x0f && ap < 0) ap = es;
          if (b[i] === 0x24) throw new Error('hevc');
        }
      } else if (pid === vp || pid === ap) {
        if ((b[o + 3] & 0xc0) !== 0) throw new Error('encrypted');
        if (start) {
          if (b[p] !== 0 || b[p + 1] !== 0 || b[p + 2] !== 1) continue;
          const f = b[p + 7] >> 6;
          const time = (i: number) => ((b[i] >> 1) & 7) * 2 ** 30 + ((b[i + 1] << 22) | ((b[i + 2] >> 1) << 15) | (b[i + 3] << 7) | (b[i + 4] >> 1));
          const pts = f & 2 ? time(p + 9) : -1;
          const list = pid === vp ? vs : as;
          const body = b.subarray(p + 9 + b[p + 8], end);
          // Gói không có mốc giờ là phần còn lại của khung trước.
          if (pts < 0 && list.length) {
            list[list.length - 1].parts.push(body);
            continue;
          }
          const pes: Pes = { pts, dts: f === 3 ? time(p + 14) : pts, parts: [body] };
          // Khung lớn bị cắt thành nhiều gói cùng mốc giờ (Điện Biên, 12 Mbps): vẫn là một khung.
          const prev = list[list.length - 1];
          if (pid === vp && prev && prev.dts === pes.dts) {
            prev.parts.push(body);
            open[pid] = prev;
            continue;
          }
          open[pid] = pes;
          list.push(pes);
        } else open[pid]?.parts.push(b.subarray(p, end));
      }
    }
    return { v: vs.length ? video(vs, this.set) : undefined, a: as.length ? this.audio(as) : undefined };
  }

  private audio(list: Pes[]): Track | undefined {
    const samples: Sample[] = [];
    const chunks: Uint8Array[] = [];
    let entry: Uint8Array | null = null;
    let first = -1;
    let t = this.restT;
    for (const pes of list) {
      let d = concat(pes.parts);
      const had = this.rest?.length ?? 0;
      if (this.rest) d = concat([this.rest, d]);
      this.rest = null;
      let i = 0;
      let fixed = false;
      while (i + 7 <= d.length) {
        if (d[i] !== 0xff || (d[i + 1] & 0xf6) !== 0xf0) {
          i++;
          continue;
        }
        const rate = RATES[(d[i + 2] >> 2) & 15];
        const len = ((d[i + 3] & 3) << 11) | (d[i + 4] << 3) | (d[i + 5] >> 5);
        const head = d[i + 1] & 1 ? 7 : 9;
        // Khung thật thì ngay sau nó là khung kế. Không phải vậy thì đây là mẩu thừa ở ranh giới hai đoạn, bỏ qua.
        const n = i + len;
        const lone = n + 1 < d.length && (d[n] !== 0xff || (d[n + 1] & 0xf6) !== 0xf0);
        if (!rate || len <= head || lone) {
          i++;
          continue;
        }
        if (i + len > d.length) break;
        // Mốc giờ của gói áp cho khung đầu tiên bắt đầu trong gói đó.
        if (i >= had && !fixed && pes.pts >= 0) {
          fixed = true;
          if (first < 0) first = pes.pts;
          t = near(pes.pts, first);
        }
        const ch = ((d[i + 2] & 1) << 2) | (d[i + 3] >> 6);
        entry ??= mp4a(rate, ch, (d[i + 2] >> 6) + 1);
        samples.push({ t, c: 0, key: true, size: len - head });
        chunks.push(d.subarray(i + head, i + len));
        t += (1024 * HZ) / rate;
        i += len;
      }
      if (i < d.length) this.rest = d.slice(i);
      this.restT = t;
    }
    return entry ? { samples, data: concat(chunks), entry } : undefined;
  }
  reset() {
    this.rest = null;
  }
}

const near = (t: number, ref: number) => (t < ref - WRAP / 2 ? t + WRAP : t > ref + WRAP / 2 ? t - WRAP : t);

function video(list: Pes[], keep: { sps: Uint8Array | null; pps: Uint8Array | null }): Track | undefined {
  const samples: Sample[] = [];
  const nals: Uint8Array[] = [];
  let sps: Uint8Array | null = null;
  let pps: Uint8Array | null = null;
  let size = 0;
  const first = list[0].dts;
  // Có đài để đuôi khung này ở đầu gói sau, nên nối liền cả đoạn rồi mới tách; khung thuộc về gói mà nó bắt đầu.
  const d = concat(list.flatMap((x) => x.parts));
  const at: number[] = []; // vị trí ngay sau mã đầu 00 00 01
  for (let i = d.indexOf(1, 2); i >= 0; i = d.indexOf(1, i + 1)) if (d[i - 1] === 0 && d[i - 2] === 0) at.push(i + 1);
  // Mỗi khung mở đầu bằng một dấu phân cách (loại 9). Đủ dấu cho mọi gói thì ghép theo thứ tự, vì dấu có thể nằm lọt sang gói trước.
  const marks = at.filter((i) => (d[i] & 31) === 9);
  const paired = marks.length === list.length;
  let k = 0;
  let until = 0;
  for (let g = 0; g < list.length; g++) {
    const pes = list[g];
    until = paired ? marks[g + 1] ?? Infinity : until + pes.parts.reduce((n, x) => n + x.length, 0);
    let bytes = 0;
    let key = false;
    for (; k < at.length && at[k] < until; k++) {
      let e = k + 1 < at.length ? at[k + 1] - 3 : d.length;
      while (e > at[k] && d[e - 1] === 0) e--;
      const n = d.subarray(at[k], e);
      const type = n[0] & 31;
      if (type === 7) {
        sps ??= n.slice();
        key = true;
      } else if (type === 8) pps ??= n.slice();
      else if (type === 9 || type === 12 || !n.length) continue;
      else {
        if (type === 5) key = true;
        nals.push(n);
        bytes += n.length + 4;
      }
    }
    if (!bytes) continue;
    const t = near(pes.dts, first);
    samples.push({ t, c: near(pes.pts, first) - t, key, size: bytes });
    size += bytes;
  }
  // Đoạn không mở đầu bằng khung khoá thì có thể không kèm bộ thông số: dùng của đoạn trước.
  sps = keep.sps = sps ?? keep.sps;
  pps = keep.pps = pps ?? keep.pps;
  if (!sps || !pps || !samples.length) return undefined;
  const data = new Uint8Array(size);
  let o = 0;
  for (const n of nals) {
    if (o + n.length + 4 > size) break;
    data.set(be32(n.length), o);
    data.set(n, o + 4);
    o += n.length + 4;
  }
  return { samples, data, entry: avc1(sps, pps) };
}

// ---------- mô tả hình và tiếng ----------
const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
function mp4a(rate: number, ch: number, obj: number) {
  const r = RATES.indexOf(rate);
  const asc = [(obj << 3) | (r >> 1), ((r & 1) << 7) | (ch << 3)];
  const d = (tag: number, ...p: number[]) => [tag, 0x80, 0x80, 0x80, p.length, ...p];
  const esds = d(3, 0, 0, 0, ...d(4, 0x40, 0x15, 0, 0, 0, ...be32(0), ...be32(0), ...d(5, ...asc)), ...d(6, 2));
  return box('mp4a', [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], be16(ch === 7 ? 8 : ch || 2), be16(16), [0, 0, 0, 0], be16(rate), [0, 0], box('esds', [0, 0, 0, 0], esds));
}

function avc1(sps: Uint8Array, pps: Uint8Array) {
  const s = spsInfo(sps);
  const high = [100, 110, 122, 144].includes(sps[1]) ? [0xfc | s.chroma, 0xf8 | s.luma, 0xf8 | s.chromaDepth, 0] : [];
  const avcC = box('avcC', [1, sps[1], sps[2], sps[3], 0xff, 0xe1], be16(sps.length), sps, [1], be16(pps.length), pps, high);
  const pasp = s.sar[0] !== s.sar[1] ? [box('pasp', be32(s.sar[0]), be32(s.sar[1]))] : [];
  return box('avc1', [0, 0, 0, 0, 0, 0, 0, 1], new Uint8Array(16), be16(s.w), be16(s.h), be32(0x480000), be32(0x480000), be32(0), be16(1), new Uint8Array(32), be16(24), be16(0xffff), avcC, ...pasp);
}

const SAR = [[1, 1], [1, 1], [12, 11], [10, 11], [16, 11], [40, 33], [24, 11], [20, 11], [32, 11], [80, 33], [18, 11], [15, 11], [64, 33], [160, 99], [4, 3], [3, 2], [2, 1]];
function spsInfo(sps: Uint8Array) {
  const r: number[] = [];
  for (let i = 1; i < sps.length; i++) if (!(i > 2 && sps[i] === 3 && sps[i - 1] === 0 && sps[i - 2] === 0)) r.push(sps[i]);
  let p = 0;
  const u = (n: number) => {
    let v = 0;
    while (n--) {
      v = v * 2 + (((r[p >> 3] ?? 0) >> (7 - (p & 7))) & 1);
      p++;
    }
    return v;
  };
  const ue = () => {
    let z = 0;
    while (z < 32 && !u(1)) z++;
    return 2 ** z - 1 + u(z);
  };
  const se = () => {
    const k = ue();
    return k & 1 ? (k + 1) / 2 : -k / 2;
  };
  const profile = u(8);
  u(16);
  ue();
  let chroma = 1;
  let luma = 0;
  let chromaDepth = 0;
  if ([100, 110, 122, 244, 44, 83, 86, 118, 128].includes(profile)) {
    chroma = ue();
    if (chroma === 3) u(1);
    luma = ue();
    chromaDepth = ue();
    u(1);
    if (u(1))
      for (let i = 0; i < (chroma === 3 ? 12 : 8); i++)
        if (u(1)) {
          let last = 8;
          let next = 8;
          for (let j = 0; j < (i < 6 ? 16 : 64); j++) {
            if (next) next = (last + se() + 256) % 256;
            last = next || last;
          }
        }
  }
  ue();
  const poc = ue();
  if (poc === 0) ue();
  else if (poc === 1) {
    u(1);
    se();
    se();
    for (let n = ue(); n > 0; n--) se();
  }
  ue();
  u(1);
  const mw = ue() + 1;
  const mh = ue() + 1;
  const frame = u(1);
  if (!frame) u(1);
  u(1);
  let w = mw * 16;
  let h = mh * 16 * (2 - frame);
  if (u(1)) {
    const cx = chroma === 1 || chroma === 2 ? 2 : 1;
    const cy = (chroma === 1 ? 2 : 1) * (2 - frame);
    w -= (ue() + ue()) * cx;
    h -= (ue() + ue()) * cy;
  }
  let sar = [1, 1];
  if (u(1) && u(1)) {
    const k = u(8);
    sar = k === 255 ? [u(16), u(16)] : SAR[k] ?? [1, 1];
    if (!sar[0] || !sar[1]) sar = [1, 1];
  }
  return { w, h, sar, chroma, luma, chromaDepth };
}

// ---------- fMP4 ----------
function* boxes(b: Uint8Array, from = 0, to = b.length): Generator<{ type: string; at: number; body: number; end: number }> {
  for (let i = from; i + 8 <= to; ) {
    let n = u32(b, i);
    let h = 8;
    if (n === 1) {
      n = u32(b, i + 8) * 2 ** 32 + u32(b, i + 12);
      h = 16;
    } else if (n === 0) n = to - i;
    if (n < h || i + n > to) return;
    yield { type: name4(b, i + 4), at: i, body: i + h, end: i + n };
    i += n;
  }
}
const find = (b: Uint8Array, path: string[], from = 0, to = b.length): { at: number; body: number; end: number } | null => {
  for (const x of boxes(b, from, to)) if (x.type === path[0]) return path.length === 1 ? x : find(b, path.slice(1), x.body, x.end);
  return null;
};

type Init = { id: number; kind: 'v' | 'a'; hz: number; entry: Uint8Array; dur: number; size: number; flags: number };
export function readInit(b: Uint8Array): Init[] {
  const moov = find(b, ['moov']);
  if (!moov) throw new Error('no moov');
  const out: Init[] = [];
  for (const t of boxes(b, moov.body, moov.end)) {
    if (t.type !== 'trak') continue;
    const tk = find(b, ['tkhd'], t.body, t.end)!;
    const md = find(b, ['mdia', 'mdhd'], t.body, t.end)!;
    const sd = find(b, ['mdia', 'minf', 'stbl', 'stsd'], t.body, t.end)!;
    const e = boxes(b, sd.body + 8, sd.end).next().value;
    if (!e) continue;
    if (e.type === 'encv' || e.type === 'enca') throw new Error('encrypted');
    const kind = e.type === 'avc1' || e.type === 'avc3' ? 'v' : e.type === 'mp4a' ? 'a' : null;
    if (!kind) throw new Error(`codec ${e.type}`);
    out.push({ id: u32(b, tk.body + (b[tk.body] ? 20 : 12)), kind, hz: u32(b, md.body + (b[md.body] ? 20 : 12)), entry: b.slice(e.at, e.end), dur: 0, size: 0, flags: 0 });
  }
  const mvex = find(b, ['mvex'], moov.body, moov.end);
  if (mvex)
    for (const x of boxes(b, mvex.body, mvex.end)) {
      const t = x.type === 'trex' && out.find((i) => i.id === u32(b, x.body + 4));
      if (t) Object.assign(t, { dur: u32(b, x.body + 12), size: u32(b, x.body + 16), flags: u32(b, x.body + 20) });
    }
  return out;
}

export function readFragment(b: Uint8Array, inits: Init[]): Segment {
  const out: Segment = {};
  const chunks: Record<string, Uint8Array[]> = { v: [], a: [] };
  for (const m of boxes(b)) {
    if (m.type !== 'moof') continue;
    for (const f of boxes(b, m.body, m.end)) {
      if (f.type !== 'traf') continue;
      const h = find(b, ['tfhd'], f.body, f.end)!;
      const fl = u32(b, h.body) & 0xffffff;
      const it = inits.find((i) => i.id === u32(b, h.body + 4)) ?? (inits.length === 1 ? inits[0] : null);
      if (!it) continue;
      let p = h.body + 8;
      let base = m.at;
      if (fl & 1) {
        base = u32(b, p) * 2 ** 32 + u32(b, p + 4);
        p += 8;
      }
      if (fl & 2) p += 4;
      const take = (bit: number, def: number) => (fl & bit ? u32(b, (p += 4) - 4) : def);
      const dur = take(8, it.dur);
      const size = take(16, it.size);
      const flags = take(32, it.flags);
      const td = find(b, ['tfdt'], f.body, f.end);
      let t = td ? (b[td.body] ? u32(b, td.body + 4) * 2 ** 32 + u32(b, td.body + 8) : u32(b, td.body + 4)) : 0;
      const tr = (out[it.kind] ??= { samples: [], data: new Uint8Array(0), entry: it.entry });
      const k = HZ / it.hz;
      let next = base;
      for (const r of boxes(b, f.body, f.end)) {
        if (r.type !== 'trun') continue;
        const rf = u32(b, r.body) & 0xffffff;
        const n = u32(b, r.body + 4);
        let q = r.body + 8;
        let off = next;
        if (rf & 1) {
          off = base + (u32(b, q) | 0);
          q += 4;
        }
        let ff = -1;
        if (rf & 4) {
          ff = u32(b, q);
          q += 4;
        }
        const start = off;
        for (let i = 0; i < n; i++) {
          const g = (bit: number, def: number) => (rf & bit ? u32(b, (q += 4) - 4) : def);
          const d = g(0x100, dur);
          const s = g(0x200, size);
          const sf = g(0x400, i === 0 && ff >= 0 ? ff : flags);
          const c = g(0x800, 0) | 0;
          tr.samples.push({ t: t * k, c: c * k, key: it.kind === 'a' || !(sf & 0x10000), size: s });
          t += d;
          off += s;
        }
        chunks[it.kind].push(b.subarray(start, off));
        next = off;
      }
    }
  }
  for (const k of ['v', 'a'] as const) if (out[k]) out[k]!.data = concat(chunks[k]);
  return out;
}

// ---------- sổ chỉ mục và mục lục MP4 ----------
// Một dòng cho mỗi đoạn đã nằm trọn trên đĩa. v = [cỡ, giờ, lệch hiện, khung khoá, ...], a = [cỡ, giờ tính theo mẫu, ...].
export type Line = { ve?: string; ae?: string; vo: number; v: number[]; vi: number; ao: number; a: number[] };
export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
export const dims = (avc: Uint8Array) => `${u16(avc, 32)}x${u16(avc, 34)}`;
export const rateOf = (aac: Uint8Array) => u16(aac, 32);
const aacInfo = (aac: Uint8Array) => hex(aac.subarray(24, 34));

// Xếp các đoạn lên một dòng thời gian liền mạch. Thiếu đoạn thì cắt chung cả hình lẫn tiếng để không lệch nhau.
export class Timeline {
  private off = 0;
  private started = false;
  private vEnd = 0;
  private aNext = 0; // theo mẫu tiếng
  private lastV = 0;
  private entries: string[] = [];
  private aEntry = '';
  private size = '';
  seconds = 0;
  skipped = 0; // số giây luồng tự nhảy cóc ở đoạn vừa thêm

  // Trả null nếu đoạn chưa dùng được, ném 'split' nếu phải sang file mới.
  add(s: Segment, gap: boolean, at: number): { line: Line; data: Uint8Array } | 'dup' | null {
    if (!s.v || !s.a) return null;
    const rate = rateOf(s.a.entry);
    if (this.started && (dims(s.v.entry) !== this.size || aacInfo(s.a.entry) !== this.aEntry)) throw new Error('split');
    let vs = s.v.samples;
    let vd = s.v.data;
    let as = s.a.samples;
    let ad = s.a.data;
    const end = Math.max(this.vEnd, (this.aNext * HZ) / rate);
    const jump = this.started ? Math.abs(vs[0].t - this.off - this.vEnd) : 0;
    const ahead = (vs[0].t - this.off - this.vEnd) / HZ;
    this.skipped = this.started && !gap && ahead > 0.5 && ahead < 120 ? ahead : 0;
    // Máy chủ phát lại đoạn đã ghi (giờ nằm trọn trong một phút vừa rồi): bỏ, không ghi hai lần.
    const tail = vs[vs.length - 1].t - this.off;
    if (this.started && jump > HZ / 2 && tail < this.vEnd && tail > this.vEnd - 60 * HZ) return 'dup';
    // Đồng hồ tiếng tự nhảy riêng thì cũng phải căn lại từ đầu phần mới.
    const skew = this.started ? Math.abs(as[0].t - this.off - (this.aNext * HZ) / rate) : 0;
    if (!this.started || gap || jump > HZ / 2 || skew > 2 * HZ) {
      // Bắt đầu phần mới: phải từ khung khoá, bỏ tiếng đi trước hình.
      const k = vs.findIndex((x) => x.key);
      if (k < 0) return null;
      vd = vd.subarray(vs.slice(0, k).reduce((n, x) => n + x.size, 0));
      vs = vs.slice(k);
      const t0 = vs[0].t + vs[0].c;
      const j = as.findIndex((x) => x.t + (1024 * HZ) / rate > t0);
      if (j < 0 || Math.abs(as[j].t - t0) > 3 * HZ) return null;
      ad = ad.subarray(as.slice(0, j).reduce((n, x) => n + x.size, 0));
      as = as.slice(j);
      this.off = Math.min(vs[0].t, as[0].t) - end;
      if (!this.started) this.aNext = Math.round(((as[0].t - this.off) * rate) / HZ);
      this.vEnd = end;
    }
    const line: Line = { vo: at, v: [], vi: 0, ao: at + vd.length, a: [] };
    const e = hex(s.v.entry);
    line.vi = this.entries.indexOf(e);
    if (line.vi < 0) {
      line.vi = this.entries.push(e) - 1;
      line.ve = e;
    }
    if (!this.started) {
      line.ae = hex(s.a.entry);
      this.aEntry = aacInfo(s.a.entry);
      this.size = dims(s.v.entry);
      this.started = true;
    }
    for (const x of vs) {
      const t = Math.max(Math.round(x.t - this.off), line.v.length || this.lastV ? this.lastV + 1 : 0);
      line.v.push(x.size, t, Math.round(x.c), x.key ? 1 : 0);
      this.lastV = t;
    }
    const n = vs.length;
    this.vEnd = this.lastV + (n > 1 ? Math.round((vs[n - 1].t - vs[0].t) / (n - 1)) : HZ / 25);
    // Tiếng chạy đều 1024 mẫu mỗi khung; chỉ chỉnh khi lệch quá một khung, nên không bao giờ trôi dần.
    const keep: Uint8Array[] = [];
    let o = 0;
    for (const x of as) {
      const real = ((x.t - this.off) * rate) / HZ;
      if (real < this.aNext - 1024) {
        o += x.size;
        continue;
      }
      const t = real > this.aNext + 1024 ? Math.round(real) : this.aNext;
      line.a.push(x.size, t);
      keep.push(ad.subarray(o, o + x.size));
      o += x.size;
      this.aNext = t + 1024;
    }
    this.seconds = this.vEnd / HZ;
    return { line, data: concat([vd, ...keep]) };
  }
}

class Buf {
  b = new Uint8Array(1 << 16);
  n = 0;
  put(v: number) {
    if (this.n + 4 > this.b.length) {
      const x = new Uint8Array(this.b.length * 2);
      x.set(this.b);
      this.b = x;
    }
    this.b[this.n++] = v >>> 24;
    this.b[this.n++] = v >>> 16;
    this.b[this.n++] = v >>> 8;
    this.b[this.n++] = v;
  }
  get() {
    return this.b.subarray(0, this.n);
  }
}
const runs = () => {
  const b = new Buf();
  let n = 0;
  let c = 0;
  let last = 0;
  const end = () => {
    if (c) {
      b.put(c);
      b.put(last);
      n++;
    }
  };
  return {
    add(v: number) {
      if (c && v === last) return void c++;
      end();
      c = 1;
      last = v;
    },
    done() {
      end();
      return concat([be32(n), b.get()]);
    },
  };
};

const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(be32);
// Đầu file: ftyp rồi mdat dạng 64 bit; cỡ mdat được điền lại khi chốt file.
export const HEAD = concat([box('ftyp', cc('isom'), be32(512), cc('isom'), cc('iso2'), cc('avc1'), cc('mp41')), be32(1), cc('mdat'), be64(16)]);
export const MDAT = HEAD.length - 16;

export function buildMoov(lines: Line[], made: number) {
  if (!lines.length) throw new Error('empty');
  const ve = lines.filter((l) => l.ve).map((l) => unhex(l.ve!));
  const ae = unhex(lines[0].ae!);
  const rate = rateOf(ae);
  const now = Math.floor(made / 1000) + 2082844800;
  const [w, h] = dims(ve[0]).split('x').map(Number);

  const track = (kind: 'v' | 'a') => {
    const video = kind === 'v';
    const step = video ? 4 : 2;
    const sz = new Buf();
    const key = new Buf();
    const stts = runs();
    const ctts = runs();
    const stsc = new Buf();
    const co = new Buf();
    let n = 0;
    let chunk = 0;
    let lastN = -1;
    let lastI = -1;
    let prev = -1;
    let dur = video ? HZ / 25 : 1024;
    let neg = false;
    const t0 = lines.find((l) => l[kind].length)![kind][1];
    for (const l of lines) {
      const s = l[kind];
      if (!s.length) continue;
      chunk++;
      const c = s.length / step;
      const id = video ? l.vi + 1 : 1;
      if (c !== lastN || id !== lastI) {
        stsc.put(chunk);
        stsc.put(c);
        stsc.put(id);
        lastN = c;
        lastI = id;
      }
      const at = video ? l.vo : l.ao;
      co.put(Math.floor(at / 2 ** 32));
      co.put(at >>> 0);
      for (let i = 0; i < s.length; i += step) {
        sz.put(s[i]);
        n++;
        if (prev >= 0) stts.add((dur = Math.max(1, s[i + 1] - prev)));
        prev = s[i + 1];
        if (video) {
          if (s[i + 2] < 0) neg = true;
          ctts.add(s[i + 2]);
          if (s[i + 3]) key.put(n);
        }
      }
    }
    // Khung cuối dài bằng khung thường; khung tiếng luôn 1024 mẫu.
    const tail = video ? Math.min(dur, HZ / 10) : 1024;
    stts.add(tail);
    const total = prev - t0 + tail;
    const hz = video ? HZ : rate;
    const entries = video ? ve : [ae];
    const stbl = box(
      'stbl',
      box('stsd', be32(0), be32(entries.length), ...entries),
      box('stts', be32(0), stts.done()),
      ...(video ? [box('ctts', be32(neg ? 0x1000000 : 0), ctts.done()), box('stss', be32(0), be32(key.n / 4), key.get())] : []),
      box('stsc', be32(0), be32(stsc.n / 12), stsc.get()),
      box('stsz', be32(0), be32(0), be32(n), sz.get()),
      box('co64', be32(0), be32(co.n / 8), co.get()),
    );
    return { stbl, total, hz, t0: (t0 * HZ) / hz, c0: video ? lines[0].v[2] : 0 };
  };

  const v = track('v');
  const a = track('a');
  // Mốc 0 của phim là lúc khung hình đầu tiên hiện ra.
  const zero = v.t0 + v.c0;
  const lead = Math.round(a.t0 - zero);
  const vLen = v.total;
  const aLen = Math.round((a.total * HZ) / rate);
  const edit = (rows: [number, number][]) => box('edts', box('elst', be32(0), be32(rows.length), ...rows.map(([d, m]) => [...be32(d), ...be32(m), 0, 1, 0, 0])));
  const skip = Math.max(0, -lead);
  const aEdit = lead > 0 ? edit([[lead, 0xffffffff], [aLen, 0]]) : edit([[aLen - skip, Math.round((skip * rate) / HZ)]]);
  const vSpan = vLen;
  const aSpan = lead > 0 ? lead + aLen : aLen - skip;
  const trak = (id: number, t: typeof v, span: number, ed: Uint8Array) => {
    const video = id === 1;
    return box(
      'trak',
      box('tkhd', be32(3), be32(now), be32(now), be32(id), be32(0), be32(span), be32(0), be32(0), be16(0), be16(video ? 0 : 1), be16(video ? 0 : 0x100), be16(0), MATRIX, be32(video ? w * 65536 : 0), be32(video ? h * 65536 : 0)),
      ed,
      box(
        'mdia',
        box('mdhd', [1, 0, 0, 0], be64(now), be64(now), be32(t.hz), be64(t.total), be16(0x55c4), be16(0)),
        box('hdlr', be32(0), be32(0), cc(video ? 'vide' : 'soun'), new Uint8Array(12), [0]),
        box('minf', video ? box('vmhd', be32(1), new Uint8Array(8)) : box('smhd', be32(0), be32(0)), box('dinf', box('dref', be32(0), be32(1), box('url ', be32(1)))), t.stbl),
      ),
    );
  };
  const moov = box(
    'moov',
    box('mvhd', be32(0), be32(now), be32(now), be32(HZ), be32(Math.max(vSpan, aSpan)), be32(0x10000), be16(0x100), new Uint8Array(10), MATRIX, new Uint8Array(24), be32(3)),
    trak(1, v, vSpan, edit([[vLen, v.c0]])),
    trak(2, a, aSpan, aEdit),
  );
  return { moov, seconds: vLen / HZ };
}
