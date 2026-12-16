// Lấy và xếp hạng tin. File này không phụ thuộc React Native để chạy thử được bằng Node.

export type Period = 'day' | 'week' | 'month' | 'year';

export type Story = {
  title: string;
  link: string;
  source: string;
  time: number;
  /** Số báo khác nhau cùng đưa tin (tính trong dữ liệu tải được) */
  outlets: number;
  /** Trang của báo, ví dụ "https://vnexpress.net" (để lấy biểu tượng báo) */
  site?: string;
  /** Ảnh và link bài gốc, lấy từ RSS chính thức của báo nếu tìm được bài cùng sự kiện */
  img?: string;
  url?: string;
};

type Article = Omit<Story, 'outlets'>;
/** Tin hot của các tháng đã kết thúc, khoá dạng "2026-11" */
export type MonthCache = Record<string, Story[]>;
type Progress = (done: number, total: number) => void;

const DAY = 86_400_000;
const BASE = 'https://news.google.com/rss';
const LOCALE = 'hl=vi&gl=VN&ceid=VN:vi';
const SITES = [
  'vnexpress.net',
  'tuoitre.vn',
  'thanhnien.vn',
  'dantri.com.vn',
  'vietnamnet.vn',
  'tienphong.vn',
  'znews.vn',
  'laodong.vn',
];

// Mục đăng lặp lại hằng ngày, báo nào cũng có nên sẽ chiếm bảng xếp hạng nếu không bỏ.
const ROUTINE =
  /xổ số|xsm[bnt]|vietlott|giá (vàng|bạc|xăng|dầu|heo|cà phê|tiêu|lúa|gạo|usd|sầu riêng)|tỷ giá|tỉ giá|dự báo thời tiết|thời tiết hôm nay|tử vi|con giáp|lịch thi đấu|trực tiếp|link xem|nhận định|bản tin|tin nóng|tin tức, sự kiện|điểm tin|thành ngữ|đố vui|tra cứu|lịch âm/i;

function decode(s: string): string {
  return s
    .replace(/^<!\[CDATA\[|\]\]>$/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();
}

function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : '';
}

// Google ghi cùng một báo theo nhiều cách, ví dụ "Thanh Niên" và "Báo Thanh Niên".
const cleanSource = (s: string) => s.replace(/^Báo (điện tử )?/i, '').trim();

function parseFeed(xml: string): (Article & { related: number })[] {
  return xml
    .split('<item>')
    .slice(1)
    .map((item) => {
      const rawSource = tag(item, 'source');
      const site = item.match(/<source url="(https:\/\/[^"]+)"/)?.[1];
      const source = cleanSource(rawSource);
      let title = tag(item, 'title');
      if (rawSource && title.endsWith(` - ${rawSource}`)) title = title.slice(0, -rawSource.length - 3);
      const description = tag(item, 'description');
      const names = [...description.matchAll(/<font[^>]*>([^<]*)<\/font>/g)].map((m) => cleanSource(m[1]));
      return {
        title: title.normalize('NFC'),
        link: tag(item, 'link'),
        source,
        site,
        time: Date.parse(tag(item, 'pubDate')),
        related: new Set([source, ...names]).size,
      };
    })
    .filter((a) => a.title && a.link.startsWith('https://') && !Number.isNaN(a.time));
}

async function fetchFeed(url: string) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseFeed(await res.text());
  } finally {
    clearTimeout(timer);
  }
}

const isNews = (a: Article) => !ROUTINE.test(a.title) && a.title.split(/\s+/).length >= 6;

