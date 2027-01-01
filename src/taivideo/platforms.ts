export type PlatformId =
  | 'tiktok' | 'douyin' | 'youtube' | 'facebook' | 'instagram' | 'threads' | 'x' | 'pinterest' | 'snapchat'
  | 'xiaohongshu' | 'capcut' | 'bluesky' | 'tumblr' | 'streamable';

/** kind quyết định cách đoạn mã trong trang tìm nút và đọc kết quả. */
export type Source = { name: string; url: string; kind: 'direct' | 'tikdown' | 'fdown' | 'tikwm' | 'manual'; prefix?: string };

export type Platform = {
  id: PlatformId;
  name: string;
  host: RegExp;
  sources: Source[];
  /** URL scheme để quay lại app này sau khi nhận link từ menu Chia sẻ, thử lần lượt. */
  app: string[];
  /** Màu nền 3 nấc, 2 màu quầng sáng, màu nhấn. */
  colors: [string, string, string];
  glow: [string, string];
  accent: string;
  /** Ô tải ở giữa là gương đen thay vì theo màu nhấn. */
  dark?: boolean;
};

const fdown = (path: string, prefix: string): Source => ({
  name: 'fdown.vn',
  url: `https://fdown.vn/${path}`,
  kind: 'fdown',
  prefix,
});

// Đọc thẳng từ trang công khai của bài đăng (src/direct.ts), không mở trang tải nào.
const direct = (name: string): Source => ({ name, url: '', kind: 'direct' });

// Trang để người dùng tự bấm: ttget có bước xác minh, loader.to thì không.
const TTGET: Source = { name: 'ttget.com', url: 'https://ttget.com/vi', kind: 'manual' };
// ytsave.to đã bỏ: Cloudflare không cho trình duyệt trong app qua bước xác minh.
const LOADER: Source = { name: 'loader.to', url: 'https://en.loader.to/4/', kind: 'manual', prefix: 'loader' };

