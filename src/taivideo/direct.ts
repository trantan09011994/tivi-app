import type { PlatformId } from './platforms';

// Các trang có sẵn link file video trong trang công khai (hoặc API công khai) của chính bài đăng:
// app đọc thẳng, không cần trang tải trung gian, không cần bấm gì.

export type DirectFile = { url: string; side: number; size?: number };
/** full: cạnh ngắn của video gốc, khi trang ghi rõ mà file đọc thẳng được lại nhỏ hơn. */
export type Direct = { title: string; thumb?: string; ua: string; referer: string; files: DirectFile[]; full?: number };

const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.7 Mobile/15E148 Safari/604.1';
const NONE = 'Bài này không có video, hoặc không công khai.';
const TIMEOUT = 20_000;

async function get(url: string, init: RequestInit = { headers: { 'User-Agent': UA } }): Promise<{ url: string; text: string }> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT);
  try {
    const r = await fetch(url, { ...init, signal: stop.signal });
    if (r.status === 404 || r.status === 410) throw new Error('Không tìm thấy bài này. Có thể bài đã bị xóa hoặc không công khai.');
    if (!r.ok) throw new Error(`Trang trả lỗi ${r.status}.`);
    return { url: r.url || url, text: await r.text() };
  } catch (e) {
    throw stop.signal.aborted ? new Error('Trang phản hồi quá lâu.') : e;
  } finally {
    clearTimeout(timer);
  }
}
const json = async <T>(url: string) => JSON.parse((await get(url)).text) as T;

const NAMED: Record<string, string> = { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(+dec) : (NAMED[name] ?? all),
  );

/** Đọc thẻ og:… ở mọi thứ tự thuộc tính. */
function og(html: string, name: string): string {
  for (const tag of html.match(/<meta[^>]*>/g) ?? []) {
    if (!tag.includes(`"og:${name}"`)) continue;
    const found = tag.match(/content="([^"]*)"/)?.[1];
    if (found) return decode(found);
  }
  return '';
}

/** Cạnh ngắn quy về khung 16:9, cùng cách tính với phần native. */
export const sideOf = (w = 0, h = 0) => Math.round(Math.max(Math.min(w, h), (Math.max(w, h) * 9) / 16));
const https = (url: string) => url.replace(/^http:/, 'https:');

/** Cắt đúng một khối {…} hoặc […] bắt đầu ở vị trí `from`, bỏ qua dấu ngoặc nằm trong chuỗi. */
function block(text: string, from: number): string {
  let depth = 0;
  let quoted = false;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') depth++;
    else if ((c === '}' || c === ']') && --depth === 0) return text.slice(from, i + 1);
  }
  return '';
}

function fromOg(html: string, referer: string, title: string, sized = true): Direct {
  const url = og(html, 'video:secure_url') || og(html, 'video:url') || og(html, 'video');
  if (!url) throw new Error(NONE);
  const side = sized ? sideOf(+og(html, 'video:width'), +og(html, 'video:height')) : 0;
  return { title, thumb: og(html, 'image') || undefined, ua: UA, referer, files: [{ url, side }] };
}

type XhsStream = { masterUrl?: string; width?: number; height?: number; size?: number };

async function xiaohongshu(link: string): Promise<Direct> {
  const { text } = await get(link);
  const files: DirectFile[] = [];
  // Ảnh động trong bài ảnh cũng có "stream", nhưng để trống; chỉ video thật có masterUrl.
  for (let at = text.indexOf('"stream":{'); at >= 0 && !files.length; at = text.indexOf('"stream":{', at + 10)) {
    const raw = block(text, at + 9);
    if (!raw.includes('masterUrl')) continue;
    const stream = JSON.parse(raw.replace(/:undefined/g, ':null')) as Record<string, XhsStream[] | null>;
    // H.264 trước, H.265 sau; bỏ H.266 và AV1 vì nhiều iPhone không phát được.
    for (const codec of ['h264', 'h265']) {
      for (const s of stream[codec] ?? []) {
        if (s.masterUrl) files.push({ url: https(s.masterUrl), side: sideOf(s.width, s.height), size: s.size });
      }
    }
  }
  if (!files.length) throw new Error(/"noteId"|"noteData"/.test(text) ? NONE : 'Link đã hết hạn. Hãy chia sẻ lại từ app Tiểu Hồng Thư.');
  const name = (og(text, 'title') || decode(text.match(/<title[^>]*>([^<]*)/)?.[1] ?? '')).replace(/\s+-\s+(小红书|rednote).*$/i, '');
  return { title: name, thumb: https(og(text, 'image')) || undefined, ua: UA, referer: 'https://www.xiaohongshu.com/', files };
}

