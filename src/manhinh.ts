// 4.12.10 anh (ảnh màn tab thẻ to tràn màn, tấm Xóa lịch sử nằm quá cao): sau khi video trong trang web bung toàn màn hình
// nằm ngang rồi thoát ra, số đo cửa sổ của React Native (useWindowDimensions, Dimensions) có lúc kẹt ở cỡ ngang (932×430)
// dù máy đã dọc. Đo thật khung gốc bằng onLayout và dùng số đó; chưa đo được thì mới lấy số của cửa sổ.
import { useSyncExternalStore } from 'react';
import { Dimensions, LayoutChangeEvent } from 'react-native';

let that: { width: number; height: number } | null = null;
const subs = new Set<() => void>();
export const manHinh = () => that ?? Dimensions.get('window');
export const doManHinh = (e: LayoutChangeEvent) => {
  const { width, height } = e.nativeEvent.layout;
  if (!width || !height || (that && that.width === width && that.height === height)) return;
  that = { width, height };
  subs.forEach((f) => f());
};
const nghe = (f: () => void) => {
  subs.add(f);
  const d = Dimensions.addEventListener('change', f);
  return () => void (subs.delete(f), d.remove());
};
export const useManHinh = () => useSyncExternalStore(nghe, manHinh);
