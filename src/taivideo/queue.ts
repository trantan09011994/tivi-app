import { requireOptionalNativeModule } from 'expo';

/** Trùng với QueueItem trong modules/video-queue/ios/DownloadQueue.swift. */
export type QueueItem = {
  id: string;
  link: string;
  platform: string;
  source: number;
  title: string;
  thumb?: string;
  quality?: string;
  url: string;
  userAgent: string;
  referer: string;
  state: 'loading' | 'saving' | 'needAudio' | 'unsaved' | 'done' | 'failed';
  error?: string;
  audioUrl?: string;
  fallbacks?: string[];
  note?: string;
  /** Link ảnh gốc của bài đăng ảnh; khi đó written và total đếm số ảnh. */
  photos?: string[];
  written: number;
  total: number;
  /** Phần tiếng tải riêng (YouTube). */
  audioWritten?: number;
  audioTotal?: number;
  /** Đo từ file đã tải: có tiếng hay không. */
  sound?: boolean;
  createdAt: number;
  doneAt?: number;
};

type Native = {
  items(): string;
  add(json: string): void;
  addAudio(id: string, url: string, userAgent: string): void;
  remove(id: string): void;
  retrySaves(): void;
  askNotifications(): Promise<boolean>;
  beginGrace(): void;
  endGrace(): void;
  /** Giữ app chạy ở nền trong lúc chờ trang tải dựng bản 1080p, tối đa 15 phút. */
  holdAwake(): void;
  releaseAwake(): void;
  /** Về màn hình chính rồi tắt app. */
  close(): void;
  /** Mở lại app nguồn (không được thì về màn hình chính), app này ở lại nền để tải tiếp. */
  goBack(schemes: string[]): void;
  addListener(event: 'onChange' | 'onLan', fn: (e: { json: string }) => void): { remove(): void };
  lanStart(): void;
  lanStop(): void;
  lanState(): string;
  lanSetName(name: string): void;
  lanSend(paths: string[], names: string[]): void;
  lanCancel(): void;
};

export const VideoQueue = requireOptionalNativeModule<Native>('VideoQueue');

export const readItems = (): QueueItem[] => JSON.parse(VideoQueue?.items() ?? '[]');
export const isActive = (i: QueueItem) => i.state === 'loading' || i.state === 'saving';

const mb = (n: number) => (n / 1048576).toFixed(1);

/** Phần đã tải, 0..1. fdown không báo dung lượng, nên khi đó số tiến dần theo MB đã tải. */
export const partOf = (i: QueueItem) =>
  i.state !== 'loading' ? 1 : i.total > 0 ? i.written / i.total : 1 - Math.exp(-i.written / 1048576 / 12);

export function statusOf(i: QueueItem): string {
  if (i.photos && i.state === 'loading') return `${i.written} / ${i.total} ảnh`;
  switch (i.state) {
    case 'loading':
      if (i.audioUrl) return i.audioWritten ? `Đang tải tiếng  ${mb(i.audioWritten)}${i.audioTotal ? ` / ${mb(i.audioTotal)}` : ''} MB` : 'Đang tải tiếng';
      return i.written === 0 ? 'Đang chờ tải' : `${mb(i.written)}${i.total > 0 ? ` / ${mb(i.total)}` : ''} MB`;
    case 'saving':
      return i.audioUrl ? 'Đang ghép tiếng và lưu' : 'Đang lưu vào Ảnh';
    case 'needAudio':
      return i.error ?? 'Video này chưa có tiếng';
    case 'done':
      return i.note ?? 'Đã lưu vào Ảnh';
    default:
      return i.error ?? 'Chưa tải được';
  }
}