async function capcut(link: string): Promise<Direct> {
  const { text } = await get(link);
  return fromOg(text, 'https://www.capcut.com/', og(text, 'title').replace(/^CapCut template:\s*/i, ''));
}

async function snapchat(link: string): Promise<Direct> {
  const { text } = await get(link);
  return fromOg(text, 'https://www.snapchat.com/', og(text, 'title').replace(/\s*(?:\|\s*Spotlight)? on Snapchat$/i, ''));
}

async function tumblr(link: string): Promise<Direct> {
  // Trang riêng blog.tumblr.com/post/123 từ chối đọc; trang chung www.tumblr.com/blog/123 thì được.
  const own = link.match(/^https?:\/\/(?!www\.)([\w-]+)\.tumblr\.com\/(?:post\/)?(\d{8,})/);
  const { text } = await get(own ? `https://www.tumblr.com/${own[1]}/${own[2]}` : link);
  // Tumblr ghi cỡ của video gốc chứ không phải của file tải được: để phần native tự đo.
  return fromOg(text, 'https://www.tumblr.com/', og(text, 'description').replace(/^.*?❤️\s*[\d.,KM]+\s*·?\s*/u, '') || og(text, 'title'), false);
}

async function streamable(link: string): Promise<Direct> {
  const id = link.match(/streamable\.com\/(?:[a-z]\/)?(\w+)/)?.[1];
  type Info = { title?: string; thumbnail_url?: string; files?: Record<string, { url?: string; width?: number; height?: number; size?: number } | null> };
  const info = await json<Info>(`https://api.streamable.com/videos/${id}`);
  const files = ['mp4', 'mp4-mobile'].flatMap((k) => {
    const f = info.files?.[k];
    return f?.url ? [{ url: full(f.url), side: sideOf(f.width, f.height), size: f.size }] : [];
  });
  const thumb = info.thumbnail_url && full(info.thumbnail_url);
  return { title: info.title ?? '', thumb, ua: UA, referer: 'https://streamable.com/', files };
}