async function loadDay(): Promise<Story[]> {
  // Google đã xếp sẵn theo độ nổi bật nên giữ nguyên thứ tự.
  const items = await fetchFeed(`${BASE}?${LOCALE}`);
  return items
    .filter((a) => isNews(a) && Date.now() - a.time < 1.5 * DAY)
    .slice(0, 10)
    .map(({ related, ...a }) => ({ ...a, outlets: related }));
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Tải bài của 8 báo trong [from, to), chia thành nhiều khoảng vì mỗi lần Google chỉ trả tối đa 100 bài. */
async function fetchRange(from: number, to: number, parts: number, onStep: () => void) {
  const step = (to - from) / parts;
  const jobs: string[] = [];
  for (let k = 0; k < parts; k++) {
    const a = from + step * k;
    for (const site of SITES) {
      const q = `site:${site} after:${iso(a - DAY)} before:${iso(a + step + DAY)}`;
      jobs.push(`${BASE}/search?q=${encodeURIComponent(q)}&${LOCALE}`);
    }
  }
  const out: Article[] = [];
  let failed = 0;
  let next = 0;
  let lastError = '';
  const worker = async () => {
    while (next < jobs.length) {
      const url = jobs[next++];
      try {
        for (const { related, ...a } of await fetchFeed(url)) out.push(a);
      } catch (e) {
        failed++;
        lastError = e instanceof Error ? e.message : String(e);
      }
      onStep();
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (failed > jobs.length / 3) throw new Error(`Không tải được tin (${lastError}). Kiểm tra mạng rồi thử lại.`);
  return {
    articles: out.filter((a) => isNews(a) && a.time >= from && a.time < to),
    complete: failed === 0,
  };
}

function bigrams(title: string): Set<string> {
  const w = title
    .toLowerCase()
    .split(/[\s.,:;!?'"“”‘’()[\]\-–/|…]+/)
    .filter(Boolean);
  const set = new Set<string>();
  for (let i = 0; i + 1 < w.length; i++) set.add(`${w[i]} ${w[i + 1]}`);
  return set;
}

/** Gom bài có tiêu đề giống nhau thành một tin; tin càng nhiều báo đưa thì càng hot. */
export function rank(input: Article[], limit: number): Story[] {
  const seen = new Set<string>();
  const items = input.filter((a) => {
    const key = `${a.source}|${a.title.toLowerCase()}`;
    return seen.has(key) ? false : !!seen.add(key);
  });
  const grams = items.map((a) => bigrams(a.title));
  const index = new Map<string, number[]>();
  grams.forEach((set, i) => set.forEach((g) => index.set(g, [...(index.get(g) ?? []), i])));
  const weight = (g: string) => Math.log(items.length / index.get(g)!.length) ** 2;
  const norm = grams.map((set) => Math.sqrt([...set].reduce((s, g) => s + weight(g), 0)) || 1);

  const near = grams.map((set, i) => {
    const dot = new Map<number, number>();
    set.forEach((g) => {
      const w = weight(g);
      for (const j of index.get(g)!) dot.set(j, (dot.get(j) ?? 0) + w);
    });
    return [...dot].filter(([j, d]) => j === i || d / (norm[i] * norm[j]) > 0.25).map(([j]) => j);
  });

  const used = new Set<number>();
  const result: Story[] = [];
  while (result.length < limit) {
    let best = -1;
    let bestScore = 0;
    let bestOutlets = 0;
    for (let i = 0; i < items.length; i++) {
      if (used.has(i)) continue;
      const group = near[i].filter((j) => !used.has(j));
      const outlets = new Set(group.map((j) => items[j].source)).size;
      const score = outlets + Math.min(group.length, 50) / 100;
      if (score > bestScore) [best, bestScore, bestOutlets] = [i, score, outlets];
    }
    if (best < 0) break;
    result.push({ ...items[best], outlets: bestOutlets });
    // Bỏ cả bài gần với các bài trong nhóm để một sự kiện không xuất hiện hai lần.
    for (const j of near[best]) {
      used.add(j);
      near[j].forEach((k) => used.add(k));
    }
  }
  return result;
}

// Mốc 0 giờ theo giờ Việt Nam (UTC+7, không đổi giờ mùa hè).
const VN = 7 * 3_600_000;
const startOfToday = () => Math.floor((Date.now() + VN) / DAY) * DAY - VN;

function months(): { key: string; from: number; to: number }[] {
  const now = new Date(Date.now() + VN);
  const [y, m] = [now.getUTCFullYear(), now.getUTCMonth()];
  return Array.from({ length: 12 }, (_, k) => {
    const from = Date.UTC(y, m - k, 1);
    return { key: iso(from).slice(0, 7), from: from - VN, to: Date.UTC(y, m - k + 1, 1) - VN };
  });
}

export async function loadYear(cache: MonthCache, onProgress: Progress): Promise<Story[]> {
  const list = months();
  const missing = list.filter((m, k) => k === 0 || !cache[m.key]);
  let done = 0;
  const total = missing.length * SITES.length;
  const all: Story[] = [];
  for (const m of list) {
    if (!missing.includes(m)) {
      all.push(...cache[m.key]);
      continue;
    }
    const { articles, complete } = await fetchRange(m.from, m.to, 1, () => onProgress(++done, total));
    const top = rank(articles, 3);
    if (m !== list[0] && complete) cache[m.key] = top;
    all.push(...top);
  }
  return all.sort((a, b) => b.outlets - a.outlets || b.time - a.time).slice(0, 10);
}

export async function load(period: Period, cache: MonthCache, onProgress: Progress): Promise<Story[]> {
  if (period === 'day') return loadDay();
  if (period === 'year') return loadYear(cache, onProgress);
  const [days, parts] = period === 'week' ? [7, 2] : [30, 5];
  const to = startOfToday() + DAY;
  let done = 0;
  const step = () => onProgress(++done, parts * SITES.length);
  return rank((await fetchRange(to - days * DAY, to, parts, step)).articles, 10);
}

// Ảnh cho tin: Google Tin tức không kèm ảnh nên tìm bài cùng sự kiện trong RSS chính thức của các báo lớn
// (RSS có sẵn ảnh đại diện), khớp theo các cặp chữ liền nhau trong tiêu đề. Không khớp đủ chắc thì để logo báo.
const FEEDS = [
  ...['tin-moi-nhat', 'tin-noi-bat', 'thoi-su', 'the-gioi', 'phap-luat'].map((f) => `https://vnexpress.net/rss/${f}.rss`),
  ...['tin-moi-nhat', 'thoi-su', 'the-gioi', 'phap-luat'].map((f) => `https://tuoitre.vn/rss/${f}.rss`),
  ...['home', 'thoi-su', 'the-gioi'].map((f) => `https://thanhnien.vn/rss/${f}.rss`),
  ...['home', 'the-gioi', 'phap-luat'].map((f) => `https://dantri.com.vn/rss/${f}.rss`),
];
type Pic = { title: string; url: string; img: string; grams: Set<string> };
async function feedPics(url: string): Promise<Pic[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return [];
    const xml = await res.text();
    return xml
      .split('<item>')
      .slice(1)
      .map((item) => {
        const title = tag(item, 'title').normalize('NFC');
        const link = tag(item, 'link');
        const img = (item.match(/<enclosure[^>]*url="(https:[^"]+)"/) ?? item.match(/<img[^>]*src="(https:[^"]+)"/))?.[1]?.replace(/&amp;/g, '&') ?? '';
        return { title, url: link, img, grams: bigrams(title) };
      })
      .filter((p) => p.title && p.img && p.url.startsWith('https://'));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
export function match(title: string, pics: Pic[]) {
  const g = bigrams(title);
  let best: Pic | null = null;
  let top = 0;
  for (const p of pics) {
    let n = 0;
    g.forEach((x) => p.grams.has(x) && n++);
    const s = n / Math.max(1, Math.min(g.size, p.grams.size));
    if (s > top) [best, top] = [p, s];
  }
  return top >= 0.5 ? best : null;
}
export async function addPictures(stories: Story[]): Promise<Story[]> {
  const pics = (await Promise.all(FEEDS.map(feedPics))).flat();
  if (!pics.length) return stories;
  return stories.map((s) => {
    if (s.img) return s;
    const p = match(s.title, pics);
    return p ? { ...s, img: p.img, url: p.title === s.title ? p.url : s.url } : s;
  });
}
