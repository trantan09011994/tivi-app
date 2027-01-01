import { requireOptionalNativeModule } from 'expo';
import * as Orientation from 'expo-screen-orientation';
import { AppState } from 'react-native';
import { prefs } from './prefs';

// Màn hình luôn khóa rõ dọc hoặc ngang, không bao giờ thả tự do: thả ra là iOS có thể tự nhảy về hướng cũ.
// Muốn xoay theo tay cầm thì nghe tin xoay máy thật (scripts/patch-native.js) rồi mới đổi khóa.
let hold = 0;
let pinned = false; // Bida Bài đang mở: khóa dọc, bỏ qua tin xoay máy
let phim = false; // đang xem phim: màn phim tự lo hướng (src/xemphim/xoay.ts)
export const nhuongPhim = (on: boolean) => void (phim = on);
export type Huong = 'doc' | 'trai' | 'phai'; // mép nào của máy đang quay xuống đất, 'doc' là cầm đứng
/** Xoay đúng chiều tay đang cầm, không chỉ ngang hay dọc: lật máy ngược lại thì hình cũng lật theo. */
export const xoayTheo = (h: Huong) => {
  hold = Date.now() + 1500;
  const o = Orientation.OrientationLock;
  return Orientation.lockAsync(h === 'doc' ? o.PORTRAIT_UP : h === 'trai' ? o.LANDSCAPE_RIGHT : o.LANDSCAPE_LEFT).catch(() => {});
};
export const pin = (on: boolean) => {
  pinned = on;
  if (on) void lock(false);
};
const lock = (wide: boolean) => Orientation.lockAsync(wide ? Orientation.OrientationLock.LANDSCAPE : Orientation.OrientationLock.PORTRAIT_UP).catch(() => {});
export const turn = (wide: boolean) => {
  hold = Date.now() + 1500;
  return lock(wide);
};
export function followDevice() {
  void lock(false);
  const m = requireOptionalNativeModule('ExpoScreenOrientation') as unknown as { addListener?: (n: string, f: (e: { wide: boolean }) => void) => { remove: () => void } } | null;
  const sub = m?.addListener?.('xtTurn', (e) => {
    // Vừa bấm nút thì nút quyết định.
    if (pinned || phim || !prefs().turn || Date.now() < hold || AppState.currentState !== 'active') return;
    void lock(e.wide);
  });
  return () => sub?.remove();
}