/** API có lúc trả link thiếu https:, có lúc lặp hai lần. */
const full = (url: string) => 'https://' + url.replace(/^(?:https?:)*\/\//, '');

type BskyVideo = { cid?: string; thumbnail?: string; aspectRatio?: { width: number; height: number }; media?: BskyVideo };

async function bluesky(link: string): Promise<Direct> {
  const m = link.match(/\/profile\/([^/?#]+)\/post\/(\w+)/);
  if (!m) throw new Error('Link Bluesky này không phải một bài đăng.');
  const api = 'https://public.api.bsky.app/xrpc';
  const who = decodeURIComponent(m[1]);
  const did = who.startsWith('did:')
    ? who
    : (await json<{ did: string }>(`${api}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(who)}`)).did;
  type Posts = { posts: { record: { text?: string }; embed?: BskyVideo }[] };
  const uri = encodeURIComponent(`at://${did}/app.bsky.feed.post/${m[2]}`);
  type Doc = { service?: { id: string; serviceEndpoint: string }[] };
  // File MP4 gốc nằm ở máy chủ của tài khoản, địa chỉ ghi trong hồ sơ công khai. Hỏi cùng lúc cho nhanh.
  const [found, doc] = await Promise.all([
    json<Posts>(`${api}/app.bsky.feed.getPosts?uris=${uri}`),
    json<Doc>(did.startsWith('did:web:') ? `https://${did.slice(8)}/.well-known/did.json` : `https://plc.directory/${did}`),
  ]);
  const post = found.posts[0];
  const video = post?.embed?.cid ? post.embed : post?.embed?.media;
  if (!video?.cid) throw new Error(NONE);
  const host = doc.service?.find((s) => s.id.endsWith('#atproto_pds'))?.serviceEndpoint;
  if (!host) throw new Error('Không tìm được máy chủ của tài khoản này.');
  const url = `${host}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${video.cid}`;
  return { title: post.record.text ?? '', thumb: video.thumbnail, ua: UA, referer: 'https://bsky.app/', files: [{ url, side: 0 }] };
}

// Facebook chỉ ghi link file H.264 (có sẵn tiếng, tối đa 720p) khi trang được mở như Safari trên máy Mac:
// Safari iPhone nhận trang rút gọn, Chrome nhận bản VP9 mà Ảnh của iPhone không lưu được. Thiếu Accept text/html cũng không có.
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.7 Safari/605.1.15';
const FB_ID = /(?:\/(?:reel|videos)\/(?:[^/?#]+\/)?|[?&](?:v|video_id)=)(\d{8,})/;

async function facebook(link: string): Promise<Direct> {
  // Chỉ đọc như khách, không gửi cookie: bài riêng tư thì để trang tải báo lỗi.
  const init: RequestInit = { headers: { 'User-Agent': MAC, Accept: 'text/html' }, credentials: 'omit' };
  let page = await get(link.replace(/^(https?:\/\/)(?:m|web|mbasic)\.facebook/i, '$1www.facebook'), init);
  // Link /watch/?v= trả về một trang nhỏ, tự chuyển sang trang thật.
  const jump = page.text.length < 20_000 && page.text.match(/location\.replace\(("https:(?:[^"\\]|\\.)+")\)/)?.[1];
  if (jump) page = await get(JSON.parse(jump) as string, init);
  const { text } = page;
  const want = (page.url.match(FB_ID) ?? link.match(FB_ID))?.[1];

  // Một trang có thể kèm vài reel gợi ý. Sau mỗi link file, "id" đầu tiên là id của chính video đó.
  const found: { id?: string; hd?: string; sd?: string; at: number }[] = [];
  for (const m of text.matchAll(/"browser_native_(hd|sd)_url":("(?:[^"\\]|\\.)+")/g)) {
    const id = text.slice(m.index, m.index + 20_000).match(/"id":"(\d{8,})"/)?.[1];
    let video = found.find((f) => f.id === id);
    if (!video) found.push((video = { id, at: m.index }));
    video[m[1] as 'hd' | 'sd'] ??= JSON.parse(m[2]) as string;
  }
  // Không biết id (bài viết thường) thì chỉ nhận khi cả trang có đúng một video, để khỏi tải nhầm.
  const video = want ? found.find((f) => f.id === want) : found.length === 1 ? found[0] : undefined;
  if (!video) throw new Error(NONE);

  // Cỡ của video gốc nằm ngay trước link file, trong cùng khối dữ liệu.
  const size = (name: string) => +([...text.slice(Math.max(0, video.at - 12_000), video.at).matchAll(new RegExp(`"${name}":(\\d+)`, 'g'))].pop()?.[1] ?? 0);
  const full = sideOf(size('width'), size('height'));
  const files: DirectFile[] = [];
  if (video.hd) files.push({ url: video.hd, side: Math.min(full || 720, 720) });
  if (video.sd) files.push({ url: video.sd, side: Math.min(full || 360, 360) });
  return { title: og(text, 'description'), thumb: og(text, 'image') || undefined, ua: MAC, referer: 'https://www.facebook.com/', files, full };
}

const READERS: Partial<Record<PlatformId, (link: string) => Promise<Direct>>> = {
  xiaohongshu, capcut, snapchat, tumblr, streamable, bluesky, facebook,
};

/** 1080p trước; không có thì 2K, 4K, rồi mới tới các bản thấp hơn. */
export function rank(side: number): number {
  if (side >= 1000 && side < 1400) return 10_000;
  return side >= 1400 ? (side > 2000 ? 8000 : 9000) : side;
}

export async function readDirect(platform: PlatformId, link: string): Promise<Direct> {
  const read = READERS[platform];
  if (!read) throw new Error('Trang này chưa được hỗ trợ.');
  const found = await read(link);
  if (!found.files.length) throw new Error(NONE);
  found.title = found.title.replace(/\s+/g, ' ').trim();
  // sort giữ nguyên thứ tự khi bằng nhau: cùng cỡ thì H.264 đứng trước H.265.
  found.files.sort((a, b) => rank(b.side) - rank(a.side));
  return found;
}
