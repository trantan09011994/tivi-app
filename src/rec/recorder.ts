// Vòng ghi: theo danh sách đoạn của luồng trực tiếp, tải nguyên từng đoạn rồi nối vào file MP4 đang mở.
// Chỉ nói chuyện với bên ngoài qua `Io`, nên chạy thử được trên PC với luồng thật.
import { be64, buildMoov, HEAD, Line, MDAT, readFragment, readInit, Segment, Timeline, TsReader } from './media';

export type Files = {
  append(b: Uint8Array): void; // nối vào cuối file hình
  note(line: string): void; // nối một dòng vào sổ chỉ mục
};
export type Io = {
  text(url: string): Promise<{ text: string; url: string }>;
  bytes(url: string): Promise<Uint8Array>;
  open(part: number): Files;
  links(fresh: boolean): Promise<string[]>; // các luồng của kênh, tốt nhất trước
};
export type Meta = { ch: string; title: string; at: number };
export type Stat = { seconds: number; bytes: number; lost: number; parts: number; live: boolean };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hostOf = (u: string) => u.split('/')[2] ?? '';
const abs = (u: string, base: string) => {
  if (/^https?:/.test(u)) return u;
  const b = base.split('?')[0];
  const root = b.match(/^https?:\/\/[^/]+/)![0];
  if (u.startsWith('/')) return root + u;
  const dir = b.slice(root.length).split('/').slice(1, -1);
  for (const s of u.split('/')) {
    if (s === '..') dir.pop();
    else if (s !== '.') dir.push(s);
  }
  return `${root}/${dir.join('/')}`;
};

// File fMP4 trọn vẹn thì các hộp nối nhau khít tới byte cuối.
function whole(b: Uint8Array) {
  let i = 0;
  while (i + 8 <= b.length) {
    const n = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    if (n < 8) return n === 0 || n === 1;
    i += n;
  }
  return i === b.length;
}

