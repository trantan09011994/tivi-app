import { requireOptionalNativeModule } from 'expo';
import * as Orientation from 'expo-screen-orientation';
import { useRef, useSyncExternalStore } from 'react';
import { AppState, Dimensions, ScaledSize } from 'react-native';
import { EdgeInsets, useSafeAreaInsets } from 'react-native-safe-area-context';
import { prefs } from './prefs';

// Màn hình luôn khóa rõ dọc hoặc ngang, không bao giờ thả tự do: thả ra là iOS có thể tự nhảy về hướng cũ.
// Muốn xoay theo tay cầm thì nghe tin xoay máy thật (scripts/patch-native.js) rồi mới đổi khóa.
let hold = 0;
let pinned = false; // Bida Bài đang mở: khóa dọc, bỏ qua tin xoay máy
let phim = false; // đang xem phim: màn phim tự lo hướng (src/xemphim/xoay.ts)
let giuCo: ScaledSize | null = null; // cỡ màn mà phần Tivi nằm dưới phim vẫn coi là đang có
let henNha: ReturnType<typeof setTimeout> | undefined;
const nghe = new Set<() => void>();
const nha = () => {
  clearTimeout(henNha);
  giuCo = null;
  nghe.forEach((f) => f());
};
const dung = () => Dimensions.get('window').height >= Dimensions.get('window').width;
Dimensions.addEventListener('change', () => {
  if (giuCo && !phim && dung()) nha();
  else nghe.forEach((f) => f());
});
export const nhuongPhim = (on: boolean) => {
  phim = on;
  clearTimeout(henNha);
  if (on) giuCo ??= Dimensions.get('window');
  else if (dung()) nha();
  else henNha = setTimeout(nha, 2000); // đợi màn về dọc xong mới cho Tivi theo cỡ thật
};
/**
 * Cỡ màn và lề cho màn Tivi. Đang xem phim thì giữ nguyên số cũ: Tivi nằm khuất bên dưới mà cũng dựng lại theo
 * ngang dọc thì mỗi lần xoay phim bị khựng.
 */
export function useManTivi(): { width: number; height: number; insets: EdgeInsets } {
  const co = useSyncExternalStore((f) => (nghe.add(f), () => void nghe.delete(f)), () => giuCo ?? Dimensions.get('window'));
  const that = useSafeAreaInsets();
  const le = useRef(that);
  if (!giuCo) le.current = that;
  return { width: co.width, height: co.height, insets: le.current };
}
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