export const PLATFORMS: Platform[] = [
  {
    id: 'tiktok',
    app: ['snssdk1180://', 'snssdk1233://', 'tiktok://'],
    name: 'TikTok',
    host: /(^|\.)tiktok\.com$/,
    sources: [
      { name: 'tikdown.com', url: 'https://tikdown.com/vi/', kind: 'tikdown' },
      { name: 'snaptikk.pro', url: 'https://snaptikk.pro/', kind: 'tikwm', prefix: 'snaptikk' },
      fdown('tiktok-downloader', 'tk'),
      { name: 'snaptik.vn', url: 'https://snaptik.vn/', kind: 'tikwm', prefix: 'snaptik' },
    ],
    colors: ['#1E1F24', '#0D0D10', '#000000'], // anh: "tiktok đen"
    glow: ['#25F4EE', '#FE2C55'],
    accent: '#FE2C55',
    dark: true,
  },
  {
    id: 'douyin',
    app: ['snssdk1128://'],
    name: 'Douyin',
    host: /(^|\.)(ies)?douyin\.com$/,
    sources: [fdown('douyin-video-downloader', 'dy'), TTGET],
    colors: ['#2A1B52', '#13101F', '#3D1237'],
    glow: ['#6A7BFF', '#FF4FA0'],
    accent: '#8C6BFF',
  },
  {
    id: 'youtube',
    app: ['youtube://'],
    name: 'YouTube',
    host: /(^|\.)(youtube\.com|youtu\.be)$/,
    sources: [LOADER],
    colors: ['#C8102E', '#8C0A1E', '#2B0509'],
    glow: ['#FF6B57', '#FF0033'],
    accent: '#FF3B4E',
  },
  {
    id: 'facebook',
    app: ['fb://'],
    name: 'Facebook',
    host: /(^|\.)(facebook\.com|fb\.com|fb\.watch)$/,
    // 4.10.2 anh: "tải link fb nó bắt xác minh": ttget.com kẹt ở bước xác minh Cloudflare trong app, bỏ khỏi Facebook.
    // fdown.vn lỗi thì báo đúng lỗi của nó (vd. video riêng tư); fdown đòi xác minh thì hiện trang fdown cho anh tự bấm.
    // Đọc thẳng trước: khoảng 2 giây, tối đa 720p. Video gốc từ 1080p thì hỏi: 720p ngay, hay 1080p chờ fdown dựng.
    sources: [direct('Facebook'), fdown('', 'fb')],
    colors: ['#1668D9', '#0C4BAF', '#051F4F'],
    glow: ['#5FB0FF', '#1877F2'],
    accent: '#4C9BFF',
  },
  {
    id: 'instagram',
    app: ['instagram://'],
    name: 'Instagram',
    host: /(^|\.)(instagram\.com|instagr\.am)$/,
    sources: [fdown('instagram-downloader', 'ig'), TTGET],
    colors: ['#B32A6B', '#83259A', '#341A6B'],
    glow: ['#FFB057', '#E1306C'],
    accent: '#FF7A59',
  },
  {
    id: 'threads',
    app: ['barcelona://'],
    name: 'Threads',
    host: /(^|\.)threads\.(com|net)$/,
    sources: [fdown('threads-video-downloader', 'threads'), TTGET],
    colors: ['#33363D', '#17181B', '#000000'],
    glow: ['#C9CED8', '#7A828F'],
    accent: '#AEB6C4',
  },
  {
    id: 'x',
    app: ['twitter://'],
    name: 'X',
    host: /(^|\.)(x\.com|twitter\.com)$/,
    sources: [fdown('twitter-video-downloader', 'x'), TTGET],
    colors: ['#22303C', '#11181E', '#000000'],
    glow: ['#1D9BF0', '#8ECDF8'],
    accent: '#1D9BF0',
  },
  {
    id: 'pinterest',
    app: ['pinterest://'],
    name: 'Pinterest',
    host: /(^|\.)(pin\.it|pinterest\.[a-z.]+)$/,
    sources: [TTGET],
    colors: ['#C20A22', '#8A0718', '#33030A'],
    glow: ['#FF7B86', '#E60023'],
    accent: '#FF4D5E',
  },
  {
    id: 'snapchat',
    app: ['snapchat://'],
    name: 'Snapchat',
    host: /(^|\.)snapchat\.com$/,
    sources: [direct('Snapchat'), TTGET],
    colors: ['#4A4300', '#211E00', '#0A0900'],
    glow: ['#FFFC00', '#FFD84A'],
    accent: '#D9C700',
  },
  {
    id: 'xiaohongshu',
    app: ['xhsdiscover://'],
    name: 'Tiểu Hồng Thư',
    host: /(^|\.)(xiaohongshu\.com|xhslink\.com|rednote\.com)$/,
    sources: [direct('Tiểu Hồng Thư')],
    colors: ['#B5142E', '#7A0C20', '#2B040B'],
    glow: ['#FF9AA9', '#FF2442'],
    accent: '#FF4D66',
  },
  {
    id: 'capcut',
    app: ['capcut://'],
    name: 'CapCut',
    host: /(^|\.)capcut\.com$/,
    sources: [direct('CapCut')],
    colors: ['#3B4252', '#1D212B', '#0A0B0F'],
    glow: ['#E8ECF4', '#8E99AC'],
    accent: '#B9C3D6',
  },
  {
    id: 'bluesky',
    app: ['bluesky://'],
    name: 'Bluesky',
    host: /(^|\.)bsky\.app$/,
    sources: [direct('Bluesky')],
    colors: ['#0A6CFF', '#084BB0', '#041F4A'],
    glow: ['#6CB8FF', '#1083FE'],
    accent: '#4FA3FF',
  },
  {
    id: 'tumblr',
    app: ['tumblr://'],
    name: 'Tumblr',
    host: /(^|\.)tumblr\.com$/,
    sources: [direct('Tumblr')],
    colors: ['#2E4A6B', '#1B2F49', '#0A1420'],
    glow: ['#8FB4DC', '#4F6A8C'],
    accent: '#7FA6D1',
  },
  {
    id: 'streamable',
    app: [],
    name: 'Streamable',
    host: /(^|\.)streamable\.com$/,
    sources: [direct('Streamable')],
    colors: ['#0F6FBF', '#0B4C85', '#041C33'],
    glow: ['#7AD8FF', '#1E9BF0'],
    accent: '#49B6FF',
  },
];

export const platformOf = (id?: string) => PLATFORMS.find((p) => p.id === id);

/** Ảnh bìa YouTube suy ra được ngay từ link. */
export const ytThumb = (link: string) => {
  const id = link.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed)\/)([\w-]{11})/)?.[1];
  return id && `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
};

/** Tìm link đầu tiên thuộc một nền tảng được hỗ trợ trong đoạn chữ đã copy. */
export function findLink(text: string): { platform: Platform; link: string } | null {
  for (const raw of text.match(/https?:\/\/[!-~]+/gi) ?? []) {
    const link = raw.replace(/[)\]}>,.;:'"]+$/, '');
    const host = link.match(/^https?:\/\/([^/?#:]+)/i)?.[1].toLowerCase() ?? '';
    const platform = PLATFORMS.find((p) => p.host.test(host));
    if (!platform) continue;
    if (platform.id === 'douyin') {
      // Các dạng link web khác của Douyin (jingxuan, modal_id) được đổi về dạng chuẩn.
      const id = link.match(/(?:modal_id=|\/video\/)(\d{10,})/);
      if (id) return { platform, link: `https://www.douyin.com/video/${id[1]}` };
    }
    // iOS chặn http ở vài chỗ: link ngắn xhslink được đổi sang https.
    return { platform, link: platform.id === 'xiaohongshu' ? link.replace(/^http:/i, 'https:') : link };
  }
  return null;
}
