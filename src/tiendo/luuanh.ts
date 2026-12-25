// 4.8.4 anh: mở app tự lưu video mà ra 2 bản cùng 1 phim. Giờ nhớ video theo TÊN FILE (trước theo đường dẫn + giờ sửa file,
// file chép lên Drive hay chạm lại là đổi giờ nên bị lưu lần nữa), trước khi lưu còn dò trong Ảnh có file cùng tên chưa,
// và lưu đúng tên gốc (trước thêm mã giờ vào đầu tên).
import * as FS from 'expo-file-system/legacy';
import * as Photos from 'expo-media-library/legacy';
import { useEffect, useState } from 'react';
import type { Video } from './api';

// 4.8.4 anh: bấm "Tải về" phải có phản hồi và tiến độ ngay trên dòng đó. Trạng thái tải theo tên file, mọi màn cùng đọc.
export type Tai = { st: 'tai' | 'xong' | 'co' | 'loi'; pt: number };
const TAI: Record<string, Tai> = {};
const nghe = new Set<() => void>();
export function datTai(ten: string, t: Tai | null) {
  if (t) TAI[ten] = t;
  else delete TAI[ten];
  nghe.forEach((f) => f());
}
export function useTai() {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((x) => x + 1);
    nghe.add(f);
    return () => void nghe.delete(f);
  }, []);
  return TAI;
}

// danh sách đã lưu / đã báo: khóa mới là tên file, khóa cũ "đường dẫn|giờ" vẫn được tính
export const coTrong = (ds: string[] | undefined, v: Video) => !!ds && (ds.includes(v.name) || ds.some((k) => k.startsWith(`${v.p}|`)));

// trong Ảnh đã có video cùng tên chưa (dò 300 video mới nhất)
export async function coTrongAnh(ten: string) {
  try {
    const r = await Photos.getAssetsAsync({ mediaType: Photos.MediaType.video, first: 300, sortBy: [[Photos.SortBy.creationTime, false]] });
    return r.assets.some((a) => a.filename === ten);
  } catch {
    return false;
  }
}

// tải về một thư mục tạm riêng, file mang đúng tên gốc, lưu vào Ảnh rồi xóa bản tạm
export async function taiLuu(uri: string, ten: string, headers?: Record<string, string>, tienDo?: (pt: number) => void): Promise<'co' | 'luu' | number> {
  if (await coTrongAnh(ten)) return 'co';
  const dir = `${FS.cacheDirectory}luu-${Date.now().toString(36)}/`;
  try {
    await FS.makeDirectoryAsync(dir, { intermediates: true });
    const dl = FS.createDownloadResumable(uri, dir + ten.replace(/[\\/:*?"<>|]+/g, '_'), { headers },
      tienDo ? (p) => p.totalBytesExpectedToWrite > 0 && tienDo(Math.round((p.totalBytesWritten / p.totalBytesExpectedToWrite) * 100)) : undefined);
    const r = await dl.downloadAsync();
    if (!r) throw new Error('tải hỏng');
    if (r.status !== 200) return r.status;
    await Photos.saveToLibraryAsync(r.uri);
    return 'luu';
  } finally {
    FS.deleteAsync(dir, { idempotent: true }).catch(() => {});
  }
}
