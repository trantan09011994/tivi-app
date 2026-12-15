import { requireOptionalNativeModule } from 'expo';
import * as Orientation from 'expo-screen-orientation';
import { AppState } from 'react-native';
import { prefs } from './prefs';

// Màn hình luôn khóa rõ dọc hoặc ngang, không bao giờ thả tự do: thả ra là iOS có thể tự nhảy về hướng cũ.
// Muốn xoay theo tay cầm thì nghe tin xoay máy thật (scripts/patch-native.js) rồi mới đổi khóa.
let hold = 0;
let pinned = false; // Bida Bài đang mở: khóa dọc, bỏ qua tin xoay máy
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
    if (pinned || !prefs().turn || Date.now() < hold || AppState.currentState !== 'active') return;
    void lock(e.wide);
  });
  return () => sub?.remove();
}
