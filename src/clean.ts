import { Directory, File, Paths } from 'expo-file-system';
import { forgetAll } from './api';
import { leftovers } from './rec/store';

// Dọn rác: bộ nhớ đệm của app (hình, trang đài, dữ liệu tải tạm trong thư mục Caches) và file tạm thừa của bộ ghi.
// Không xoá cookie (lựa chọn đủ 18 tuổi trên THVLi nằm ở đó), cài đặt, link đã sửa, bản đang ghi hay bản chờ lưu vào Ảnh.
const entries = () => {
  try {
    return Paths.cache.list();
  } catch {
    return [];
  }
};
const sizeOf = (x: File | Directory) => {
  try {
    return x.size ?? 0;
  } catch {
    return 0;
  }
};
export function junk() {
  const cache = entries().reduce((n, x) => n + sizeOf(x), 0);
  const rec = leftovers().reduce((n, f) => n + sizeOf(f), 0);
  return { cache, rec, all: cache + rec };
}
export function sweep() {
  const before = junk().all;
  for (const x of [...entries(), ...leftovers()]) {
    try {
      x.delete();
    } catch {} // tệp đang được dùng thì để lần sau
  }
  forgetAll();
  return Math.max(0, before - junk().all);
}