type Media = { n: number; url: string; dur: number; disc: boolean; map: string };
function playlist(text: string, base: string): { list: Media[]; ended: boolean; target: number } {
  if (!text.startsWith('#EXTM3U')) throw new Error('not a playlist');
  if (/#EXT-X-KEY:(?!METHOD=NONE)/.test(text)) throw new Error('encrypted');
  let n = +(text.match(/#EXT-X-MEDIA-SEQUENCE:(\d+)/)?.[1] ?? 0);
  let dur = 0;
  let disc = false;
  let map = '';
  const list: Media[] = [];
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    if (l.startsWith('#EXTINF:')) dur = parseFloat(l.slice(8));
    else if (l === '#EXT-X-DISCONTINUITY') disc = true;
    else if (l.startsWith('#EXT-X-MAP:')) map = abs(l.match(/URI="([^"]+)"/)?.[1] ?? '', base);
    else if (l && l[0] !== '#') {
      list.push({ n: n++, url: abs(l, base), dur, disc, map });
      disc = false;
    }
  }
  return { list, ended: text.includes('#EXT-X-ENDLIST'), target: +(text.match(/TARGETDURATION:(\d+)/)?.[1] ?? 4) };
}

export class Recorder {
  stat: Stat = { seconds: 0, bytes: 0, lost: 0, parts: 1, live: true };
  private stopping = false;
  private part = 0;
  private files: Files;
  private line = new Timeline();
  private size = HEAD.length;
  private before = 0; // số giây của các phần trước
  private ts = new TsReader();
  private inits = new Map<string, ReturnType<typeof readInit>>();
  private v = '';
  private a = '';
  private host = '';
  private last = -1;
  private gap = true;
  private seen: string[] = []; // địa chỉ các đoạn vừa ghi
  private moved = Date.now();

  constructor(private io: Io, private meta: Meta, private changed: (s: Stat) => void, private max = 0) {
    this.files = this.begin();
  }

  private begin() {
    const f = this.io.open(++this.part);
    f.append(HEAD);
    f.note(JSON.stringify(this.meta));
    this.line = new Timeline();
    this.size = HEAD.length;
    this.stat.parts = this.part;
    return f;
  }

  stop() {
    this.stopping = true;
  }

  // Chọn luồng: giữ máy chủ đang ghi nếu còn, chỉ đổi khi máy chủ đó hỏng.
  private async connect(fresh: boolean, avoid = '') {
    const all = await this.io.links(fresh);
    const order = [...all].sort((x, y) => +(hostOf(y) === this.host && this.host !== avoid) - +(hostOf(x) === this.host && this.host !== avoid) || +(hostOf(x) === avoid) - +(hostOf(y) === avoid));
    let err: unknown = new Error('no link');
    for (const u of order) {
      try {
        const m = await this.io.text(u);
        const rows = m.text.split('\n');
        const vs = rows
          .map((l, i) => (l.startsWith('#EXT-X-STREAM-INF') ? { h: +(l.match(/RESOLUTION=\d+x(\d+)/)?.[1] ?? 0), bw: +(l.match(/[:,]BANDWIDTH=(\d+)/)?.[1] ?? 0), url: abs(rows.slice(i + 1).find((x) => x.trim() && x[0] !== '#')!.trim(), m.url), g: l.match(/AUDIO="([^"]+)"/)?.[1] } : null))
          .filter((x) => !!x)
          .sort((x, y) => y.h - x.h || y.bw - x.bw);
        // Mức cao nhất không vượt mức đã chọn; đài chỉ có mức cao hơn thì lấy mức thấp nhất.
        const v = this.max ? vs.find((x) => x.h && x.h <= this.max) ?? vs[vs.length - 1] : vs[0];
        const au = v?.g && rows.find((l) => l.startsWith('#EXT-X-MEDIA') && l.includes('TYPE=AUDIO') && l.includes(`GROUP-ID="${v.g}"`))?.match(/URI="([^"]+)"/)?.[1];
        const vu = v?.url ?? m.url;
        const p = playlist((await this.io.text(vu)).text, vu);
        if (!p.list.length) throw new Error('empty playlist');
        const h = hostOf(u);
        // Cùng máy chủ thì số thứ tự đoạn vẫn nối tiếp, tải bù được phần còn giữ lại.
        const same = h === this.host && this.last >= p.list[0].n - 500 && this.last <= p.list[p.list.length - 1].n + 5;
        if (!same) {
          this.last = -1;
          this.gap = true;
        }
        this.v = vu;
        this.a = au ? abs(au, m.url) : '';
        this.host = h;
        this.moved = Date.now();
        return;
      } catch (e) {
        err = e;
      }
    }
    throw err;
  }

  private async fetchSeg(m: Media): Promise<Uint8Array> {
    let err: unknown;
    for (let i = 0; i < 4; i++) {
      try {
        const b = await this.io.bytes(m.url);
        // Tải dở hoặc máy chủ trả trang báo lỗi: coi như chưa tải được, thử lại.
        // Chỉ xét đuôi của chính tên đoạn: kênh chủ đề VTVgo có đoạn ".../ten-phim.mp4/seg-12-v1-a1.ts" vẫn là TS.
        const ts = !m.map && !/\.(m4s|mp4)$/i.test(m.url.split('?')[0]);
        if (b.length < 188 || (ts && (b.length % 188 !== 0 || b[0] !== 0x47)) || (!ts && !whole(b))) throw new Error('cut');
        return b;
      } catch (e) {
        err = e;
        await sleep(300 * (i + 1));
      }
    }
    throw err;
  }

  private async decode(m: Media): Promise<Segment> {
    const b = await this.fetchSeg(m);
    if (!m.map) return this.ts.read(b);
    let init = this.inits.get(m.map);
    if (!init) {
      init = readInit(await this.fetchSeg({ ...m, url: m.map }));
      this.inits.set(m.map, init);
    }
    return readFragment(b, init);
  }

  // Trả về false khi đoạn không dùng được.
  private write(s: Segment) {
    let r: ReturnType<Timeline['add']>;
    try {
      r = this.line.add(s, this.gap, this.size);
    } catch (e) {
      if ((e as Error).message !== 'split') throw e;
      // Đài đổi cỡ hình hoặc kiểu tiếng: sang file mới thay vì nối ẩu.
      this.before += this.line.seconds;
      this.files = this.begin();
      r = this.line.add(s, true, this.size);
    }
    if (r === 'dup') return true;
    if (!r) return false;
    this.gap = false;
    this.stat.lost += this.line.skipped;
    // Hình nằm trên đĩa xong mới ghi sổ: app bị tắt lúc nào thì sổ cũng chỉ trỏ tới phần đã có.
    this.files.append(r.data);
    this.files.note(JSON.stringify(r.line));
    this.size += r.data.length;
    this.stat.bytes += r.data.length;
    this.stat.seconds = this.before + this.line.seconds;
    return true;
  }

  private async round() {
    const [pv, pa] = await Promise.all([this.io.text(this.v), this.a ? this.io.text(this.a) : null]);
    const v = playlist(pv.text, pv.url);
    const a = pa && playlist(pa.text, pa.url);
    // Đài khởi động lại, đánh số đoạn từ đầu: theo số mới.
    if (this.last > v.list[v.list.length - 1]?.n + 20) {
      this.last = v.list[0].n - 1;
      this.gap = true;
      this.ts.reset();
    }
    let news = v.list.filter((m) => m.n > this.last);
    // Bắt đầu từ đoạn mới nhất, không lấy lùi về trước lúc bấm ghi.
    if (this.last < 0) news = news.slice(-1);
    for (const m of news) {
      if (this.seen.includes(m.url)) {
        this.last = m.n;
        continue;
      }
      if (this.last >= 0 && m.n > this.last + 1) {
        this.stat.lost += (m.n - this.last - 1) * m.dur;
        this.gap = true;
        this.ts.reset();
      }
      const am = a?.list.find((x) => x.n === m.n);
      if (a && !am) {
        if (a.list[a.list.length - 1].n < m.n) break; // tiếng của đoạn này chưa lên, chờ vòng sau
      }
      try {
        const [sv, sa] = await Promise.all([this.decode(m), am ? this.decode(am) : null]);
        if (m.disc) {
          this.gap = true;
        }
        const ok = this.write(sa ? { v: sv.v, a: sa.a } : sv);
        if (!ok && this.stat.seconds) {
          this.stat.lost += m.dur;
          this.gap = true;
        }
        this.seen = [...this.seen.slice(-40), m.url];
      } catch (e) {
        if (/hevc|encrypted|codec|space|disk/i.test(String(e))) throw e;
        this.stat.lost += m.dur;
        this.gap = true;
        this.ts.reset();
      }
      this.last = m.n;
      this.moved = Date.now();
      this.changed({ ...this.stat });
      if (this.stopping) return 0;
    }
    return Math.max(800, Math.min(3000, (v.target * 1000) / 2));
  }

  // Chạy tới khi bấm dừng hoặc tới giờ. Mất mạng thì cứ chờ và tải bù.
  async run(until = Infinity) {
    let fails = 0;
    let linked = 0;
    while (!this.stopping && Date.now() < until) {
      try {
        if (!this.v) {
          await this.connect(false);
          linked = Date.now();
        }
        const wait = await this.round();
        fails = 0;
        this.live(true);
        // Đài đứng danh sách hơn 25 giây: thử máy chủ khác.
        if (Date.now() - this.moved > 25e3) {
          await this.connect(true, this.host);
          linked = Date.now();
        }
        await sleep(wait);
      } catch (e) {
        if (/hevc|encrypted|codec|space|disk/i.test(String(e))) throw e;
        fails++;
        if (Date.now() - this.moved > 8000) this.live(false);
        await sleep(Math.min(2000, 400 * fails));
        // Link có thể hết hạn: xin link mới, ưu tiên đúng máy chủ cũ.
        if (fails >= 3 && Date.now() - linked > 6000) {
          linked = Date.now();
          await this.connect(true, fails > 12 ? this.host : '').catch(() => {});
        }
      }
    }
    return this.stat;
  }
  private live(on: boolean) {
    if (this.stat.live === on) return;
    this.stat.live = on;
    this.changed({ ...this.stat });
  }
}

// Chốt file: dùng chung cho bấm dừng và cứu bản ghi sau khi app bị tắt.
export type Disk = { size(): number; put(at: number, b: Uint8Array): void };
export function finish(book: string, disk: Disk) {
  const rows = book.split('\n');
  const meta = JSON.parse(rows[0]) as Meta;
  const size = disk.size();
  const lines: Line[] = [];
  for (const r of rows.slice(1)) {
    if (!r) continue;
    let l: Line;
    try {
      l = JSON.parse(r);
    } catch {
      break; // dòng cuối viết dở
    }
    let end = l.ao;
    for (let i = 0; i < l.a.length; i += 2) end += l.a[i];
    if (end > size) break;
    lines.push(l);
  }
  const { moov, seconds } = buildMoov(lines, meta.at);
  disk.put(size, moov);
  disk.put(MDAT + 8, new Uint8Array(be64(size - MDAT)));
  return { meta, seconds };
}
