import type { PlatformId } from './platforms';

export const AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.7 Mobile/15E148 Safari/604.1';
const NAMED: Record<string, string> = { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'" };

const decode = (s: string) =>
  s.replace(/&(#x?)?(\w+);/g, (all, kind, code) =>
    kind ? String.fromCodePoint(parseInt(code, kind === '#x' ? 16 : 10)) : (NAMED[code] ?? all),
  );

function meta(html: string, name: string) {
  const tag = html.match(new RegExp(`<meta[^>]*property="og:${name}"[^>]*>`))?.[0];
  return decode(tag?.match(/content="([^"]*)"/)?.[1] ?? '');
}

function read(platform: PlatformId, html: string): string {
  if (platform === 'tiktok') {
    const found = html.match(/"desc":("(?:[^"\\]|\\.)+")/)?.[1];
    return found ? JSON.parse(found) : '';
  }
  // Instagram ghi caption trong ngoặc kép, sau tên tài khoản.
  if (platform === 'instagram') return meta(html, 'title').match(/: ["“]([\s\S]*)["”]$/)?.[1] ?? '';
  if (platform === 'facebook' || platform === 'threads') return meta(html, 'description');
  return '';
}

type TikTokPhoto = { imageURL: { urlList: string[] } };

/** Link ảnh gốc, không logo, có sẵn trong trang công khai của bài đăng ảnh TikTok. */
function readPhotos(html: string): string[] {
  const start = html.indexOf('"imagePost":{"images":[');
  if (start < 0) return [];
  const from = html.indexOf('[', start);
  let depth = 0;
  for (let i = from; i < html.length; i++) {
    if (html[i] === '[') depth++;
    else if (html[i] === ']' && --depth === 0) {
      const images = JSON.parse(html.slice(from, i + 1)) as TikTokPhoto[];
      return images.map((image) => image.imageURL.urlList[0]).filter(Boolean);
    }
  }
  return [];
}

export type Post = { caption: string; photos: string[] };

/** Caption kèm hashtag và ảnh, đọc từ trang công khai của bài đăng. Chuỗi rỗng khi không có. */
export async function readPost(platform: PlatformId, link: string): Promise<Post> {
  let caption = '';
  let photos: string[] = [];
  if (platform === 'youtube') {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`);
    caption = ((await r.json()) as { title?: string }).title ?? '';
  } else if (['tiktok', 'instagram', 'facebook', 'threads'].includes(platform)) {
    const r = await fetch(link, { headers: { 'User-Agent': AGENT } });
    const html = await r.text();
    caption = read(platform, html);
    if (platform === 'tiktok') photos = readPhotos(html);
  }
  return { caption: caption.replace(/\s+/g, ' ').trim(), photos };
}
