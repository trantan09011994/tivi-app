export type PlatformId =
  | 'tiktok' | 'douyin' | 'youtube' | 'facebook' | 'instagram' | 'threads' | 'x' | 'pinterest' | 'snapchat';

/** kind quyết định cách đoạn mã trong trang tìm nút và đọc kết quả. */
export type Source = { name: string; url: string; kind: 'tikdown' | 'fdown' | 'tikwm' | 'manual'; prefix?: string };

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
};

const fdown = (path: string, prefix: string): Source => ({
  name: 'fdown.vn',
  url: `https://fdown.vn/${path}`,
  kind: 'fdown',
  prefix,
});

// Hai trang này có bước xác minh người dùng, nên app hiện trang ra để người dùng tự bấm.
const TTGET: Source = { name: 'ttget.com', url: 'https://ttget.com/vi', kind: 'manual' };
const YTSAVE: Source = { name: 'ytsave.to', url: 'https://app.ytsave.to/vi2/', kind: 'manual' };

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
    colors: ['#14323A', '#121217', '#43101F'],
    glow: ['#25F4EE', '#FE2C55'],
    accent: '#FE2C55',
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
    sources: [YTSAVE],
    colors: ['#C8102E', '#8C0A1E', '#2B0509'],
    glow: ['#FF6B57', '#FF0033'],
    accent: '#FF3B4E',
  },
  {
    id: 'facebook',
    app: ['fb://'],
    name: 'Facebook',
    host: /(^|\.)(facebook\.com|fb\.com|fb\.watch)$/,
    sources: [fdown('', 'fb'), TTGET],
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
    sources: [TTGET],
    colors: ['#4A4300', '#211E00', '#0A0900'],
    glow: ['#FFFC00', '#FFD84A'],
    accent: '#D9C700',
  },
];

export const platformOf = (id?: string) => PLATFORMS.find((p) => p.id === id);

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
    return { platform, link };
  }
  return null;
}
